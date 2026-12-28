// The alarms of the grid as a session has them, its news, and the lowest frequency since power was lost.
import { afterAll, expect, test } from 'bun:test'
import { type Data, isPart, type Named } from '@leitbild/scenario'
import { alarmName } from '../alarms.ts'
import { definitionOf } from '../law.ts'
import { onDisk, sooner, start } from './start.ts'

const disk = await onDisk(), { definitions } = disk
afterAll(disk.close)
type Running = Awaited<ReturnType<typeof start>>
type Alarm = { readonly of: string; readonly variables: Named<Data>; readonly parameters: Named<Data> }
const running = async (scenario: string): Promise<Running> => { const one = await start(sooner(definitions, scenario), scenario); await one.act('/', 'set', { session: { speed: 1 } }); return one }
const alarmsIn = async ({ look }: Running, grid: string): Promise<Named<Alarm>> => ((await look(`${grid}/alarms`)).seen?.contains ?? {}) as unknown as Named<Alarm>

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
  const one = await running('engineering-grid'), { act, at, look, from } = one, g = '/engineering', list = `${g}/alarms`, before = await alarmsIn(one, g)
  const [first, second] = Object.keys(before).filter(name => /-(high|overload|above-emergency)$/.test(name)) as [string, string], count = Object.keys(before).length
  expect(before[first]).toMatchObject({ of: expect.stringMatching(/^grid\/alarm#/), variables: { standing: true, acknowledged: false, times: 1, why: expect.stringMatching(/[^.]\.$/) }, parameters: { label: expect.stringContaining(': '), about: expect.stringMatching(/^\.\.\/lines\//) } })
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
