import { expect, test } from 'bun:test'
import { KNOT, range, STEP, toLocal } from '@leitbild/sea'
import { worldPlugins } from '../../app-assembly.ts'
import { compileScene } from '../../core/scenes/compile.ts'
import type { GivenScene } from '../../core/scenes/stored.ts'
import type { IsoTimestamp, OperationalObject } from '../../core/model/index.ts'
import { createDirectRoutingAdapter } from '../../routing/direct-adapter.ts'
import { builtinScene } from '../../scenes/definitions.ts'
import type { VesselData } from './model.ts'
import { createMaritimeRuntimeAdapter } from './runtime.ts'
import { BEGIN, openSession } from './test-session.ts'
import { maritimePluginView } from './ui-plugin.ts'

const scene = builtinScene('horten-moss-ferry'), compile = (given: typeof scene) => compileScene(given, worldPlugins, { routing: createDirectRoutingAdapter() })
const things = (await compile(scene)).initialObjects
const metres = ([aLon, aLat]: readonly number[], [bLon, bLat]: readonly number[]): number => range({ east: 0, north: 0 }, toLocal({ lon: aLon!, lat: aLat! }, { lon: bLon!, lat: bLat! }))
const HORTEN = [10.4896616, 59.4112035], MOSS = [10.6535767, 59.4294458]

test('the ferry sails from Horten to Moss and back, half an hour each way, and says what it does', async () => {
  const r = await openSession(things), said: string[] = []
  expect(await r.vessels()).toMatchObject([{ id: 'ferry', does: 'lies', berth: 'Horten', knots: 0, heading: 149.3, leaves: '2026-06-15T08:02:00.000Z' }])
  await r.advance(121)
  expect((await r.vessels())[0]).toMatchObject({ does: 'undocks', berth: 'Horten', guided: false })
  await r.advance(12 * 60)
  const half = (await r.vessels())[0]!
  expect(half).toMatchObject({ does: 'sails', berth: 'Moss', guided: false }); expect(half.knots).toBeCloseTo(13.5, 0)
  await r.advance(22 * 60 - 1)
  const moss = (await r.vessels())[0]!
  expect(moss).toMatchObject({ does: 'lies', berth: 'Moss', knots: 0, heading: 15 }); expect(metres(moss.at, MOSS)).toBeLessThan(0.08)
  await r.advance(35 * 60)
  const home = (await r.vessels())[0]!
  expect(metres(home.at, HORTEN)).toBeLessThan(400); expect(home.berth).toBe('Horten')
  for (const event of r.events) if (event.type === 'object.upserted' && event.history === 'record') said.push(event.object.operational.status)
  expect(said.slice(0, 7)).toEqual(['undocks', 'sails', 'docks', 'lies', 'undocks', 'sails', 'docks'])
  await r.runtime.close()
})

test('kept half way and opened again, in open water, docking or at a berth, it goes on step for step', async () => {
  for (const seconds of [60, 200, 1_000, 1_850]) {
    const one = await openSession(things)
    await one.advance(seconds); await one.runtime.checkpoint!()
    const state = structuredClone(one.state()), objects = await one.objects(), at = one.clock.read().currentTime
    createMaritimeRuntimeAdapter().refuseRestore!({ objects, runtimeState: state })
    const other = await openSession(things, { state, at, objects })
    expect(await other.vessels()).toEqual(await one.vessels())
    await one.advance(300); await other.advance(300)
    expect(await other.vessels()).toEqual(await one.vessels())
    await one.runtime.close(); await other.runtime.close()
    expect(other.state()).toEqual(one.state())
  }
})

test('while the scene plays it follows the clock by itself, and stands while the scene is paused', async () => {
  const r = await openSession(things)
  await r.advance(300)
  const set = (paused: boolean, on = 0): void => { r.clock.set({ ...r.clock.read(), paused, currentTime: new Date(Date.parse(r.clock.read().currentTime) + on).toISOString() as IsoTimestamp }) }
  const at = async () => (await r.vessels())[0]!.at, before = await at()
  await Bun.sleep(250); expect(await at()).toEqual(before)
  set(false, 60_000); await Bun.sleep(400); set(true)
  const moved = metres(before, await at()), sailed = (Date.parse(r.clock.read().currentTime) - Date.parse(BEGIN)) / 1_000 - 300
  expect(moved).toBeGreaterThan(60 * 12 * KNOT); expect(moved).toBeLessThan((sailed + STEP) * 13.6 * KNOT)
  await r.runtime.close()
})

const records = (r: { events: Awaited<ReturnType<typeof openSession>>['events'] }): string[] => r.events.flatMap(event => event.type === 'object.upserted' && event.history === 'record' ? [event.object.operational.status] : [])
/** The moment the ferry lies at Moss, in seconds since the scene began, found by sailing there. */
const arrival = async (): Promise<number> => {
  const r = await openSession(things); await r.advance(1_800)
  let at = 1_800; for (; (await r.vessels())[0]!.does !== 'lies'; at++) { if (at > 3_600) throw new Error('it never came'); await r.advance(1) }
  await r.runtime.close(); return at
}

test('paused, copied or closed in the very second it comes to its berth, the map and the record say that it lies there', async () => {
  const at = await arrival(), r = await openSession(things)
  await r.advance(at - 2); r.clock.set({ ...r.clock.read(), paused: false }); await Bun.sleep(150)
  // Its own look steps it into the berth and does not tell yet; then the scene sets the clock.
  const now = { ...r.clock.read(), paused: true, currentTime: new Date(Date.parse(BEGIN) + at * 1_000).toISOString() as IsoTimestamp }
  r.clock.set(now); await Bun.sleep(150); await r.runtime.setClock(now)
  const last = r.events.at(-1)!
  expect(last.type === 'object.upserted' && last.object.operational.status).toBe('lies'); expect(records(r)).toEqual(['undocks', 'sails', 'docks', 'lies'])
  await r.runtime.close()
})

test('after a server died, the record says each change once: none twice that it has, and none missing that it lacks', async () => {
  const one = await openSession(things); await one.advance(115); await one.runtime.checkpoint!()
  const state = structuredClone(one.state()), before = await one.objects(); await one.advance(10)
  const at = one.clock.read().currentTime, after = await one.objects(); await one.runtime.close()
  // the scene's record was saved after the vessels' own state, and has the departure
  const has = await openSession(things, { state, at, objects: after }); await has.runtime.setClock(has.clock.read()); await has.advance(250)
  expect(records(has)).toEqual(['sails']); await has.runtime.close()
  // it was saved before, and lacks it
  const lacks = await openSession(things, { state, at, objects: before }); await lacks.runtime.setClock(lacks.clock.read()); await lacks.advance(250)
  expect(records(lacks)).toEqual(['undocks', 'sails']); await lacks.runtime.close()
})

test('its object carries the place, the way it has left and the time to the next berth, and the page says when it leaves', async () => {
  const r = await openSession(things), show = maritimePluginView.presentation.presentObject, now = async () => (await r.objects())[0]!
  expect((await now()).spatial.route).toBeUndefined(); expect(show(await now()).summary).toBe('lies at Horten')
  await r.advance(150); expect(show(await now())).toMatchObject({ summary: 'leaves Horten', status: { label: 'leaving' }, mapLabel: 'Ferry' })
  await r.advance(850)
  const out = await now(), route = out.spatial.route!
  expect(route.planned!.coordinates[0]).toEqual(HORTEN as never); expect(route.progress!.segmentIndex).toBeGreaterThan(0); expect(show(out).glance![1]).toMatch(/^13\.\d kn on 08\d°, there in \d+ min$/)
  await r.advance(1_400)
  // stern first it says the way it goes, not where its bow points
  expect(show(await now()).glance![1]).toMatch(/ on 19\d°/)
  const back = (await now()).spatial.route!; expect(back.planned!.coordinates[0]).toEqual(MOSS as never)
  expect(back.progress!.segmentIndex).toBe(1)
  // Whichever way it goes, the next point lies ahead of it: nearer to the berth it goes to than the vessel is.
  const [here, next] = [(await now()).spatial.position!.point.coordinates, back.planned!.coordinates[back.progress!.segmentIndex]!]
  expect(metres(next, HORTEN)).toBeLessThan(metres(here, HORTEN))
  await r.runtime.close()
})

test('a state that is not of these vessels is refused, and so is a scene restored without one', async () => {
  const adapter = createMaritimeRuntimeAdapter(), r = await openSession(things), objects = await r.objects(), state = structuredClone(r.state()) as { atMs: number; voyages: Record<string, unknown> }
  const refused = (runtimeState: unknown, kept = objects) => { try { void adapter.refuseRestore!({ objects: kept, runtimeState }); return '' } catch (error) { return (error as Error).message } }
  expect(refused(state)).toBe(''); expect(refused(null)).toContain('cannot be read'); expect(refused({ ...state, voyages: { other: state.voyages['ferry'] } })).toContain('other vessels')
  const { astern: _, ...before } = (objects[0]!.pluginData as unknown as VesselData).now; expect(refused(state, [{ ...objects[0]!, pluginData: { ...objects[0]!.pluginData as object, now: before } } as OperationalObject])).toContain('not how a vessel is kept now')
  await expect(openSession(things, { state: null, at: BEGIN, objects })).rejects.toThrow('cannot be read')
  await r.runtime.close()
})

test('a vessel that does not state its thrusters is only guided at its berths, and the page and the query say so', async () => {
  const without = things.map(thing => { const { settings, ...data } = structuredClone(thing.pluginData) as unknown as { settings: Record<string, unknown> }; for (const fact of ['draught', 'thruster-pull', 'thruster-place']) delete settings[fact]; return { ...thing, pluginData: { ...data, settings } } as unknown as OperationalObject })
  const r = await openSession(without); await r.advance(150)
  expect((await r.vessels())[0]).toMatchObject({ does: 'guided-out', guided: true })
  expect(maritimePluginView.presentation.presentObject((await r.objects())[0]!)).toMatchObject({ summary: 'leaves Horten, guided', status: { label: 'guided' }, mapLabel: 'Ferry · guided' })
  await r.runtime.close()
})

test('a route that cannot be sailed is refused in words when the scene is made', async () => {
  const ferry = scene.arranged.parts['ferry']!, route = (ferry.set as { route: { at: number[] }[] }).route
  const made = (points: object[]) => compile({ ...scene, arranged: { ...scene.arranged, parts: { ferry: { ...ferry, set: { route: points } } } } } as GivenScene as typeof scene)
  await expect(made([route[0]!, { at: [10.4901, 59.4105] }, ...route.slice(2)])).rejects.toThrow('too near for it to come in')
  await expect(made(route.slice(1))).rejects.toThrow('begins and ends at a berth')
  await expect(made([...route.slice(0, -1), { ...route.at(-1)!, berth: { ...(route.at(-1) as unknown as { berth: object }).berth, name: 'Horten' } }])).rejects.toThrow('a name of its own')
})

const KARI = { holder: 'kari-page', name: 'Kari' }, OLA = { holder: 'ola-page-1', name: 'Ola' }
test('told to wait it lies at its berth, and leaves when a person or an agent says so', async () => {
  const r = await openSession(things)
  expect(await r.order('vessel.order', { order: 'hold' }, 'person')).toBeUndefined()
  await r.advance(20 * 60)
  const waits = (await r.vessels())[0]!
  expect(waits).toMatchObject({ does: 'lies', waits: 'berth' }); expect(waits).not.toHaveProperty('leaves')
  expect(await r.order('vessel.order', { order: 'leave' }, 'ai')).toBeUndefined()
  await r.advance(1)
  expect((await r.vessels())[0]).toMatchObject({ does: 'undocks' })
  expect(await r.order('vessel.order', { order: 'leave' }, 'system')).toContain('on its way already')
  expect(await r.order('vessel.order', { order: 'hold' })).toContain('Nobody is known')
  expect(await r.order('vessel.order', { vessel: 'nemo', order: 'hold' }, 'ai')).toContain('no vessel nemo')
  await r.runtime.close()
})

test('one person has it at a time: it sails as they order, nobody else orders it, and given back it comes into Moss', async () => {
  const r = await openSession(things)
  expect(await r.order('control.take', KARI, 'person')).toContain('tell it to leave')
  await r.advance(12 * 60)
  const before = (await r.vessels())[0]!
  expect(await r.order('course.set', { holder: KARI.holder, course: 60 }, 'person')).toContain('take it over first')
  expect(await r.order('control.take', KARI, 'person')).toBeUndefined()
  expect((await r.vessels(KARI.holder))[0]).toMatchObject({ does: 'hand', berth: 'Moss', hand: { by: 'Kari', mine: true, knots: expect.closeTo(before.knots, 0) } })
  expect((await r.vessels(OLA.holder))[0]!.hand).toMatchObject({ by: 'Kari', mine: false }); expect((await r.vessels())[0]!.hand).toMatchObject({ mine: false })
  const kari = { holder: KARI.holder }, ola = { holder: OLA.holder }
  expect(await r.order('course.set', { ...kari, course: 45, knots: 8 }, 'person')).toBeUndefined()
  await r.advance(300)
  const steered = (await r.vessels())[0]!
  expect(Math.abs(steered.heading - 45)).toBeLessThan(3); expect(Math.abs(steered.knots - 8)).toBeLessThan(0.5)
  for (const refused of [await r.order('course.set', { ...ola, course: 90 }, 'person'), await r.order('control.take', OLA, 'person'), await r.order('control.take', { over: true }, 'ai'), await r.order('vessel.order', { order: 'hold' }, 'ai')]) expect(refused).toBe('Kari has it')
  // whose page is gone is relieved by another person
  expect(await r.order('control.take', { ...OLA, over: true }, 'person')).toBeUndefined()
  expect((await r.vessels(OLA.holder))[0]!.hand).toMatchObject({ by: 'Ola', mine: true, course: 45, knots: 8 }); expect(await r.order('course.set', { ...kari, knots: 3 }, 'person')).toBe('Ola has it')
  expect(await r.order('control.give', ola, 'person')).toBeUndefined()
  expect((await r.vessels())[0]).not.toHaveProperty('hand')
  await r.advance(40 * 60)
  expect(r.events.some(e => e.type === 'object.upserted' && e.history === 'record' && e.object.operational.status === 'lies' && (e.object.pluginData as VesselData).now.berth === 'Moss')).toBe(true)
  await r.runtime.close()
})

test('an order is told and written down at once, with the order it comes from, and is kept with who has the ferry', async () => {
  const one = await openSession(things)
  await one.advance(12 * 60); one.events.length = 0
  await one.order('control.take', KARI, 'person'); await one.order('course.set', { holder: KARI.holder, knots: 5 }, 'person')
  const written = one.events.flatMap(e => e.type === 'object.upserted' && e.history === 'record' ? [e] : [])
  expect(written.map(e => [(e.object.pluginData as VesselData).now.hand, (e.provenance as { causedByCommandId?: string }).causedByCommandId])).toEqual([[expect.objectContaining({ by: 'Kari' }), 'c1'], [expect.objectContaining({ knots: 5 }), 'c2']])
  expect(JSON.stringify(written)).not.toContain(KARI.holder)
  const state = structuredClone(one.state()), objects = await one.objects(), at = one.clock.read().currentTime
  const other = await openSession(things, { state, at, objects })
  expect(await other.order('course.set', { holder: KARI.holder, course: 10 }, 'person')).toBeUndefined()
  await one.runtime.close(); await other.runtime.close()
  expect(() => createMaritimeRuntimeAdapter().refuseRestore!({ objects, runtimeState: { ...state as object, hands: {} } })).toThrow('does not say who has it')
})

test('the page says that it waits, who has it and what they have ordered', async () => {
  const r = await openSession(things), says = async () => maritimePluginView.presentation.presentObject((await r.objects())[0]!)
  await r.order('vessel.order', { order: 'hold' }, 'person')
  expect((await says()).summary).toBe('waits at Horten')
  await r.order('vessel.order', { order: 'leave' }, 'person'); await r.advance(12 * 60)
  await r.order('vessel.order', { order: 'hold' }, 'person')
  expect((await says()).summary).toBe('stops on the water, bound for Moss'); await r.advance(300)
  expect((await says()).glance).toEqual(['waits on the water, bound for Moss'])
  await r.order('vessel.order', { order: 'leave' }, 'person'); await r.advance(1); await r.order('control.take', KARI, 'person'); await r.order('course.set', { holder: KARI.holder, course: 7, knots: 9 }, 'person')
  const { summary, glance, mapLabel } = await says()
  expect([summary, mapLabel]).toEqual(['steered by Kari', 'Ferry · Kari has it']); expect(glance!.join(' ')).toContain('ordered 007°, 9.0 kn')
  await r.runtime.close()
})

test('an order that was kept but not written into the record before the server died is written when it opens again', async () => {
  const one = await openSession(things), before = await one.objects()
  await one.order('vessel.order', { order: 'hold' }, 'person')
  const other = await openSession(things, { state: structuredClone(one.state()), at: one.clock.read().currentTime, objects: before })
  await other.advance(1)
  expect(other.events.map(e => e.type === 'object.upserted' && (e.object.pluginData as VesselData).now.waits)).toEqual(['berth'])
  await one.runtime.close(); await other.runtime.close()
})
