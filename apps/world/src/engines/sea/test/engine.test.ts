// The engine alone, with a made-up read and no session.
import { expect, test } from 'bun:test'
import { checkDefinition, type Data, type Named } from '@leitbild/scenario'
import { KNOT, range, toLocal } from '@leitbild/sea'
import { alone, ferry, files, route, scenario, written } from './definitions.ts'

const metres = (at: Data, to: { lon: number; lat: number }): number => range({ east: 0, north: 0 }, toLocal(to, at as { lon: number; lat: number }))
const [horten, moss] = [route.points[0]!.at, route.points.at(-1)!.at]
const points = (...changes: object[]): Named<Data> => ({ ...ferry, route: { points: changes } as unknown as Data })
/** As a file holds it. */
const filed = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T

test('every definition has no fault of the form, and lies in the file of its name', () => {
  expect(files).toEqual(written.map(({ name }) => `${name.slice('sea/'.length)}.json`).sort())
  for (const definition of [...written, scenario]) expect(checkDefinition(definition).faults).toBeUndefined()
})

test('a vessel that a view draws in 3D shows its draught, and states one: so it lies in the water and not on the ground', () => {
  type Written = { name: string; of?: string; parameters?: Named<{ is?: Data }>; visuals?: { '3d'?: { shows?: Named<string> } } }
  const all = new Map((written as readonly Written[]).map(each => [each.name, each])), isVessel = ({ name, of }: Written): boolean => name === 'sea/vessel' || (of !== undefined && isVessel(all.get(of)!))
  const drawn = [...all.values()].filter(each => isVessel(each) && each.visuals?.['3d'] !== undefined)
  expect(drawn.map(({ name }) => name)).toEqual(['sea/car-ferry'])
  for (const { visuals, parameters } of drawn) expect([visuals!['3d']!.shows!.draught, typeof parameters!.draught!.is]).toEqual(['draught', 'number'])
})

test('the ferry sails from Horten to Moss and back, 34 minutes each way, and says what it does', async () => {
  const one = alone(), did: Data[] = []
  expect(await one.compute(0)).toMatchObject({ does: 'lies', berth: 'Horten', speed: 0, heading: 149.3, waits: 'no', 'leaves at': 120, 'next point': 0 })
  const until = async (time: number) => { while (one.time < time) { const { does } = await one.compute(one.time + 1); if (does !== did.at(-1)) did.push(does!) } return one.variables }
  expect(await until(121)).toMatchObject({ does: 'undocks', berth: 'Horten' })
  const half = await until(841)
  expect(half).toMatchObject({ does: 'sails', berth: 'Moss', way: 1, astern: false }); expect(half.speed).toBeCloseTo(13.5, 0)
  expect(half['there at'] as number).toBeGreaterThan(1_900); expect(half['to go'] as number).toBeGreaterThan(3_000)
  const there = await until(2_160)
  expect(there).toMatchObject({ does: 'lies', berth: 'Moss', speed: 0, heading: 15, 'to go': null }); expect(metres(there.at!, moss)).toBeLessThan(0.08)
  const back = await until(2_900)
  expect(back).toMatchObject({ berth: 'Horten', way: -1, astern: true }); expect(back.speed as number).toBeLessThan(0)
  // The next point lies ahead of it on the way back too.
  expect(metres(route.points[back['next point'] as number]!.at, horten)).toBeLessThan(metres(back.at!, horten))
  expect(metres((await until(4_260)).at!, horten)).toBeLessThan(400)
  expect(did.slice(0, 8)).toEqual(['lies', 'undocks', 'sails', 'docks', 'lies', 'undocks', 'sails', 'docks'])
})

test('how long the steps of the session are changes nothing', async () => {
  const [one, other] = [alone(), alone()]
  await one.pass(400); await other.pass(400, 0.25)
  expect(other.variables).toEqual(one.variables)
})

test('kept at a berth, undocking, on open water, waiting, docking or steered by hand, and started from what it left, every variable equals a run never kept', async () => {
  for (const [time, steered, waits] of [[60, false, false], [150.5, false, false], [1_000, false, false], [1_000, false, true], [1_900, false, false], [900, true, false]] as const) {
    const one = alone()
    await one.compute(0); await one.pass(time - 100 > 0 ? time - 40 : time)
    if (waits) expect(await one.request('wait')).toMatchObject({ done: true })
    if (steered) { one.take(true); expect(await one.request('steer', { course: 60, speed: 9 })).toMatchObject({ done: true }) }
    if (one.time < time) await one.pass(time - one.time)
    // Everything it carries is a variable already: it gives nothing beyond them.
    expect(await one.carries()).toBeUndefined()
    const kept = filed(one.variables), at = one.time
    // With no time passed and nothing changed, nothing is otherwise.
    await one.compute(at); expect(one.variables).toEqual(kept)
    const other = alone(ferry, kept, at); if (steered) other.take(true)
    expect(other.variables).toEqual(one.variables)
    for (let i = 0; i < 400; i++) { await one.compute(at + i + 1); await other.compute(at + i + 1); expect(other.variables).toEqual(one.variables) }
  }
})

test('a voyage of another route is refused at start with the reason, and so is a route set while it sails', async () => {
  const one = alone(); await one.pass(1_000)
  const [first, second, ...rest] = route.points, other = points({ ...first, berth: { ...first!.berth!, lies: 60 } }, second!, ...rest)
  await expect(alone(other, one.variables, 1_000).compute(1_000)).rejects.toThrow('/ferry: its voyage is of another route than the one it has')
  await expect(alone(ferry, { voyage: {} }).compute(0)).rejects.toThrow('of another route')
  // The same route, written with another name of a berth, is the same route.
  await alone(points({ ...first, berth: { ...first!.berth!, name: 'West' } }, second!, ...rest), one.variables, 1_000).compute(1_001)
  // Begun anew it takes the other route.
  expect(await alone(other).compute(0)).toMatchObject({ does: 'lies', 'leaves at': 60 })
})

test('a route that cannot be sailed, and a vessel that lacks what it needs, are refused in words', async () => {
  const [first, , ...rest] = route.points, last = route.points.at(-1)!, refused = (parameters: Named<Data>) => expect(alone(parameters).compute(0)).rejects
  await refused(points(first!, { at: { lon: 10.4901, lat: 59.4105 } }, ...rest)).toThrow('too near for it to come in')
  await refused(points(...route.points.slice(1))).toThrow('begins and ends at a berth')
  await refused(points(...route.points.slice(0, -1), { ...last, berth: { ...last.berth!, name: 'Horten' } })).toThrow('a name of its own')
  await refused(points(first!, { at: { lon: 10.5 } }, ...rest)).toThrow('its route is not written as a route')
  const { length: _, ...without } = ferry
  await refused(without).toThrow('/ferry: A vessel states its length')
})

test('a vessel that does not state its thrusters is only guided at its berths, and says that nothing is learnt there', async () => {
  const { draught: _, 'thruster-pull': __, 'thruster-place': ___, ...without } = ferry, one = alone(without)
  await one.pass(150)
  expect(one.variables.does).toBe('guided-out')
  expect(await one.request('leaves out')).toMatchObject({ done: true, tells: { 'at a berth': [expect.stringContaining('nothing about docking can be learnt')] } })
  expect(await alone().request('leaves out')).toMatchObject({ tells: { 'on open water': expect.arrayContaining([expect.any(String)]), assumed: expect.arrayContaining([expect.any(String)]) } })
})

test('told to wait it lies at its berth until it is told to sail; on the water it stops, waits and sails on', async () => {
  const one = alone(); await one.compute(0)
  expect(await one.request('wait', {}, '/desk')).toMatchObject({ done: true, told: 'It waits at Horten.' })
  expect(await one.pass(1_200)).toMatchObject({ does: 'lies', waits: 'berth', 'leaves at': null })
  expect(await one.request('sail', {}, '/desk')).toMatchObject({ done: true, told: 'It leaves its berth.' })
  expect(await one.pass(1)).toMatchObject({ does: 'undocks', waits: 'no' })
  expect(await one.request('sail', {}, '/desk')).toMatchObject({ done: false, why: expect.stringContaining('on its way already') })
  await one.pass(600)
  expect(await one.request('wait')).toMatchObject({ done: true, told: 'It stops on the water and waits there.' })
  const waits = await one.pass(400); expect(waits).toMatchObject({ does: 'sails', waits: 'here', 'to go': null }); expect(Math.abs(waits.speed as number)).toBeLessThan(0.1)
  await one.request('sail'); expect((await one.pass(200)).speed as number).toBeGreaterThan(8)
})

test('while its bridge is taken it is steered from there; left, it comes into its berth by itself', async () => {
  const one = alone(); await one.pass(720)
  const before = one.variables
  one.take(true)
  const taken = await one.compute(720)
  expect(taken).toMatchObject({ does: 'hand', berth: 'Moss' }); expect(taken['ordered speed'] as number).toBeCloseTo(before.speed as number, 0)
  expect(await one.request('steer', { course: 45, speed: 8 })).toMatchObject({ done: true, told: expect.stringContaining('45 degrees at 8 knots') })
  const steered = await one.pass(300)
  expect(Math.abs((steered.heading as number) - 45)).toBeLessThan(3); expect(Math.abs((steered.speed as number) - 8)).toBeLessThan(0.5)
  expect(await one.request('steer', { course: 90 }, '/desk')).toMatchObject({ done: false, instead: expect.stringContaining('/ferry/bridge') })
  expect(await one.request('wait', {}, '/desk')).toMatchObject({ done: false, why: expect.stringContaining('taken over') })
  expect(await one.request('steer')).toMatchObject({ done: false, instead: 'Send a course, a speed or both.' })
  expect(await one.request('steer', { speed: 40 })).toMatchObject({ done: false, why: expect.stringContaining('It sails between 0 and 15') })
  expect(await one.request('way back')).toMatchObject({ done: true, tells: { 'comes in': true } })
  one.take(false)
  expect(await one.pass(1)).toMatchObject({ does: 'sails', 'ordered course': null })
  let came = false; for (let i = 0; i < 2_400 && !came; i++) came = (await one.pass(1)).does === 'lies'
  expect([came, one.variables.berth]).toEqual([true, 'Moss'])
})

test('taken at its berth it goes out by itself, and is steered by hand from open water on', async () => {
  const one = alone(); one.take(true); await one.pass(150)
  expect(one.variables.does).toBe('undocks')
  expect(await one.request('steer', { course: 90 })).toMatchObject({ done: false, why: expect.stringContaining('wait until it is on open water') })
  let by = 0; while ((await one.pass(1)).does !== 'hand') if (++by > 600) throw new Error('it was never handed over')
  expect(await one.request('steer', { course: 90 })).toMatchObject({ done: true })
})

test('left where it finds no way into its berth it stops and says why; taken again it is steered on', async () => {
  const one = alone(); await one.pass(720); one.take(true); await one.compute(720)
  // Past the berth, and far beside its line.
  await one.request('steer', { course: 60, speed: 15 }); await one.pass(1_300)
  expect(await one.request('way back')).toMatchObject({ done: true, tells: { 'comes in': false, why: expect.any(String) } })
  one.take(false)
  expect(await one.pass(1)).toMatchObject({ does: 'stopped', why: expect.stringContaining('would not come into its berth') })
  expect(Math.abs((await one.pass(900)).speed as number) * KNOT).toBeLessThan(0.1)
  expect(await one.request('sail', {}, '/desk')).toMatchObject({ done: false, why: expect.stringContaining('take it over') })
  one.take(true)
  expect(await one.compute(one.time)).toMatchObject({ does: 'hand', why: null })
})

test('a voyage that is on no part of its route is refused: which way it goes, which end leads and where on the route it is', async () => {
  const one = alone(); await one.pass(300)
  const voyage = one.variables.voyage as Named<Data> & { readonly now: Named<Data> }
  for (const wrong of [{ way: 0 }, { ends: 0 }, { at: 99 }, { at: 0.5 }, { at: 7, way: 1 }]) {
    const other = alone(ferry, { ...one.variables, voyage: { ...voyage, now: { ...voyage.now, ...wrong } } }, 300)
    await expect(other.compute(301)).rejects.toThrow('its voyage is on no part of its route')
  }
  expect(await alone(ferry, one.variables, 300).compute(301)).toMatchObject({ does: 'sails' })
})
