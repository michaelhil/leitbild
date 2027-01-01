import { describe, expect, test } from 'bun:test'
import { geoPointFromLonLat } from '../../../core/model/index.ts'
import { fieldworkCommandIds as ids, fieldworkQueryIds } from '../capabilities.ts'
import { low, middle, templates, top, types } from '../fixtures/engine-harness.ts'
import { engineSceneWith, isoAt, lonLat, openScene, taskItem, unitItem, type OpenScene } from '../fixtures/scene-harness.ts'
import { fieldworkRuntimeId } from '../../../engines/dispatch/laws/ids.ts'
import type { RecommendAnswer as Recommendation } from '../../../engines/dispatch/laws/recommendation-schema.ts'
import type { UnitOptions } from '../../../engines/dispatch/laws/situation/schema.ts'

/**
 * Job chains on a real scene with its clock running: every command goes
 * through the scene's Capability path and reads the state the clock has
 * brought the runtime to.
 */

const point = (east: number, north = 0) => ({ type: 'Point', coordinates: lonLat(east, north) })

const fleet = engineSceneWith({
  ...unitItem('c1', types.roadCarrier, lonLat(0)),
  ...unitItem('c2', types.roadCarrier, lonLat(0, 0.001)),
  ...unitItem('d1', types.directCarrier, lonLat(0)),
  ...unitItem('s1', types.publicSite, lonLat(0.02)),
  ...unitItem('s2', types.publicSite, lonLat(-0.02)),
  ...taskItem('low1', templates.load, lonLat(0.01), { [low]: 1 }),
  ...taskItem('mid1', templates.load, lonLat(0.015), { [middle]: 1 }),
  ...taskItem('top1', templates.load, lonLat(0.03), { [top]: 1 }),
  ...taskItem('far1', templates.load, lonLat(-0.015), { [low]: 1 }),
})

const withScene = async (body: (scene: OpenScene) => Promise<void>): Promise<void> => {
  const scene = await openScene({ scene: fleet })
  try { await body(scene) } finally { await scene.close() }
}

const accepted = async (scene: OpenScene, capabilityId: string, input: unknown): Promise<void> => {
  const result = await scene.invoke(capabilityId, input)
  if (!result.ok) throw new Error(`${capabilityId} refused: ${result.reason}`)
}

/** The stop an order created, as its caller learns it: the unit's last order names it. */
const createdStep = (scene: OpenScene, unitId: string): string => {
  const stepId = scene.unit(unitId).lastAction?.stepId
  if (stepId === undefined) throw new Error(`${unitId} names no step in its last order`)
  return stepId
}

const steps = (scene: OpenScene, unitId: string) => scene.unit(unitId).orders.map(step => [step.id, step.kind, step.state])
const pointOf = (scene: OpenScene, id: string) => scene.object(id)?.spatial.position?.point
const healthy = (scene: OpenScene) => expect(scene.connection.health?.().map(entry => entry.state)).toEqual(['ready'])

describe('Fieldwork job chains on a running clock', () => {
  test('plan edits use the observed stop order: an order or a removal against a plan that changed since is refused plan_changed', async () => {
    await withScene(async scene => {
      const unitId = 'c1'
      const plan = async () => (await scene.query<UnitOptions>(fieldworkQueryIds.unitOptions, { unitId })).plan
      await accepted(scene, ids.order, { units: [unitId], stops: [{ point: point(0.05) }], expectedPlan: [] })
      const before = await plan()
      await accepted(scene, ids.order, {
        units: [unitId], stops: [{ point: point(0.03) }, { point: point(0.04) }], when: 'after', expectedPlan: before,
      })
      expect((await plan()).map(stop => stop.id)).toEqual(['step-1', 'step-2', 'step-3'])
      expect((await scene.refusal(ids.order, {
        units: [unitId], stops: [{ point: point(0.06) }], when: 'now', expectedPlan: before,
      })).code).toBe('plan_changed')
      expect((await scene.refusal(ids.stopRemove, {
        unitId, stopId: 'step-2', expectedPlan: before,
      })).code).toBe('plan_changed')
      expect((await plan()).map(stop => stop.id)).toEqual(['step-1', 'step-2', 'step-3'])
      await accepted(scene, ids.order, {
        units: [unitId], stops: [{ point: point(0.06) }], when: 'now', expectedPlan: await plan(),
      })
      expect((await plan()).map(stop => stop.id)).toEqual(['step-4', 'step-2', 'step-3'])
      await accepted(scene, ids.stopRemove, { unitId, stopId: 'step-3', expectedPlan: await plan() })
      expect((await plan()).map(stop => stop.id)).toEqual(['step-4', 'step-2'])
      healthy(scene)
    })
  })

  test('an order after starts a free unit at once and waits behind a busy one; the caller learns each stop id; recommend proposes another unit', async () => {
    await withScene(async scene => {
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ taskId: 'low1' }], when: 'after' })
      expect(scene.unit('c1')).toMatchObject({ phase: 'mobilizing', taskId: 'low1', lastAction: { verb: 'send', target: 'low1' } })
      expect(createdStep(scene, 'c1')).toBe('step-1')

      scene.forward(1_000)
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ taskId: 'mid1' }], when: 'after' })
      expect(createdStep(scene, 'c1')).toBe('step-2')
      expect(steps(scene, 'c1')).toEqual([['step-1', 'serve', 'active'], ['step-2', 'serve', 'queued']])
      expect(scene.task('mid1').coverage.loads).toEqual([{ classId: middle, waiting: 1, covered: 0 }])
      const answer = await scene.query<Recommendation>(fieldworkQueryIds.recommend, { taskId: 'mid1' })
      expect(answer.proposal?.units.map(entry => entry.unitId) ?? []).not.toContain('c1')
      healthy(scene)
    })
  })

  test('removing a queued stop shortens the plan; removing the active one releases it and starts the next; an order is undone by its command', async () => {
    await withScene(async scene => {
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ taskId: 'low1' }] })
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ point: point(0.005, 0.005) }], when: 'after' })
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ taskId: 'mid1' }], when: 'after' })
      scene.forward(3_000)
      await accepted(scene, ids.stopRemove, { unitId: 'c1', stopId: 'step-2' })
      expect(steps(scene, 'c1')).toEqual([['step-1', 'serve', 'active'], ['step-3', 'serve', 'queued']])

      scene.forward(2_000)
      await accepted(scene, ids.stopRemove, { unitId: 'c1', stopId: 'step-1' })
      expect(scene.unit('c1')).toMatchObject({ phase: 'mobilizing', taskId: 'mid1', lastAction: { verb: 'send', target: 'mid1', by: 'standing-order:chain', stepId: 'step-3' } })
      expect(scene.task('low1')).toMatchObject({ alerts: [{ code: 'work_returned' }], coverage: { loads: [{ classId: low, waiting: 1, covered: 0 }] } })

      const ordered = await scene.invoke(ids.order, { units: ['c2'], stops: [{ taskId: 'top1' }] })
      expect(scene.task('top1').coverage.loads).toEqual([{ classId: top, waiting: 1, covered: 1 }])
      await accepted(scene, ids.undo, { unitId: 'c2', commandId: ordered.commandId })
      expect(scene.unit('c2')).toMatchObject({ phase: 'available', orders: [], atBase: true })
      expect(scene.task('top1').coverage.loads).toEqual([{ classId: top, waiting: 1, covered: 0 }])
      expect((await scene.refusal(ids.stopRemove, { unitId: 'c2', stopId: 'step-1' })).code).toBe('step_not_found')
      healthy(scene)
    })
  })

  test('a step is skipped under an alert when its task is closed or its site stops accepting, and the chain goes on', async () => {
    await withScene(async scene => {
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ taskId: 'low1' }] })
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ siteId: 's2' }], when: 'after' })
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ taskId: 'far1' }], when: 'after' })
      await accepted(scene, ids.order, { units: ['c2'], stops: [{ taskId: 'mid1' }] })
      await accepted(scene, ids.order, { units: ['c2'], stops: [{ taskId: 'top1' }], when: 'after' })
      scene.forward(10_000)
      await accepted(scene, ids.taskClose, { taskId: 'top1', reason: 'Withdrawn' })
      expect(scene.unit('c2')).toMatchObject({ taskId: 'mid1', orders: [{ id: 'step-1' }], alerts: [{ code: 'step_skipped', message: 'Skipped TOP1 (closed)' }] })

      await accepted(scene, ids.siteSet, { siteId: 's2', accepting: false })
      scene.forward(60_000)
      await scene.settle()
      expect(scene.unit('c1').alerts).toMatchObject([{ code: 'step_skipped', message: 'Skipped S2 (S2 is not accepting)' }])
      expect(scene.unit('c1')).toMatchObject({ phase: 'transporting', siteId: 's1', lastAction: { verb: 'deliver', by: 'standing-order:deliver' }, orders: [{ kind: 'deliver', state: 'active', by: 'standing-order:deliver' }, { kind: 'serve', target: { taskId: 'far1' }, state: 'queued' }] })
      scene.forward(300_000)
      await scene.settle()
      expect(scene.task('far1').pickedUp).toEqual({ [low]: 1 })
      healthy(scene)
    })
  })

  test('capacity is refused with the reason, and a delivery queued first makes room', async () => {
    await withScene(async scene => {
      await accepted(scene, ids.order, { units: ['d1'], stops: [{ taskId: 'low1' }] })
      expect(await scene.refusal(ids.order, { units: ['d1'], stops: [{ taskId: 'mid1' }], when: 'after' })).toEqual({ code: 'unit_loaded', reason: 'unit_loaded: D1 will have 1 person on board by then; add a delivery stop first' })
      await accepted(scene, ids.order, { units: ['d1'], stops: [{ siteId: 's1' }], when: 'after' })
      await accepted(scene, ids.order, { units: ['d1'], stops: [{ taskId: 'mid1' }], when: 'after' })
      expect(steps(scene, 'd1')).toEqual([['step-1', 'serve', 'active'], ['step-2', 'deliver', 'queued'], ['step-3', 'serve', 'queued']])
      scene.forward(120_000)
      await scene.settle()
      expect(scene.unit('s1').received).toEqual({ [low]: 1 })
      expect(scene.task('mid1').pickedUp).toEqual({ [middle]: 1 })
      healthy(scene)
    })
  })

  test('a divert removes only the current step; the queued chain follows the new task', async () => {
    await withScene(async scene => {
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ taskId: 'low1' }] })
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ point: point(0, 0.01) }], when: 'after' })
      scene.forward(5_000)
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ taskId: 'top1' }], when: 'now', drops: 'low1' })
      expect(steps(scene, 'c1')).toEqual([['step-3', 'serve', 'active'], ['step-2', 'move', 'queued']])
      expect(scene.task('low1').alerts).toMatchObject([{ code: 'work_returned' }])
      expect(createdStep(scene, 'c1')).toBe('step-3')
      healthy(scene)
    })
  })

  test('a plan stays within its limit, and a scene restored with a delivery in front of a full plan carries on', async () => {
    const written = engineSceneWith({ ...unitItem('c1', types.roadCarrier, lonLat(0)), ...unitItem('g1', types.pairServer, lonLat(0)), ...unitItem('s1', types.publicSite, lonLat(0.02)), ...taskItem('here', templates.load, lonLat(0), { [low]: 1 }) })
    const scene = await openScene({ scene: written })
    try {
      await accepted(scene, ids.order, { units: ['g1'], stops: [{ point: point(0.5) }] })
      for (let index = 1; index < 20; index++) await accepted(scene, ids.order, { units: ['g1'], stops: [{ point: point(0.5, 0.001 * index) }], when: 'after' })
      expect(await scene.refusal(ids.order, { units: ['g1'], stops: [{ point: point(0.4) }], when: 'after' })).toEqual({ code: 'chain_full', reason: 'chain_full: G1 already holds 20 stops; remove one first' })
      expect(scene.unit('g1').orders).toHaveLength(20)

      await accepted(scene, ids.order, { units: ['c1'], stops: [{ taskId: 'here' }] })
      for (let index = 1; index < 20; index++) await accepted(scene, ids.order, { units: ['c1'], stops: [{ point: point(-0.01, 0.001 * index) }], when: 'after' })
      scene.forward(6_000)
      await scene.settle()
      expect(scene.unit('c1').orders).toHaveLength(20)
      expect(scene.unit('c1')).toMatchObject({ phase: 'transporting', siteId: 's1' })
      expect(scene.unit('c1').orders[0]).toMatchObject({ kind: 'deliver', state: 'active', by: 'standing-order:deliver' })
      healthy(scene)

      const checkpoint = await scene.scene.checkpointForCopy()
      const restored = await openScene({ scene: written, restore: { snapshot: checkpoint.snapshot, runtimeState: checkpoint.runtimeStates[fieldworkRuntimeId] } })
      try {
        expect(restored.unit('c1')).toEqual(scene.unit('c1'))
        const targetMs = scene.nowMs() + 120_000
        for (const copy of [scene, restored]) {
          await copy.scene.setClock({ paused: true })
          await copy.scene.runMaximumPace(isoAt(targetMs), { shouldStop: () => false })
        }
        expect(restored.unit('c1')).toEqual(scene.unit('c1'))
        expect(restored.unit('s1').received).toEqual({ [low]: 1 })
        healthy(restored)
      } finally { await restored.close() }
    } finally { await scene.close() }
  })

  test('a chain across sites: pick up at one task, deliver at the second site, then serve another task', async () => {
    await withScene(async scene => {
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ taskId: 'low1' }] })
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ siteId: 's2' }], when: 'after' })
      await accepted(scene, ids.order, { units: ['c1'], stops: [{ taskId: 'far1' }], when: 'after' })
      expect(steps(scene, 'c1')).toEqual([['step-1', 'serve', 'active'], ['step-2', 'deliver', 'queued'], ['step-3', 'serve', 'queued']])
      expect(scene.task('far1').coverage.loads).toEqual([{ classId: low, waiting: 1, covered: 0 }])
      scene.forward(170_000)
      await scene.settle()
      expect(scene.unit('s2').received).toEqual({ [low]: 1 })
      expect(scene.unit('c1')).toMatchObject({ taskId: 'far1', orders: [{ id: 'step-3', state: 'active' }] })
      expect(scene.task('far1').coverage.loads).toEqual([{ classId: low, waiting: 1, covered: 1 }])
      scene.forward(300_000)
      await scene.settle()
      expect(scene.unit('s2').received).toEqual({ [low]: 2 })
      expect(scene.unit('c1').orders).toEqual([])
      healthy(scene)
    })
  })
})
