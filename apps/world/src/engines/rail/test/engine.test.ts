// The railway engine called with no session: what it gives, what it refuses, and that it goes on from what it carried.
import { expect, test } from 'bun:test'
import type { Data, Named } from '@leitbild/scenario'
import { alone, scenario, signal } from './definitions.ts'

const { 'train-8101': { parameters: south } = {}, 'train-8104': { parameters: north } = {} } = scenario.contains as Named<{ parameters?: Named<Data> }>
const both = { 'train-8101': south!, 'train-8104': { ...north!, ready: [20, 20] } }
const DESK = '/line/dispatcher', CAB = '/train-8101/cab', TRAIN = '/train-8101'
const refused = (why: string, instead?: string) => ({ done: false, why: expect.stringContaining(why), ...(instead ? { instead: expect.stringContaining(instead) } : {}) })

test('it takes in what stands on the line once, and tells where each train is', async () => {
  const line = alone(both)
  await line.compute(0)
  expect(line.built.filter(name => name.split('/').length === 3)).toEqual(['/line/signals', '/line/sections', '/line/points', '/line/crossings', '/line/trains'])
  expect(line.own[signal('skjeberg-s1')]).toMatchObject({ shows: 'stop', route: null })
  expect(line.own[TRAIN]).toMatchObject({ does: 'stands', station: 'Skjeberg', 'by hand': true, at: { lon: expect.any(Number), lat: expect.any(Number), turn: expect.any(Number) } })
  expect(line.own['/line/trains/train-8101']).toMatchObject({ section: '/line/sections/skjeberg-1', driven: 'waits for a driver' })
  const built = line.built.length
  await line.pass(5)
  expect(line.built).toHaveLength(built)
})

test('it tells once how its tracks lie on the earth, with the names of its stations, for a map', async () => {
  const line = alone(both)
  await line.compute(0)
  const { lines } = line.own['/line']!.tracks as { lines: { points: { at: { lon: number; lat: number }; name?: string }[] }[] }
  const tracks = lines.filter(({ points }) => points.length > 1), named = lines.flatMap(({ points }) => points.flatMap(({ name }) => name ?? []))
  expect(named).toEqual(['Sarpsborg', 'Skjeberg', 'Ingedal', 'Berg', 'Halden'])
  expect(tracks.length).toBe((line.own['/line']!.layout as { tracks: unknown[] }).tracks.length)
  for (const { points } of tracks) for (const { at } of points) { expect(at.lon).toBeWithin(11, 11.5); expect(at.lat).toBeWithin(59.1, 59.3) }
  // Few enough for a trip across the country: a point where the line bends, not every few metres.
  expect(tracks.flatMap(({ points }) => points).length).toBeLessThan(900)
  const told = line.own['/line']!.tracks
  await line.pass(3)
  expect(line.own['/line']!.tracks).toBe(told)
})

test('a route is set, the signal clears, and the train is driven by hand from its cab', async () => {
  const line = alone(both)
  await line.compute(0); line.take(DESK); line.take(CAB)
  expect(await line.request(signal('skjeberg-s1'), 'set route', { to: signal('ingedal-a') }, DESK)).toMatchObject({ done: true, told: 'Route set: Skjeberg S1 to Ingedal A.' })
  expect(line.own[signal('skjeberg-s1')]).toMatchObject({ route: 'setting', 'route to': signal('ingedal-a') })
  await line.pass(10)
  expect(line.own[signal('skjeberg-s1')]).toMatchObject({ shows: 'proceed', route: 'set' })
  expect(line.own['/line/sections/skjeberg-ingedal']).toMatchObject({ use: 'set', 'held by': 'the dispatcher' })
  expect(await line.request(TRAIN, 'set handle', { notch: 5 }, CAB)).toMatchObject({ done: true })
  expect(line.own[TRAIN]).toMatchObject({ handle: 5, does: 'stands' })
  await line.pass(20)
  expect(line.own[TRAIN]).toMatchObject({ does: 'runs', 'by hand': true })
  expect(line.own[TRAIN]!.speed as number).toBeGreaterThan(30)
  // Nobody touches the controls: it asks, and then it brakes by force until it stands.
  await line.pass(60)
  expect(line.own[TRAIN]).toMatchObject({ vigilance: 'brakes' })
  const alarms = structuredClone(line.own['/line']!.alarms)
  expect(alarms).toMatchObject({ list: [{ text: expect.stringContaining('8101'), severity: 'warning' }] })
  await line.pass(40)
  expect(line.own['/line']!.alarms).toEqual(alarms!)
  expect(await line.request(TRAIN, 'release brake', {}, CAB)).toMatchObject({ done: false })
  await line.request(TRAIN, 'set handle', { notch: 0 }, CAB)
  expect(await line.request(TRAIN, 'release brake', {}, CAB)).toMatchObject({ done: true })
  // The cab is left: the train goes on by itself.
  line.take(CAB, false); await line.pass(30)
  expect(line.own[TRAIN]).toMatchObject({ does: 'runs', 'by hand': false })
})

test('while nobody has the desk, trains meet by themselves and arrive', async () => {
  const line = alone({ ...both, 'train-8101': { ...south!, driver: 'automatic' } })
  await line.pass(1_500, 20)
  expect(line.own[TRAIN]).toMatchObject({ does: 'stands', station: 'Halden' })
  expect(line.own['/train-8104']!.station).toBe('Skjeberg')
  expect(line.own['/line']).toMatchObject({ incidents: 0, 'last incident': null, alarms: { list: [] } })
})

test('what is refused is refused in words, with what to do instead, and changes nothing', async () => {
  const line = alone(both)
  await line.compute(0); line.take(DESK)
  const no = async (is: Parameters<typeof line.request>, why: string, instead?: string): Promise<void> => { expect(await line.request(...is)).toMatchObject(refused(why, instead)) }
  await no(['/line/trains/train-8101', 'hold', {}, DESK], 'waits until its cab is taken', CAB)
  line.take(CAB)
  await no([TRAIN, 'change ends', {}, CAB], '')
  await no(['/line/trains/train-8101', 'depart', {}, DESK], 'driven by hand', 'say')
  await line.compute(1)
  const before = await line.keep()
  await no([TRAIN, 'set handle', { notch: 5 }, '/desk'], 'driven from its cab only', CAB)
  await no([signal('skjeberg-s1'), 'set route', { to: signal('ingedal-a') }, '/desk'], 'while somebody has it', DESK)
  await no([signal('skjeberg-s1'), 'set route', { to: signal('halden-a') }, DESK], 'No route leads straight', 'ingedal-a')
  await no([signal('skjeberg-s1'), 'set route', { to: TRAIN }, DESK], 'No route leads straight')
  await no([signal('skjeberg-s1'), 'take back', {}, DESK], 'No route is set')
  await no(['/line/sections/skjeberg-ingedal', 'reopen', {}, DESK], '')
  await no(['/line/trains/train-8101', 'say', { text: ' ' }, DESK], '1 to 200 signs')
  await no(['/line/trains/train-8101', 'say', { text: 'x'.repeat(201) }, DESK], '1 to 200 signs')
  expect(await line.keep()).toEqual(before)
})

test('a request that is only tried is answered as if it were done, and nothing is done', async () => {
  const line = alone(both)
  await line.compute(0)
  expect(await line.request(signal('skjeberg-s1'), 'set route', { to: signal('ingedal-a') }, DESK, true)).toMatchObject({ done: true, variables: { [signal('skjeberg-s1')]: { route: 'setting' } } })
  await line.compute(1)
  expect(line.own[signal('skjeberg-s1')]).toMatchObject({ route: null, shows: 'stop' })
})

test('messages go both ways, and a section that is closed bears no route', async () => {
  const line = alone(both)
  await line.compute(0); line.take(DESK); line.take(CAB)
  await line.request('/line/trains/train-8101', 'say', { text: 'You meet 8104 at Ingedal' }, DESK)
  await line.request(TRAIN, 'say', { text: 'Understood' }, CAB)
  const said = { list: [{ time: 0, from: 'the dispatcher', to: '8101', text: 'You meet 8104 at Ingedal' }, { time: 0, from: '8101', to: 'the dispatcher', text: 'Understood' }] }
  expect(line.own[TRAIN]!.messages).toEqual(said); expect(line.own['/line/trains/train-8101']!.messages).toEqual(said)
  await line.request('/line/sections/skjeberg-ingedal', 'close', { why: 'people on the track' }, DESK)
  expect(line.own['/line/sections/skjeberg-ingedal']).toMatchObject({ use: 'closed', why: 'people on the track', 'held by': 'the dispatcher' })
  expect(await line.request(signal('skjeberg-s1'), 'set route', { to: signal('ingedal-a') }, DESK)).toMatchObject({ done: false, instead: expect.any(String) })
  await line.request('/line/sections/skjeberg-ingedal', 'reopen', {}, DESK)
  expect(line.own['/line/sections/skjeberg-ingedal']).toMatchObject({ use: 'free', why: null })
})

test('kept at any moment and started again, it goes on as it was', async () => {
  const goes = async (line: ReturnType<typeof alone>, until: number): Promise<void> => {
    while (line.time < until) {
      const { time } = line
      if (time === 5) line.take(CAB)
      if (time === 10) await line.request(signal('skjeberg-s1'), 'set route', { to: signal('ingedal-a') })
      if (time === 25) await line.request(TRAIN, 'set handle', { notch: 5 }, CAB)
      if (time > 25 && time % 20 === 0) await line.request(TRAIN, 'press awake', {}, CAB)
      if (time === 90) await line.request(TRAIN, 'set handle', { notch: -2 }, CAB)
      if (time === 150) line.take(CAB, false)
      await line.compute(time + 1)
    }
  }
  const whole = alone(both)
  for (const at of [0, 1, 12, 27, 45, 91, 149, 151, 300]) {
    await goes(whole, at); if (at === 0) await whole.compute(0)
    const kept = await whole.keep(), again = alone(both, { variables: kept, from: at, built: whole.built })
    if (at > 5 && at <= 150) again.take(CAB)
    await goes(whole, at + 1); await goes(again, at + 1)
    expect({ at, is: again.own }).toEqual({ at, is: { ...whole.own, '/line': whole.own['/line']! } })
  }
  // And far on, not only for a second.
  const kept = await whole.keep(), again = alone(both, { variables: kept, from: whole.time, built: whole.built })
  await goes(whole, 700); await goes(again, 700)
  expect(again.own).toEqual(whole.own)
})

test('started again on what it last carried, while the session went on, it catches up and is where it would have been', async () => {
  const whole = alone(both)
  await whole.pass(40, 1)
  const kept = await whole.keep()
  await whole.pass(300, 1)
  const again = alone(both, { variables: kept, from: whole.time, built: whole.built })
  await again.compute(whole.time + 1); await whole.compute(whole.time + 1)
  expect(again.own).toEqual(whole.own)
})

test('what the line and its trains say is checked when it starts, and what was kept belongs to them', async () => {
  const starts = (trains: Named<Named<Data>>, given?: Parameters<typeof alone>[1]) => alone(trains, given).compute(given?.from ?? 0)
  await expect(starts(both, { line: { line: 'nowhere' } })).rejects.toThrow('there is sarpsborg-halden')
  await expect(starts({ one: { ...south!, timetable: { list: [{ station: 'moss', at: 9 }] } } })).rejects.toThrow('/one: the line has no station moss')
  await expect(starts({ one: { ...south!, ready: [9, 3] } })).rejects.toThrow('earliest time first')
  await expect(starts({ one: { ...south!, from: 'skjeberg-9' } })).rejects.toThrow('skjeberg-9')
  await expect(starts({ one: south!, two: south! })).rejects.toThrow('/two and /one begin where there is room for one train')
  await expect(starts({ one: { ...south!, direction: 'west' } })).rejects.toThrow('/one: direction')
  const line = alone(both)
  await line.compute(30)
  const variables = await line.keep()
  await expect(starts({ ...both, 'train-8101': { ...south!, mass: 300 } }, { variables, from: 30 })).rejects.toThrow('other trains')
  for (const from of [10, 3_000]) await expect(starts(both, { variables, from })).rejects.toThrow('another time')
})

test('begun later than at 0, a train counts its times from the beginning of the session', async () => {
  const line = alone({ 'train-8104': { ...north!, ready: [500, 500] } }, { from: 480 })
  await line.compute(480); await line.pass(15)
  expect(line.own['/train-8104']).toMatchObject({ does: 'stands', 'next station': { station: 'Berg', due: 270 } })
  await line.pass(60)
  expect(line.own['/train-8104']!.does).toBe('runs')
})
