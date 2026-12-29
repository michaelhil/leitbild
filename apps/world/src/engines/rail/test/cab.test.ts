// What a picture from a train is made of: what can be seen from it, as a variable, and how the track lies ahead, told a stretch at
// a time to whoever is in the train. A seat rides and drives nothing.
import { expect, test } from 'bun:test'
import type { Data, Named } from '@leitbild/scenario'
import type { SightView, TrackView } from '../../../plugins/railway/run/sight.ts'
import { files } from './country.ts'
import { alone, definitions, start, tripScenario, written } from './definitions.ts'

const TRAIN = '/train-1', CAB = '/train-1/cab', SEAT = '/train-1/seat', TRACK = '/train-1/track'
const trip = (train: Named<Data> = {}) => alone({ 'train-1': { label: '1', direction: 'down', from: 'vest-3a', ...train } }, { line: { line: null, from: 'Vest', to: 'Øst' }, files })
type Stretch = TrackView & { readonly next: string | null }
const sight = (line: ReturnType<typeof alone>, train = TRAIN): SightView => line.own[train]!.sight as unknown as SightView

test('a train tells what can be seen from it: itself on its tracks, the lamps in reach, and nothing before it is on the line', async () => {
  const line = trip({ timetable: { list: [{ station: 'as', stands: 60 }] } })
  await line.compute(0)
  const first = sight(line), own = first.bodies.find(({ id }) => id === 'train-1')!
  expect(own).toMatchObject({ speed: 0, long: 105.5, model: 'electric-regional-train' })
  expect(own.way.map(([track]) => track)).toContain('vest-3a')
  expect(Object.keys(first.lit)).toContain('vest-s3a')
  await line.pass(120, 1)
  const later = sight(line), runs = later.bodies.find(({ id }) => id === 'train-1')!
  expect(later.when).toBe(120_000)
  expect(runs.speed).toBeGreaterThan(10)
  expect(runs.run).toBeGreaterThan(own.run)
  // Small enough to be told ten times a second.
  expect(JSON.stringify(later).length).toBeLessThan(2_000)
  const late = alone({ 'train-8101': { direction: 'down', from: 'skjeberg-1', comes: 600 } })
  await late.compute(0)
  expect(late.own['/train-8101']!.sight).toBeNull()
})

test('the track ahead is told by a component of its own in the train: the tracks from a little behind the train, with what stands on them', async () => {
  const line = trip()
  await line.compute(0)
  for (const from of [CAB, SEAT]) {
    const gave = await line.request(TRACK, 'tell', {}, from)
    expect(gave).toMatchObject({ done: true, told: 'The track ahead of 1.' })
    expect(gave).not.toHaveProperty('variables')
    const told = (gave as { tells: Data }).tells as unknown as Stretch
    // The whole made-up country is shorter than one stretch.
    expect(Object.keys(told.tracks)).toEqual(['vest-3a', 'vest-as', 'as-2', 'as-ost', 'ost-1'])
    expect(told.next).toBeNull()
    expect(told.tracks['vest-as']!.at.length % 3).toBe(0)
    expect(told.masts.map(({ id }) => id)).toContain('vest-s3a')
    expect(told.spans.map(([, , , kind]) => kind).sort()).toEqual(['bridge', 'tunnel'])
    expect(told.gates.length).toBeGreaterThan(0)
    expect(told.floors.length).toBeGreaterThan(0)
    // Every track and mast that sight names is one the stretch told, and so is the track the train says it is on.
    expect(line.own[TRAIN]!.on).toBe('vest-3a')
    // Which body is its own it says by that body's id: no train in sight is told by the name of its component.
    const seen = sight(line), own = seen.bodies.find(({ id }) => id === (seen as unknown as { own: string }).own)!
    expect(JSON.stringify(seen)).not.toContain('/train-')
    expect(line.own[TRAIN]!.along as number).toBeCloseTo(own.way[0]![1] + own.front, 0)
    const [lon, lat] = told.tracks['vest-3a']!.at.slice(-3), at = line.own[TRAIN]!.at as { lon: number; lat: number }
    // It stands before the signal at the end of its track: its place is within its own length of where that track ends.
    expect(Math.hypot((at.lon - lon!) * 55_600, (at.lat - lat!) * 111_200)).toBeLessThan(110)
    for (const { way } of seen.bodies) for (const [track] of way) expect(Object.keys(told.tracks)).toContain(track)
    for (const mast of Object.keys(seen.lit)) expect(told.masts.map(({ id }) => id)).toContain(mast)
  }
})

test('a stretch begins with the track that is asked for, and the next one with the track the last one named', async () => {
  const line = alone({ 'train-8101': { direction: 'down', from: 'skjeberg-1' }, 'train-8104': { direction: 'up', from: 'halden-2' } })
  await line.compute(0)
  const ask = async (train: string, from?: string) => (await line.request(`${train}/track`, 'tell', from === undefined ? {} : { from }, `${train}/cab`) as { tells: Data }).tells as unknown as Stretch
  const all = Object.keys((line.own['/line']!.layout as { tracks: { id: string }[] }).tracks.map(({ id }) => id)).length
  for (const train of ['/train-8101', '/train-8104']) {
    const first = await ask(train), names = Object.keys(first.tracks)
    expect(names.length).toBeGreaterThan(1)
    // The track the train stands on is in it.
    expect(names).toContain(sight(line, train).bodies.find(({ id }) => id === (train === '/train-8101' ? 'train-1' : 'train-2'))!.way[0]![0])
    const told = new Set(names)
    for (let next = first.next, turns = 0; next !== null; turns++) {
      expect(turns).toBeLessThan(all)
      const more = await ask(train, next)
      expect(Object.keys(more.tracks)[0]).toBe(next)
      for (const name of Object.keys(more.tracks)) { expect(told.has(name)).toBe(false); told.add(name) }
      for (const { track } of more.masts) expect(Object.keys(more.tracks)).toContain(track)
      next = more.next
    }
  }
  expect(await line.request('/train-8101/track', 'tell', { from: 'nowhere' }, '/train-8101/cab')).toMatchObject({ done: false, why: 'The line has no track nowhere.' })
})

test('a seat rides: it is told the track, drives nothing, and a train whose seat is taken still drives itself', async () => {
  const line = trip({ timetable: { list: [{ station: 'as', stands: 60 }] } })
  await line.compute(0)
  line.take(SEAT)
  expect(await line.request(TRAIN, 'set handle', { notch: 3 }, SEAT)).toMatchObject({ done: false, why: '1 is driven from its cab only.', instead: expect.stringContaining(CAB) })
  await line.pass(120, 1)
  expect(line.own[TRAIN]).toMatchObject({ does: 'runs', 'by hand': false })
  expect(line.own['/line/trains/train-1']).toMatchObject({ driven: 'by itself' })
})

test('in a session a rider takes a seat, sees what the driver sees and is told the track, and may request nothing of the train', async () => {
  const scenario = tripScenario({ timetable: { list: [{ station: 'as', stands: 60 }] } }, 'ride'), { session, pass, look, does } = await start(definitions([scenario]), scenario.name)
  expect(await session.request('person two', { component: SEAT, action: 'take' })).toMatchObject({ done: true })
  expect(await session.request('person three', { component: SEAT, action: 'take' })).toMatchObject({ done: true })
  await pass(60, ['person two', SEAT])
  const seen = await look(TRAIN, SEAT, 'person two')
  expect((seen.seen!.variables.sight as unknown as SightView).bodies[0]).toMatchObject({ id: 'train-1' })
  const gave = await does('person two', SEAT)(TRACK, 'tell') as { done: boolean; tells?: Data }
  expect(gave.done).toBe(true)
  expect(Object.keys((gave.tells as unknown as Stretch).tracks)).toContain('vest-as')
  // What a seat may request is its role's to say, and the session holds it to that.
  expect(await does('person two', SEAT)(TRAIN, 'set handle', { notch: 2 })).toMatchObject({ done: false, because: 'role' })
  expect(await does('person two', SEAT)(TRAIN, 'say', { text: 'hello' })).toMatchObject({ done: false, because: 'role' })
  expect((await session.look('person one', { from: '/desk', component: TRAIN }) as { seen: { variables: Named<Data> } }).seen.variables).toMatchObject({ 'by hand': false })
}, 30_000)

test('a train says what its devices say to the driver, in one sentence and with no key in it, as its driver goes', async () => {
  const line = trip({ driver: 'hand', timetable: { list: [{ station: 'as', stands: 60 }] } })
  await line.compute(0)
  const says = (): unknown => line.own[TRAIN]!['devices say']
  const until = async (sentence: string): Promise<void> => { for (let left = 240; left > 0 && says() !== sentence; left--) await line.pass(1, 1); expect(says()).toBe(sentence) }
  expect(says()).toBe('The signal is at stop: wait here.')
  line.take(CAB)
  await until('The signal is clear.')
  expect(await line.request(TRAIN, 'set handle', { notch: 4 }, CAB)).toMatchObject({ done: true })
  await line.pass(10, 1)
  // While they say nothing it is not set.
  expect(line.own[TRAIN]).toMatchObject({ 'devices say': null, handle: 4 })
  // Nobody touches anything: the vigilance device warns, then brakes, and the sentence says what ends it.
  await until('Press awake, or the train brakes.')
  await until('Nobody touched the controls: the train brakes.')
  await until('Nobody touched the controls. Take the handle out of power.')
  expect(await line.request(TRAIN, 'set handle', { notch: 0 }, CAB)).toMatchObject({ done: true })
  await until('Nobody touched the controls. Let the brake go.')
  expect(await line.request(TRAIN, 'release brake', {}, CAB)).toMatchObject({ done: true })
  await line.pass(1, 1)
  expect(String(says())).not.toContain('Nobody')
  // A train that is not on the line yet says nothing.
  const late = alone({ 'train-8101': { direction: 'down', from: 'skjeberg-1', comes: 600 } })
  await late.compute(0)
  expect(late.own['/train-8101']).toMatchObject({ 'devices say': null })
})

test('the picture of a train binds a hand that stays where it is put to the action of its handle, and follows only what the train tells', () => {
  type Spec = { readonly limits: readonly number[]; readonly 'one of': readonly number[]; readonly means: string }
  const train = written.find(({ name }) => name === 'rail/train') as unknown as { actions: Named<{ with?: Named<Spec> }>; visuals: Named<{ action: string; hands: Named<string>; shows: Named<string> }>; variables: Named<unknown>; parameters: Named<unknown> }
  const { action, hands, shows } = train.visuals['3d']!, sent = train.actions[action]!.with![hands.handle!]!
  // The action itself says every step of the handle and what the ends are: the visual says none of it again.
  expect(hands).toEqual({ handle: 'notch' })
  expect(sent['one of']).toEqual([-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5])
  expect(sent.limits).toEqual([-6, 5])
  expect(sent.means).toContain('emergency brake')
  for (const follows of Object.values(shows)) expect([...Object.keys(train.variables), ...Object.keys(train.parameters)]).toContain(follows)
  expect(shows).toMatchObject({ handle: 'handle', said: 'devices say' })
  // The actions that take nothing are offered by a view without a word: these four, and not the one that takes a text.
  expect(Object.entries(train.actions).filter(([, { with: takes }]) => takes === undefined).map(([name]) => name)).toEqual(['press awake', 'release brake', 'change ends', 'sound horn'])
})

test('the horn is sounded from the cab only, each time is counted, and the devices do not take it for a hand on the handle', async () => {
  const line = trip()
  await line.compute(0); line.take(CAB)
  expect(line.own[TRAIN]!.horn ?? 0).toBe(0)
  expect(await line.request(TRAIN, 'sound horn', {}, CAB)).toMatchObject({ done: true, told: 'Horn of 1.' })
  expect(line.own[TRAIN]!.horn).toBe(1)
  await line.pass(2)
  expect(await line.request(TRAIN, 'sound horn', {}, CAB)).toMatchObject({ done: true })
  expect(line.own[TRAIN]!.horn).toBe(2)
  expect(await line.request(TRAIN, 'sound horn', {}, SEAT)).toMatchObject({ done: false, why: expect.stringContaining('from its cab only') })
  expect(line.own[TRAIN]!.horn).toBe(2)
  const late = alone({ 'train-8101': { label: '8101', direction: 'down', from: 'skjeberg-1', comes: 600 } })
  await late.compute(0)
  expect(await late.request('/train-8101', 'sound horn', {}, '/train-8101/cab')).toMatchObject({ done: false, why: '8101 is not on the line yet.' })
})
