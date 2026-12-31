import { describe, expect, test } from 'bun:test'
import type { IsoTimestamp } from '../../../core/model/index.ts'
import { advance, arrivalAt, at, commanding, config, emptyState, low, newTask, newUnit, pointOf, refusalOf, run, runAll, send, start, taskOf, templates, types, unitOf } from '../fixtures/engine-harness.ts'
import { readSituation } from '../../../engines/dispatch/laws/situation/situation.ts'
import { handLostBy } from '../../../engines/dispatch/laws/ids.ts'
import { openViewer } from '../../../engines/dispatch/laws/viewer.ts'
import type { Intent } from '../../../engines/dispatch/laws/engine/intents.ts'
import { motionOf, type EngineState } from '../../../engines/dispatch/laws/engine/model.ts'
import { legEnd } from '../../../engines/dispatch/laws/engine/movement.ts'
import { engineObjects, readEngineState, runtimeStateOf, unitObject } from './objects.ts'

/** Stopping a unit where it is, driving it by hand, and letting it go on (halt.ts). */

const halt = (unitId: string, halted = true): Intent => ({ kind: 'unit.halt', unitId, halted })
const place = (unitId: string, east: number, north = 0, speedMps = 12): Intent => ({ kind: 'unit.place', unitId, at: at(east, north), speedMps })
const stamp = (state: EngineState) => ({ at: new Date(state.timeMs).toISOString() as IsoTimestamp, provenance: { source: 'simulator' as const } })
const objectOf = (state: EngineState, id: string) => unitObject(state, unitOf(state, id), motionOf(state, id), stamp(state))
const rowOf = (state: EngineState, id: string) => readSituation({ state, viewer: openViewer, roles: [] }).units.find(unit => unit.id === id)!

/** u1 on its way to t1, ten seconds out. */
const underway = async () => await advance(await run(await runAll(emptyState(), [
  newUnit('u1', types.roadCarrier, at(0)),
  newTask('t1', templates.load, at(0.05), { [low]: 1 }),
]), send(['u1'], { taskId: 't1' }), commanding('command-1')), start + 10_000)

describe('a stopped unit', () => {
  test('stands where it is with its plan, task, last order and Undo kept, and goes on along its way when let go', async () => {
    const moving = await underway()
    const stopped = await run(moving, halt('u1'), commanding('command-2'))
    const later = await advance(stopped, start + 600_000)
    expect(pointOf(later, 'u1')).toEqual(pointOf(moving, 'u1'))
    const { held, ...rest } = unitOf(later, 'u1')
    expect(held).toBe(true)
    expect(rest).toEqual(unitOf(moving, 'u1'))
    const object = objectOf(later, 'u1')
    expect(object.spatial.position?.speedMps).toBe(0)
    expect(object.spatial.route?.progress).toEqual({ ...objectOf(moving, 'u1').spatial.route!.progress!, updatedAt: stamp(later).at })
    expect(object.spatial.route).not.toHaveProperty('etaSeconds')
    expect(rowOf(later, 'u1')).toMatchObject({ status: { word: 'Stopped' }, stopped: true })
    expect(rowOf(moving, 'u1').stopped).toBe(false)

    const released = await run(later, halt('u1', false))
    expect(unitOf(released, 'u1')).toEqual(unitOf(moving, 'u1'))
    // Exactly the time it stood is lost.
    expect(arrivalAt(released, 'u1')).toBe(arrivalAt(moving, 'u1') + 590_000)
    const arrived = await advance(released, arrivalAt(released, 'u1'))
    expect(unitOf(arrived, 'u1').phase).toBe('on-task')
  })

  test('driven off its way it has no progress there, shows the speed it is driven at, and goes on by a new way to the same place', async () => {
    let state = await run(await underway(), halt('u1'))
    const end = legEnd(unitOf(state, 'u1').leg!)
    state = await run(state, place('u1', 0.003, 0.002))
    const driven = objectOf(state, 'u1')
    expect(driven.spatial.position).toMatchObject({ point: at(0.003, 0.002), speedMps: 12 })
    expect(driven.spatial.route?.planned?.coordinates.at(-1)).toEqual([...end.coordinates])
    expect(driven.spatial.route).not.toHaveProperty('progress')
    state = await advance(state, start + 60_000)
    expect(pointOf(state, 'u1')).toEqual(at(0.003, 0.002))

    const released = await run(state, halt('u1', false))
    const unit = unitOf(released, 'u1')
    expect(unit.held).toBeUndefined()
    expect(unit).toMatchObject({ phase: 'en-route', taskId: 't1' })
    expect(unit.leg!.geometry.coordinates[0]).toEqual([...at(0.003, 0.002).coordinates])
    expect(legEnd(unit.leg!)).toEqual(end)
    expect(motionOf(released, 'u1').progressMs).toBe(0)
    expect(motionOf(released, 'u1').speedMps).toBeUndefined()
    expect(objectOf(released, 'u1').spatial.route).toHaveProperty('progress')
    expect(unitOf(await advance(released, arrivalAt(released, 'u1')), 'u1').phase).toBe('on-task')
  })

  test('no standing order takes it home; let go, its idle time counts anew', async () => {
    let state = await runAll(emptyState(), [
      newUnit('g1', types.pairServer, at(0)), newUnit('g2', types.pairServer, at(0)),
      newTask('pair', templates.pair, at(0.01)),
      send(['g1', 'g2'], { taskId: 'pair' }),
    ])
    state = await advance(state, start + 60_000)
    expect(unitOf(state, 'g1')).toMatchObject({ phase: 'available', atBase: false })
    // Both would go home 30 s after their work; only the one let alone does.
    const idleSince = state.timeMs
    state = await advance(await run(state, halt('g1')), idleSince + 300_000)
    expect([unitOf(state, 'g1').phase, unitOf(state, 'g2').atBase]).toEqual(['available', true])
    state = await run(state, halt('g1', false))
    expect(unitOf(await advance(state, idleSince + 329_000), 'g1').phase).toBe('available')
    expect(unitOf(await advance(state, idleSince + 331_000), 'g1').phase).toBe('returning')
  })

  test('driven from its base it is away from it', async () => {
    let state = await runAll(emptyState(), [newUnit('g1', types.pairServer, at(0)), halt('g1')])
    expect(unitOf(state, 'g1').atBase).toBe(true)
    state = await run(state, place('g1', 0.002))
    expect(unitOf(state, 'g1').atBase).toBe(false)
    const again = await run(state, place('g1', 0.004))
    // Only the first place changes the record: the rest is motion.
    expect(unitOf(again, 'g1')).toBe(unitOf(state, 'g1'))
  })

  test('stopped to be driven, it goes on without its driver and its record says so; stopped by somebody meanwhile, it stays stopped', async () => {
    const byHand: Intent = { kind: 'unit.halt', unitId: 'u1', halted: true, byHand: true }
    const driven = await run(await run(await underway(), byHand), place('u1', 0.003, 0.002))
    expect(unitOf(driven, 'u1')).toMatchObject({ held: true, byHand: true })
    expect(rowOf(driven, 'u1')).toMatchObject({ status: { word: 'Driven by hand' }, stopped: true })
    const left = unitOf(await run(driven, halt('u1', false), { ...commanding('command-3'), by: handLostBy }), 'u1')
    expect(left).toMatchObject({ phase: 'en-route', taskId: 't1', lastAction: { verb: 'resume', by: handLostBy }, lastCommand: { id: 'command-1' } })
    expect([left.held, left.byHand]).toEqual([undefined, undefined])
    // Let go by its driver it is no news.
    expect(unitOf(await run(driven, halt('u1', false)), 'u1').lastAction).toEqual(unitOf(driven, 'u1').lastAction)
    const stopped = unitOf(await run(driven, halt('u1')), 'u1')
    expect([stopped.held, stopped.byHand]).toEqual([true, undefined])
    // One that was stopped before is driven as it is.
    expect(unitOf(await run(await run(await underway(), halt('u1')), byHand), 'u1').byHand).toBeUndefined()
  })

  test('an order, the same order again, or a recall starts it', async () => {
    const stopped = await run(await run(await underway(), halt('u1')), place('u1', 0.003, 0.002))
    const elsewhere = await run(await run(stopped, newTask('t2', templates.load, at(0.06), { [low]: 1 })), send(['u1'], { taskId: 't2' }, 't1'))
    const same = await run(stopped, send(['u1'], { taskId: 't1' }, 't1'))
    const home = await run(stopped, { kind: 'recall', unitId: 'u1' })
    for (const state of [elsewhere, same, home]) {
      expect(unitOf(state, 'u1').held).toBeUndefined()
      expect(motionOf(state, 'u1').speedMps).toBeUndefined()
      expect(unitOf(state, 'u1').leg!.geometry.coordinates[0]).toEqual([...at(0.003, 0.002).coordinates])
      expect(pointOf(await advance(state, state.timeMs + 30_000), 'u1')).not.toEqual(at(0.003, 0.002))
    }
    expect(unitOf(elsewhere, 'u1').taskId).toBe('t2')
    expect(unitOf(same, 'u1')).toMatchObject({ taskId: 't1', lastCommand: { id: 'command-1' } })
    expect(unitOf(home, 'u1').phase).toBe('returning')
    // A stop queued behind does not start it.
    const queued = await run(stopped, { kind: 'order', units: ['u1'], stops: [{ point: at(0.07) }], when: 'after' })
    expect(unitOf(queued, 'u1')).toMatchObject({ held: true })
    expect(unitOf(queued, 'u1').orders).toHaveLength(2)
  })

  test('what is not stopped takes no place, none leaps, and one at its work or that cannot move is not stopped', async () => {
    const moving = await underway()
    expect((await refusalOf(moving, place('u1', 0.003))).code).toBe('unit_not_stopped')
    const stopped = await run(moving, halt('u1'))
    expect((await refusalOf(stopped, place('u1', 0.05))).code).toBe('place_too_far')
    for (const intent of [halt('nobody'), place('nobody', 0)]) expect((await refusalOf(stopped, intent)).code).toBe('not_in_picture')
    const arrived = await advance(moving, arrivalAt(moving, 'u1'))
    expect((await refusalOf(arrived, halt('u1'))).code).toBe('unit_committed')
    const still = await run(moving, newUnit('s1', types.publicSite, at(0.02)))
    expect((await refusalOf(still, halt('s1'))).code).toBe('unit_unavailable')
    // Twice the same is no refusal and changes nothing.
    expect(unitOf(await run(stopped, halt('u1')), 'u1')).toBe(unitOf(stopped, 'u1'))
    expect(unitOf(await run(moving, halt('u1', false)), 'u1')).toBe(unitOf(moving, 'u1'))
    expect(taskOf(stopped, 't1').coverage).toEqual(taskOf(moving, 't1').coverage)
  })

  test('it is saved and read back as it stands, on its way and off it', async () => {
    const stopped = await run(await underway(), halt('u1'))
    for (const state of [stopped, await run(stopped, place('u1', 0.003, 0.002, 0))]) {
      const saved = JSON.parse(JSON.stringify({ objects: engineObjects(state, () => stamp(state)), runtime: runtimeStateOf(state) }))
      const restored = readEngineState({ config, sides: [], ...saved })
      expect(unitOf(restored, 'u1')).toEqual(unitOf(state, 'u1'))
      expect(objectOf(restored, 'u1').spatial).toEqual(objectOf(state, 'u1').spatial)
      const [a, b] = await Promise.all([state, restored].map(from => run(from, halt('u1', false))))
      expect(unitOf(b!, 'u1')).toEqual(unitOf(a!, 'u1'))
      expect(pointOf(await advance(b!, start + 40_000), 'u1')).toEqual(pointOf(await advance(a!, start + 40_000), 'u1'))
    }
  })
})
