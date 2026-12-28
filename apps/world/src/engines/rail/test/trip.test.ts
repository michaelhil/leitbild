// A trip between two stations: the line is cut from the country's files, runs as any line does, and is refused in words where it
// cannot be cut. The country here is made up (country.ts).
import { expect, test } from 'bun:test'
import { checkEngine, type Data, type Named } from '@leitbild/scenario'
import { engine } from '../engine.ts'
import { files, otherHeights, RAILS, twoOfAName } from './country.ts'
import { alone, definitions, given, start, tripScenario } from './definitions.ts'

const TRIP = { line: null, from: 'Vest', to: 'Øst' }, TRAIN = '/train-1', KNOWN = '/line/trains/train-1'
const one = (train: Named<Data> = {}, more: Parameters<typeof alone>[1] = {}) => alone({ 'train-1': { direction: 'down', from: 'vest-3a', ...train } }, { line: TRIP, files, ...more })
type Layout = { readonly stations: readonly { readonly id: string; readonly label: string; readonly km: number }[]; readonly tracks: readonly { readonly id: string }[]; readonly attribution: string }
const stations = (list: Data | undefined): string[] => (list as { list: { station: string }[] }).list.map(({ station }) => station)

test('a trip is cut from the country\'s files: its stations, its tracks and its signals are those on the way', async () => {
  const line = one()
  await line.compute(0)
  const layout = line.own['/line']!.layout as unknown as Layout
  expect(layout.stations.map(({ id }) => id)).toEqual(['vest', 'as', 'ost'])
  expect(layout.tracks.map(({ id }) => id)).toEqual(['vest-3a', 'vest-as', 'as-2', 'as-ost', 'ost-1'])
  expect(layout.attribution).toContain('Heights: none.')
  expect(line.built).toContain('/line/signals/vest-s3a')
  expect(line.own[TRAIN]).toMatchObject({ does: 'stands', station: 'Vest', at: { lon: expect.any(Number), lat: expect.any(Number) } })
  expect(line.own[KNOWN]).toMatchObject({ section: '/line/sections/vest-3a', driven: 'by itself' })
})

test('at the end of a trip the train stands at the point that counts as the last station, and is expected nowhere', async () => {
  const line = one({ timetable: { list: [{ station: 'as', stands: 60 }, { station: 'ost', stands: 60 }] } })
  await line.compute(0)
  expect(stations(line.own[KNOWN]!.expected)).toEqual(['Ås', 'Øst'])
  await line.pass(1_200, 20)
  const last = (line.own['/line']!.layout as unknown as Layout).stations.at(-1)!
  expect(line.own[TRAIN]).toMatchObject({ does: 'stands', station: 'Øst', speed: 0, 'next station': { station: 'Øst', 'to go': 0, last: true } })
  expect(line.own[TRAIN]!.kilometre).toBe(Math.round(last.km * 10) / 10)
  expect(stations(line.own[KNOWN]!.expected)).toEqual([])
  expect(line.own['/line']).toMatchObject({ incidents: 0, alarms: { list: [] } })
})

test('a train whose timetable ends on the way is expected no farther than there, and nowhere once it stands there', async () => {
  for (const [timetable, first] of [[[{ station: 'as', stands: 60 }], ['Ås']], [[{ station: 'haug', stands: 60 }], ['Ås']], [[], ['Ås', 'Øst']]] as const) {
    const line = one({ timetable: { list: timetable } })
    await line.compute(0)
    expect({ timetable, expected: stations(line.own[KNOWN]!.expected) }).toEqual({ timetable, expected: [...first] })
    await line.pass(1_200, 20)
    expect({ timetable, does: line.own[TRAIN]!.does, expected: stations(line.own[KNOWN]!.expected) }).toEqual({ timetable, does: 'stands', expected: [] })
  }
  const line = one({ timetable: { list: [{ station: 'as', stands: 60 }] } })
  await line.pass(1_200, 20)
  expect(line.own[TRAIN]).toMatchObject({ station: 'Ås', 'next station': { station: 'Ås', last: true } })
})

test('what cannot be cut or run is refused in words when the line starts', async () => {
  const starts = (line: Named<Data>, train: Named<Data> = {}, more: Parameters<typeof alone>[1] = {}) => one(train, { line, ...more }).compute(0)
  await expect(starts({ line: null, from: 'Vest', to: 'Sør' })).rejects.toThrow('the railway has no station Sør')
  await expect(starts({ line: null, from: 'Ves', to: 'Øst' })).rejects.toThrow('the railway has no station Ves | Perhaps Vest.')
  // A name that several places have is refused with the ones it could be.
  await expect(starts({ line: null, from: 'Vest', to: 'Nord' }, {}, { files: twoOfAName })).rejects.toThrow(/several places on the railway are called Nord.* \| It could be Nord at 60\.\d+ north, 10\.\d+ east; or Nord at 60\.\d+ north, 10\.\d+ east\./)
  await expect(starts({ from: 'Vest', to: 'Øst' })).rejects.toThrow('either "line"')
  await expect(starts({ line: null, from: 'Vest' })).rejects.toThrow('either "line"')
  await expect(starts(TRIP, { direction: 'up', from: 'ost-1' })).rejects.toThrow('on a trip every train runs down, from Vest towards Øst')
  await expect(starts(TRIP, { from: 'vest-1' })).rejects.toThrow('vest-3a')
  await expect(starts(TRIP, {}, { files: otherHeights })).rejects.toThrow('the heights belong to another file')
  await expect(starts(TRIP, {}, { files: { [RAILS]: files[RAILS]! } })).rejects.toThrow('names no file rail-heights.json')
  // A line that is ready reads no file.
  await alone({}, {}).compute(0)
})

test('a trip that was kept goes on as it was, and on another trip it is refused', async () => {
  const whole = one({ timetable: { list: [{ station: 'as', stands: 60 }] } })
  // Standing at Vest, on the way, and standing at Ås where its run ends.
  for (const at of [0, 100, 500]) {
    await whole.pass(at - whole.time, 1); if (at === 0) await whole.compute(0)
    const kept = await whole.keep(), again = one({ timetable: { list: [{ station: 'as', stands: 60 }] } }, { variables: kept, from: at, built: whole.built })
    await whole.pass(60, 1); await again.compute(at); await again.pass(60, 1)
    expect({ at, is: again.own }).toEqual({ at, is: whole.own })
  }
  const kept = await whole.keep()
  await expect(one({ timetable: { list: [{ station: 'as', stands: 60 }] } }, { variables: kept, from: whole.time, line: { line: null, from: 'Vest', to: 'Ås' } }).compute(whole.time)).rejects.toThrow('another line')
})

test('in a session a trip starts with no fault, the desk sees its train come, and the standard check of an engine passes', async () => {
  const scenario = tripScenario({ timetable: { list: [{ station: 'as', stands: 60 }] } }), from = definitions([scenario])
  const { answer, look, pass, variables } = await start(from, scenario.name)
  expect(answer).toMatchObject({ done: true })
  await pass(600)
  expect(await look('/')).not.toHaveProperty('faults')
  expect(await variables(TRAIN)).toMatchObject({ does: 'stands', station: 'Ås' })
  expect(stations((await variables(KNOWN)).expected)).toEqual([])
  expect(await checkEngine({ definitions: from, code: { rail: engine }, files: given(), scenario: scenario.name, 'kept at': 120, further: 300, requests: [] })).toEqual([])
}, 30_000)

test('a session whose files are not there says so, and its line stands', async () => {
  const scenario = tripScenario({}, 'no-files'), { startSession } = await import('@leitbild/scenario')
  const { session } = await startSession({ definitions: definitions([scenario]), code: { rail: engine }, files: given({}), name: 'try-2', by: 'person one', scenario: scenario.name })
  await session!.request('person one', { component: '/desk', action: 'take' })
  const seen = await session!.look('person one', { from: '/desk', component: '/line' }) as { seen?: { engine?: { stands?: { why: string } } } }
  expect(seen.seen?.engine?.stands?.why).toContain('there is no file')
})
