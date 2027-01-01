// The alarms of the grid as a session has them, its news, and the lowest frequency since power was lost.
import { afterAll, expect, test } from 'bun:test'
import { type Data, isPart, type Named } from '@leitbild/scenario'
import { alarmName } from '../alarms.ts'
import { definitionOf } from '../law.ts'
import { atThePeak, onDisk, sooner, start } from './start.ts'

const disk = await onDisk(), { definitions } = disk
afterAll(disk.close)
type Running = Awaited<ReturnType<typeof start>>
type Alarm = { readonly of: string; readonly variables: Named<Data> }
const running = async (scenario: string): Promise<Running> => { const one = await start(sooner(definitions, scenario), scenario); await one.act('/', 'set', { session: { speed: 1 } }); return one }
/** What a look at one alarm tells of what it is: a look at the list tells only how each is now. */
const saysOf = async ({ look }: Running, alarm: string): Promise<unknown> => ((await look(alarm)).seen as { readonly parameters?: unknown }).parameters
const alarmsIn = async ({ look }: Running, grid: string): Promise<Named<Alarm>> => ((await look(`${grid}/alarms`)).seen?.contains ?? {}) as unknown as Named<Alarm>

test.each([['nordland-corridor-security', '/exercise/norway'], ['nordic-frequency-event', '/exercise/norway'], ['engineering-grid', '/engineering']])('%s begins with no alarm, and has none until something happens in it', async (scenario, grid) => {
  const one = await start(definitions, scenario)
  await one.act('/', 'set', { session: { speed: 1 } }); await one.pass(115)
  const { alarms, 'highest-loading': highest } = await one.at(`${grid}/balance`)
  expect(alarms).toBe(0); expect(highest as number).toBeLessThan(90)
}, 60_000)

test('every alarm that a grid can raise has a name of one part, and no two have the same', () => {
  const { model, automation: { alarms, lfdd } } = definitionOf('halden.four-unit', 'norway.summer-night-low', 'frequency.nordic-2025')
  const products = ['fcr-n', 'fcr-d-up', 'fcr-d-down', 'afrr-up', 'afrr-down', 'mfrr-up', 'mfrr-down']
  const ofIslands = [...alarms.islandFrequency.flatMap(({ id }) => [`under-frequency-${id}`, `over-frequency-${id}`]), ...products.map(one => `reserve-deficit-${one}`), ...lfdd.stages.map(({ id }) => `lfdd-${id}-operated`),
    'formed', 'de-energised', 'unserved-load', 'ac-non-convergence']
  const names = [
    ...model.buses.flatMap(({ id }) => ofIslands.map(condition => alarmName({ assetId: `island:${id}`, condition }))),
    ...model.branches.flatMap(({ id }) => ['tripped', ...alarms.branchLoading.map(band => `loading-${band.id}`)].map(condition => alarmName({ assetId: id, condition }))),
    ...[...model.generators, ...model.hvdcLinks].map(({ id }) => alarmName({ assetId: id, condition: 'tripped' })), ...model.externalSystems.map(({ id }) => alarmName({ assetId: id, condition: 'exchange-voided' })),
  ]
  expect(names.filter(name => !isPart(name))).toEqual([]); expect(new Set(names).size).toBe(names.length)
})

test('each alarm is a component in the list, and is acknowledged, shelved and brought back from a role', async () => {
  const one = await start(atThePeak(definitions, 'engineering-grid'), 'engineering-grid'); await one.act('/', 'set', { session: { speed: 1 } })
  const { act, at, look, from } = one, g = '/engineering', list = `${g}/alarms`, before = await alarmsIn(one, g)
  const [first, second] = Object.keys(before).filter(name => /-(high|overload|above-emergency)$/.test(name)) as [string, string], count = Object.keys(before).length
  expect(before[first]).toMatchObject({ of: expect.stringMatching(/^grid\/alarm#/), variables: { standing: true, acknowledged: false, times: 1, why: expect.stringMatching(/[^.]\.$/) } })
  expect(await saysOf(one, `${list}/${first}`)).toMatchObject({ label: expect.stringContaining(': '), about: expect.stringMatching(/^\.\.\/lines\//) })
  expect(await at(list)).toMatchObject({ standing: count, 'not acknowledged': count, worst: expect.stringMatching(/^(alarm|warning)$/), first: expect.stringContaining(`${list}/`) })
  expect(await act(`${list}/${first}`, 'acknowledge', undefined, { tried: true })).toMatchObject({ done: true })
  expect(await at(`${list}/${first}`)).toMatchObject({ acknowledged: false })
  expect(await act(`${list}/${first}`, 'acknowledge')).toMatchObject({ done: true, now: { variables: { acknowledged: true, 'acknowledged from': from } } })
  expect(await act(`${list}/${first}`, 'acknowledge')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('acknowledged already') })
  expect(await at(list)).toMatchObject({ standing: count, 'not acknowledged': count - 1 })
  expect(await act(`${list}/${second}`, 'shelve', { seconds: 60 })).toMatchObject({ done: true, now: { variables: { acknowledged: true, 'shelved until': 60 } } })
  expect(await act(`${list}/${second}`, 'unshelve')).toMatchObject({ done: true })
  expect(await act(`${list}/${second}`, 'unshelve')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('not shelved') })
  expect(await act(list, 'acknowledge all')).toMatchObject({ done: true }); expect(await at(list)).toMatchObject({ standing: count, 'not acknowledged': 0 })
  expect(await act(list, 'acknowledge all')).toMatchObject({ done: false, because: 'engine', why: expect.stringContaining('none of them asks') })
  expect((await look('/')).faults).toBeUndefined()
}, 60_000)

test('a line that somebody opens is news, and is written down with the time it was opened at', async () => {
  const { act, at, look, pass } = await running('engineering-grid'), g = '/engineering'
  await pass(4)
  expect(await act(`${g}/lines/osm-ac345cb49df196e1`, 'open')).toMatchObject({ done: true })
  expect(await at(`${g}/balance`)).toMatchObject({ news: expect.stringContaining('was opened.'), 'news-at': 4 })
  await pass(4)
  expect((await look(g, 0)).written!.filter(line => (line.variables as Named<Data> | undefined)?.news !== undefined)).toMatchObject([{ time: 4, component: `${g}/balance` }])
}, 60_000)

test('a unit that trips is an alarm and news, the lowest frequency since then stays, and the alarm goes once it is reset and seen', async () => {
  const one = await running('nordic-frequency-event'), { act, at, look, pass } = one, g = '/exercise/norway', alarm = 'nve-hydro-222-tripped'
  expect((await at(`${g}/balance`))['lowest-since-loss'] ?? null).toBeNull()
  await pass(70)
  expect((await alarmsIn(one, g))[alarm]).toMatchObject({ variables: { standing: true, acknowledged: false, since: 10 } })
  expect(await saysOf(one, `${g}/alarms/${alarm}`)).toMatchObject({ priority: 'warning', then: expect.stringContaining('Reset the trip') })
  const told = await at(`${g}/balance`), lowest = told['lowest-since-loss'] as number
  expect(told).toMatchObject({ news: expect.stringContaining('tripped'), 'news-at': 10, 'lost-at': 10 })
  expect(lowest).toBeGreaterThan(49.5); expect(lowest).toBeLessThan(49.8); expect(told['lowest-at'] as number).toBeGreaterThan(10)
  await pass(150)
  const later = await at(`${g}/balance`)
  expect(later['lowest-since-loss'] as number).toBeLessThanOrEqual(lowest); expect(later.frequency as number).toBeGreaterThan(later['lowest-since-loss'] as number); expect(later['lost-at']).toBe(10)
  // Whoever looks at the grid later is told what they did not see.
  expect((await look(g, 0)).written!.filter(line => (line.variables as Named<Data> | undefined)?.news !== undefined)).toMatchObject([{ time: 10, component: `${g}/balance`, variables: { news: expect.stringContaining('tripped') } }])
  expect(await act(`${g}/generators/nve-hydro-222`, 'reset')).toMatchObject({ done: true }); expect(await act(`${g}/alarms/${alarm}`, 'acknowledge')).toMatchObject({ done: true })
  await pass(60)
  expect(Object.keys(await alarmsIn(one, g))).not.toContain(alarm); expect((await look('/')).faults).toBeUndefined()
}, 60_000)
