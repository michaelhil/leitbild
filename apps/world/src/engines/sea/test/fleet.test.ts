// Many vessels of one engine: the work to try their ways is counted for all of them together.
import { expect, test } from 'bun:test'
import { type Data, type Engine, isRefusal, type Named, type ReadComponent, readOf } from '@leitbild/scenario'
import { MOST_WORK } from '@leitbild/sea'
import { engine } from '../engine.ts'
import { sailingOf } from '../route.ts'
import { ferry, route } from './definitions.ts'

type One = { readonly parameters: Named<Data>; variables: Named<Data>; readonly taken?: boolean }
/** The ferry at so many knots, `lies` seconds longer at each berth: a route of its own. */
const sails = (knots: number, lies = 0): One => ({
  parameters: { ...ferry, route: { points: route.points.map(point => ({ ...point, knots: Math.min(knots, point.knots ?? knots), ...(point.berth && { berth: { ...point.berth, lies: point.berth.lies + lies } }) })) } as unknown as Data }, variables: {},
})
const read = (fleet: Named<One>, time = 0) => readOf('/sea', {
  '/sea': {}, ...Object.fromEntries(Object.entries(fleet).flatMap(([name, { taken = false, ...one }]): [string, Partial<ReadComponent>][] => [[name, { ...one, contains: [`${name}/bridge`], ...(one.variables.at ? { where: one.variables.at as never } : {}) }], [`${name}/bridge`, { taken }]])),
}, { moves: Object.keys(fleet), computedTo: time })
const fleetOf = (many: number, one: (i: number) => One): Named<One> => Object.fromEntries(Array.from({ length: many }, (_, i) => [`/v${i}`, one(i)]))
const starts = async (fleet: Named<One>, time = 0): Promise<Engine> => { const gave = await engine(read(fleet, time)); if (isRefusal(gave)) throw new Error(gave.why); return gave }
const TOGETHER = 'together with the ways of the other vessels it is too much to try. Let fewer vessels sail'

test('many slow vessels in one scenario are refused, and no more is sailed for it than for one route', async () => {
  const work = { left: MOST_WORK }, slow = fleetOf(500, i => sails(0.3, i)); let tried = 0
  expect(() => { for (const { parameters } of Object.values(slow)) { tried += 1; sailingOf(parameters, work) } }).toThrow(TOGETHER)
  // The step at which it is over is the last one: a step, and what it looks at of a hundred points.
  expect([tried, work.left < 0, work.left > -200]).toEqual([2, true, true])
  await expect(starts(slow)).rejects.toThrow(`/v1: its route cannot be sailed: ${TOGETHER}`)
  await expect(starts(fleetOf(500, i => sails(8, i)))).rejects.toThrow(TOGETHER)
})

test('vessels with the same route and figures are tried once: a fleet of a thousand slow ones starts', async () => {
  const running = await starts(fleetOf(1_000, () => sails(0.3)))
  const gave = await running.compute(1, read(fleetOf(1_000, () => sails(0.3))))
  expect(isRefusal(gave)).toBe(false)
})

test('a vessel taken in counts with those that are there: what goes on also starts again, and what is refused leaves room for a shorter one', async () => {
  const fleet: { [name: string]: One } = fleetOf(20, i => sails(8, i)), running = await starts(fleet)
  let last = 20, why = ''
  for (; last < 200 && why === ''; last += 1) {
    const gave = await running.compute(0, read({ ...fleet, [`/v${last}`]: sails(8, last) }))
    if (isRefusal(gave)) why = gave.why
    else fleet[`/v${last}`] = sails(8, last)
  }
  expect(why).toContain(TOGETHER)
  expect(Object.keys(fleet).length).toBeGreaterThan(30)
  await starts(fleet)
  // One goes, and another comes in its place.
  const { '/v0': gone, ...others } = fleet
  expect(gone).toBeDefined()
  expect(isRefusal(await running.compute(0, read({ ...others, '/other': sails(8, 1_000) })))).toBe(false)
})

test('many bridges left at once are given back in turns: each vessel keeps its course until then, and all come to sail', async () => {
  const steered = { does: 'hand', at: { lon: 10.5689, lat: 59.4029 }, heading: 88, speed: 8 }, of = (taken: boolean): Named<One> => fleetOf(60, () => ({ ...sails(2), variables: steered, taken }))
  const running = await starts(of(true)), fleet = of(false) as { [name: string]: One }, sailing: number[] = []
  for (let time = 0; time < 10; time += 1) {
    const gave = await running.compute(time + 1, read(fleet, time)); if (isRefusal(gave)) throw new Error(gave.why)
    for (const [name, one] of Object.entries(fleet)) fleet[name] = { ...one, variables: JSON.parse(JSON.stringify({ ...one.variables, ...gave.variables![name] })) as Named<Data> }
    sailing.push(Object.values(fleet).filter(({ variables }) => variables.does === 'sails').length)
    expect(Object.values(fleet).every(({ variables }) => variables.does === 'sails' || variables.does === 'hand')).toBe(true)
  }
  expect(sailing[0]).toBeGreaterThan(0)
  expect(sailing[0]).toBeLessThan(60)
  expect(sailing.at(-1)).toBe(60)
})

test('many that begin on the water at once are refused in words, and one of them begins', async () => {
  const placed = (): One => ({ ...sails(2), variables: { does: 'sails', at: { lon: 10.5689, lat: 59.4029 } } })
  await expect(starts(fleetOf(200, placed))).rejects.toThrow('too many vessels begin on the water at once')
  await starts(fleetOf(1, placed))
})
