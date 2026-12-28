// The stages of load shedding: each is a row that says what it holds off, and is restored and made ready again by the names in its row.
import { afterAll, expect, test } from 'bun:test'
import { type Data, definitionsInMemory, type EngineCode, type Named } from '@leitbild/scenario'
import { CODE, onDisk, start } from './start.ts'

const disk = await onDisk(), { definitions } = disk
afterAll(disk.close)

test('when a station of four units is lost at once load is shed by stages, and a stage is restored and rearmed', async () => {
  const bays = ['unit-1', 'unit-2', 'unit-3', 'unit-4'], all = [
    { form: 'definition/1', name: 'try/station', means: 'A station that gives a power.', engine: { code: 'station', moves: ['grid/bay'] }, contains: Object.fromEntries(bays.map(bay => [bay, { of: 'grid/bay', connected: [`../grid/${bay}`] }])) },
    { form: 'definition/1', name: 'try/joined', means: 'A station and the grid.', session: { speed: 0 }, contains: { desk: { of: 'people/desk' }, station: { of: 'try/station' }, grid: { of: 'grid/halden', parameters: { start: 'norway.summer-night-low', automation: 'frequency.nordic-2025' } } } }]
  const there = await Promise.all(definitions.names('').filter(name => /^(grid|tools|people)\//.test(name)).map(async name => { const { name: numbered, ...one } = (await definitions.read(name))!; return JSON.parse(JSON.stringify({ ...one, name: numbered }).replaceAll(/#\d+"/g, '"')) }))
  const station: EngineCode = () => ({ compute: (_to, read) => ({ variables: Object.fromEntries(read.moves.map(name => [name, { joined: true, power: 1_100 }])) }) })
  const { act, at, pass, look } = await start(definitionsInMemory([...all, ...there]) as never, 'try/joined', { ...CODE, station })
  await act('/', 'set', { session: { speed: 1 } }); await pass(10)
  for (const line of ['hasle-1', 'hasle-2', 'hasle-3', 'tegneby-1', 'tegneby-2', 'tegneby-3']) expect(await act(`/grid/lines/curated-halden-pwr-${line}`, 'open')).toMatchObject({ done: true })
  await pass(60)
  const rows = async (): Promise<readonly Named<Data>[]> => ((await at('/grid/islands')).stages as unknown as { list: Named<Data>[] }).list, [first] = await rows()
  expect(first).toMatchObject({ stage: 'stage-1', below: 48.8, is: 'operated' }); expect(first!.sheds as number).toBeGreaterThan(0); expect(first!.off as number).toBeGreaterThan(0)
  const { island, stage } = first as { island: string; stage: string }
  expect(await act('/grid/islands', 'restore stage', { island, stage })).toMatchObject({ done: true }); expect((await rows())[0]).toMatchObject({ is: 'disarmed', off: 0 })
  expect(await act('/grid/islands', 'rearm stage', { island, stage })).toMatchObject({ done: true }); expect((await rows())[0]).toMatchObject({ is: 'armed' })
  expect((await look('/')).faults).toBeUndefined()
}, 60_000)
