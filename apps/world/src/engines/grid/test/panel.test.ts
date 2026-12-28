// The panel of a grid, from what a desk sees: how the grid is, and what a trip does to it.
import { afterAll, expect, test } from 'bun:test'
import { balanceOf, frequencyOf, happenedIn, islandRows, largestUnits, loadedMost, notServed, reservesOf, trippedIn } from '../seen.ts'
import { type Held, given, gridSeen, wordsOf } from './seen-by.ts'
import { onDisk, sooner, start } from './start.ts'

const disk = await onDisk(), { definitions } = disk
afterAll(disk.close)
const NORWAY = '/exercise/norway', STATION = `${NORWAY}/generators/nve-hydro-222`

test('the panel says the frequency to three decimals and in which band it is, the balance and the largest units; and what tripped, with why', async () => {
  const scenario = 'nordic-frequency-event', { look, act, pass } = await start(sooner(definitions, scenario), scenario)
  await act('/', 'set', { session: { speed: 1 } })
  const before = await given(definitions, await gridSeen(look, NORWAY), NORWAY)
  expect(frequencyOf(before)).toEqual({ says: '50.000', band: 'in', means: 'Within 49.95 to 50.05 Hz', change: 'steady' })
  expect(balanceOf(before.all, NORWAY).map(([says]) => says)).toEqual(['Demand', 'Served', 'Generation', 'To other countries', 'Reserve'])
  expect(largestUnits(before.all, NORWAY)[0]).toMatchObject({ name: STATION, says: expect.stringMatching(/^1,\d{3} MW$/) })
  // Lines above their ratings stand in it from the start.
  expect(loadedMost(before.all, NORWAY)).toHaveLength(8)
  expect(loadedMost(before.all, NORWAY)[0]!.wrong).toBe(true)
  expect([trippedIn(before.all, NORWAY), notServed(before.all, NORWAY)]).toEqual([[], { rows: [], count: 0 }])
  expect(reservesOf(before.all, NORWAY)).toMatchObject([{ label: 'FCR', holds: expect.not.stringMatching(/^0 /) }, { label: 'aFRR' }, { label: 'mFRR', abroad: '' }])
  await pass(70)
  const after = await given(definitions, await gridSeen(look, NORWAY), NORWAY), frequency = frequencyOf(after)
  expect(frequency).toMatchObject({ says: expect.stringMatching(/^49\.\d{3}$/), band: 'far', means: 'Outside 49.85 to 50.15 Hz' })
  expect(trippedIn(after.all, NORWAY)).toMatchObject([{ name: STATION, says: 'it was requested' }])
  expect(reservesOf(after.all, NORWAY)[0]!.gives).not.toMatch(/^0 /)
  const words = await wordsOf('panels/grid', after)
  for (const says of [frequency.says, 'Outside 49.85 to 50.15 Hz', 'Tripped 1', 'Units that give most', 'Islands 1', 'From abroad now']) expect(words).toContain(says)
  // A view with no map offers none.
  expect(words).not.toContain('On the map')
  expect(await wordsOf('panels/grid', { ...after, toMap: () => () => undefined })).toContain('On the map')
}, 60_000)

const held = (name: string, variables: object, contains: readonly string[] = []) => [name, { name, contains, variables }] as unknown as [string, Held]
const seen = (all: ReadonlyMap<string, Held>, visual = {}) => ({ all, definitions: new Map(), held: held('/g', {})[1], visual, date: '2026-01-12T07:00:00.000Z', time: 400 })

test('a part with no power and what is not served stand out, and a grid that is dark says so', () => {
  const all = new Map([
    held('/g/balance', { frequency: null }), held('/g/buses/b', { called: 'Mosjøen 132 kV' }),
    held('/g/islands', { each: { a: { powered: true, buses: 1, frequency: 49.904, change: -0.1234, demand: 90.04, served: 80 }, b: { powered: false, buses: 3, frequency: null, demand: 12, served: 0 }, c: { powered: false, buses: 2, demand: 0, served: 0 } } }),
    held('/g/loads', {}, ['/g/loads/x', '/g/loads/y']), held('/g/loads/x', { called: 'A works', demand: 200, served: 20 }), held('/g/loads/y', { called: 'Homes', demand: 5, served: 5 }),
  ])
  expect(frequencyOf(seen(all))).toMatchObject({ says: 'No power', band: 'none' })
  expect(islandRows(all, '/g')).toEqual({ count: 3, rows: [
    { name: '/g/buses/a', label: 'a, 1 bus', says: '49.90 Hz, 90 MW, 10 MW not served', wrong: true },
    { name: '/g/buses/b', label: 'Mosjøen 132 kV, 3 buses', says: 'no power, 12 MW asked for', wrong: true },
    { name: '/g/buses/c', label: 'c, 2 buses', says: 'no power', wrong: false } ] })
  expect(notServed(all, '/g')).toEqual({ count: 1, rows: [{ name: '/g/loads/x', label: 'A works', says: '180 MW of 200 MW', wrong: true }] })
  const falls = new Map([...all, held('/g/balance', { frequency: 49.904 })])
  expect(frequencyOf(seen(falls, { bands: { about: 50, near: 0.05, far: 0.15 } }))).toEqual({ says: '49.904', band: 'near', means: 'Outside 49.95 to 50.05 Hz', change: 'falls by 0.123 Hz in a second' })
})

test('how low the frequency fell since a loss, and what happened last, stand there from then on and not before', () => {
  const at = (variables: object) => happenedIn(seen(new Map([held('/g/balance', variables)])))
  expect(at({ frequency: 50, 'lowest-since-loss': null, news: null })).toEqual({ lowest: undefined, news: undefined })
  expect(at({ frequency: 49.8, 'lost-at': 120, 'lowest-since-loss': 49.6472, 'lowest-at': 131, news: 'Kvilldal tripped: it was requested.', 'news-at': 120 }))
    .toEqual({ lowest: 'Lowest 49.647 Hz at 07:02:11, since the loss at 07:02:00', news: '07:02:00 Kvilldal tripped: it was requested.' })
})
