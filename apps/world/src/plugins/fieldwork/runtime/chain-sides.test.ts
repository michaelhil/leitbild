import { describe, expect, test } from 'bun:test'
import type { Role, Side } from '@shared/components'
import { fieldworkCommandIds as ids } from '../capabilities.ts'
import { configOf, low, templates, types } from '../fixtures/engine-harness.ts'
import { engineSceneWith, lonLat, openScene, screenOf, taskItem, unitItem, type OpenScene } from '../fixtures/scene-harness.ts'
import { crewRoleId, fieldworkSided } from '../fixtures/sided-scene.ts'
import { fieldworkPluginId } from '../../../engines/dispatch/laws/ids.ts'
import { hasCapability } from '../../../engines/dispatch/laws/unit-capabilities.ts'

/**
 * Plans in a sided role scene with its clock running: who may give and
 * remove a unit's stops, what a side may name as a stop's target, and an
 * armed unit's move then engage plan, every call through the scene's
 * Capability path as a screen holding roles.
 */

const sides: Readonly<Record<string, Side>> = {
  north: { label: 'North', colour: '#1565c0' },
  south: { label: 'South', colour: '#c62828' },
}
const roles: Readonly<Record<string, Role>> = {
  'north-watch': { label: 'North watch', class: 'operator', sees: ['north'] },
  control: { label: 'Control', class: 'controller', sees: 'all' },
}
/** Each side's crew group's role commands its units; North watch sees North's picture and commands nothing. */
const northCrew = { side: 'north', crew: 'north-crew' }
const southCrew = { side: 'south', crew: 'south-crew' }
/** The sided field before its things: the fixture's kinds, the crew groups, each side hostile to the other. */
const field = fieldworkSided(engineSceneWith({}, { roles, sides }), northCrew, southCrew)
const unitTypes = configOf(field).unitTypes
const gun = unitTypes.find(type => hasCapability(type, 'effector'))!.id
const scout = unitTypes.find(type => hasCapability(type, 'sensor') && !hasCapability(type, 'effector'))!.id

/** A point this many metres north of the field's origin. */
const north = (metres: number): [number, number] => lonLat(0.2, metres / 110_540)
const point = (metres: number) => ({ type: 'Point', coordinates: north(metres) })
/** A unit's side and its side's crew group. */
const crewOf = (side: string) => ({ side, group: { to: `${side}-crew` } })
/**
 * North's scout, and South's 500 m north of it, which North identifies at
 * the first 2 s boundary; North's shooter 3 km south, out of its weapon's
 * reach; North's carrier and a North task.
 */
const written = { ...field, arranged: { ...field.arranged, parts: {
  ...field.arranged.parts,
  ...unitItem('ns', scout, north(0), crewOf('north')),
  ...unitItem('ss', scout, north(500), crewOf('south')),
  ...unitItem('ng', gun, north(-3_000), crewOf('north')),
  ...unitItem('nc', types.roadCarrier, north(-3_000), crewOf('north')),
  ...taskItem('tn', templates.load, north(-2_000), { [low]: 1 }, { side: 'north' }),
} } }
const screens = {
  lead: screenOf(written, crewRoleId(northCrew)),
  watch: screenOf(written, 'north-watch'),
  south: screenOf(written, crewRoleId(southCrew)),
  control: screenOf(written, 'control'),
}

const withScene = async (body: (scene: OpenScene) => Promise<void>): Promise<void> => {
  const scene = await openScene({ scene: written })
  try { await body(scene) } finally { await scene.close() }
}

const accepted = async (scene: OpenScene, capabilityId: string, input: unknown, actor = screens.lead): Promise<void> => {
  const result = await scene.invoke(capabilityId, input, actor)
  if (!result.ok) throw new Error(`${capabilityId} refused: ${result.reason}`)
}
const steps = (scene: OpenScene, unitId: string) => scene.unit(unitId).orders.map(step => [step.id, step.kind, step.state])
const healthy = (scene: OpenScene) => expect(scene.connection.health?.().map(entry => entry.state)).toEqual(['ready'])

/** The one track a side holds, by its object: its id and the label its side knows it by. */
const trackOf = (scene: OpenScene, side: string): { readonly id: string; readonly label: string } => {
  const tracks = scene.scene.snapshot().objects.filter(object => object.pluginId === fieldworkPluginId
    && (object.pluginData as { readonly type?: unknown } | undefined)?.type === 'track'
    && Array.isArray(object.audience) && object.audience.length === 1 && object.audience[0] === side)
  if (tracks.length !== 1) throw new Error(`${side} holds ${tracks.length} tracks; expected one`)
  return { id: tracks[0]!.id, label: tracks[0]!.label }
}

describe('Fieldwork job chains in a sided role scene', () => {
  test('a role that does not command a unit is refused every plan command, naming the role it needs; the other side does not see the unit', async () => {
    await withScene(async scene => {
      await accepted(scene, ids.order, { units: ['nc'], stops: [{ taskId: 'tn' }] })
      await accepted(scene, ids.order, { units: ['nc'], stops: [{ point: point(-2_500) }], when: 'after' })
      const denied = 'unit_not_authorized: North watch does not command NC. It belongs to Crew north: add that role to command it'
      const orders: ReadonlyArray<readonly [string, unknown]> = [
        [ids.order, { units: ['nc'], stops: [{ point: point(-2_600) }], when: 'after' }],
        [ids.stopRemove, { unitId: 'nc', stopId: 'step-2' }],
        [ids.recall, { unitId: 'nc' }],
      ]
      for (const [capabilityId, input] of orders) {
        expect([capabilityId, (await scene.refusal(capabilityId, input, screens.watch)).reason]).toEqual([capabilityId, denied])
        expect([capabilityId, (await scene.refusal(capabilityId, input, screens.south)).reason]).toEqual([capabilityId, 'not_in_picture: Not in your picture'])
      }
      expect(steps(scene, 'nc')).toEqual([['step-1', 'serve', 'active'], ['step-2', 'move', 'queued']])
      expect(scene.unit('nc').lastAction).toMatchObject({ verb: 'queue', by: 'Crew north', stepId: 'step-2' })

      // The role that commands it may do each of them.
      await accepted(scene, ids.stopRemove, { unitId: 'nc', stopId: 'step-2' })
      await accepted(scene, ids.recall, { unitId: 'nc' })
      expect(scene.unit('nc')).toMatchObject({ orders: [], lastAction: { verb: 'recall', by: 'Crew north' } })
      healthy(scene)
    })
  })

  test('a side may not order a unit to another side\'s track: refused as not in its picture, echoing nothing of it', async () => {
    await withScene(async scene => {
      scene.forward(2_000)
      await scene.settle()
      const theirs = trackOf(scene, 'south')
      const ours = trackOf(scene, 'north')
      for (const [capabilityId, input] of [[ids.order, { units: ['ng'], stops: [{ trackId: theirs.id }] }], [ids.order, { units: ['ng'], stops: [{ trackId: theirs.id }], when: 'after' }]] as const) {
        expect([capabilityId, (await scene.refusal(capabilityId, input, screens.lead)).reason]).toEqual([capabilityId, 'not_in_picture: Not in your picture'])
      }
      // An id no side holds reads the same, and a truth view is refused the other side's track as a cross-side reference.
      expect((await scene.refusal(ids.order, { units: ['ng'], stops: [{ trackId: 'track:north:99' }], when: 'after' }, screens.lead)).reason).toBe('not_in_picture: Not in your picture')
      expect((await scene.refusal(ids.order, { units: ['ng'], stops: [{ trackId: theirs.id }] }, screens.control)).reason).toBe('cross_side_reference: NG cannot engage another side\'s track')
      // South may not give North's shooter a step on North's track either.
      expect((await scene.refusal(ids.order, { units: ['ng'], stops: [{ trackId: ours.id }], when: 'after' }, screens.south)).reason).toBe('not_in_picture: Not in your picture')
      expect(scene.unit('ng').orders).toEqual([])
      healthy(scene)
    })
  })

  test('an armed unit moves into range, then engages its side\'s track until the kill it watched ends the step, through the Capability path', async () => {
    await withScene(async scene => {
      scene.forward(2_000)
      await scene.settle()
      const track = trackOf(scene, 'north')
      // Its weapon reaches the track only in the last 100 m of the move.
      await accepted(scene, ids.order, { units: ['ng'], stops: [{ point: point(-1_400) }] })
      await accepted(scene, ids.order, { units: ['ng'], stops: [{ trackId: track.id }], when: 'after' })
      expect(steps(scene, 'ng')).toEqual([['step-1', 'move', 'active'], ['step-2', 'engage', 'queued']])
      expect(scene.unit('ng')).toMatchObject({ lastAction: { verb: 'queue', target: track.id, by: 'Crew north', stepId: 'step-2' } })
      expect(scene.unit('ng').engage).toBeUndefined()
      // A move sets off at once: it arrives when its leg is driven.
      expect(scene.unit('ng').phase).toBe('en-route')
      scene.forward(Math.ceil(scene.unit('ng').leg!.durationMs) + 1)
      await scene.settle()
      expect(scene.unit('ng')).toMatchObject({ phase: 'holding', engage: track.id, orders: [{ id: 'step-2', kind: 'engage', state: 'active' }] })
      scene.forward(120_000)
      await scene.settle()
      expect(scene.unit('ss').integrity).toBe('destroyed')
      expect(scene.unit('ng')).toMatchObject({ orders: [], alerts: [], lastAction: { verb: 'engage', target: track.id, by: 'Crew north', cause: 'destroyed', stepId: 'step-2' } })
      // The unit whose steps name North's track is in North's picture alone.
      expect(scene.object('ng')?.audience).toEqual(['north'])
      healthy(scene)
    })
  })
})
