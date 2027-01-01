// The panel of a grid, from what a desk sees: how the grid is, and what a trip does to it.
import { afterAll, expect, test } from 'bun:test'
import { type Compared, type Outage, type Screened, besideEachOther, doesInWords, loadingInWords, lostInWords, remedyInWords, remedyOf, sentFor, sentToTry, sumsInWords } from '../outages.ts'
import { stagesOf } from '../stages.ts'
import { alarmsAlone, alarmsInWords, balanceOf, frequencyOf, happenedIn, islandRows, largestUnits, loadedMost, notServed, reservesOf, trippedIn } from '../seen.ts'
import { type Held, given, gridSeen, wordsOf } from './seen-by.ts'
import { atThePeak, onDisk, sooner, start } from './start.ts'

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
  expect(loadedMost(before.all, NORWAY)).toHaveLength(8)
  expect(loadedMost(before.all, NORWAY)[0]!.wrong).toBe(false)
  const peak = await start(atThePeak(definitions, scenario), scenario)
  expect(loadedMost((await gridSeen(peak.look, NORWAY)), NORWAY)[0]!.wrong).toBe(true)
  expect([trippedIn(before.all, NORWAY), notServed(before.all, NORWAY)]).toEqual([[], { rows: [], count: 0 }])
  expect(reservesOf(before.all, NORWAY)).toMatchObject([{ label: 'FCR', holds: expect.not.stringMatching(/^0 /) }, { label: 'aFRR' }, { label: 'mFRR', abroad: '' }])
  await pass(70)
  const after = await given(definitions, await gridSeen(look, NORWAY), NORWAY), frequency = frequencyOf(after)
  // No matcher within `toMatchObject` here: Bun 1.4.0 writes it into what it is given, which is read again below.
  expect(frequency.says).toMatch(/^49\.\d{3}$/)
  expect(frequency).toMatchObject({ band: 'far', means: 'Outside 49.85 to 50.15 Hz' })
  expect(trippedIn(after.all, NORWAY)).toMatchObject([{ name: STATION, says: 'it was requested' }])
  expect(reservesOf(after.all, NORWAY)[0]!.gives).not.toMatch(/^0 /)
  const words = await wordsOf('panels/grid', after)
  for (const says of [frequency.says, 'Outside 49.85 to 50.15 Hz', 'Tripped 1', 'Units that give most', 'Islands 1', 'From abroad now']) expect(words).toContain(says)
  // A view with no map offers none.
  expect(words).not.toContain('On the map')
  expect(await wordsOf('panels/grid', { ...after, toMap: () => () => undefined })).toContain('On the map')
}, 60_000)

const held = (name: string, variables: object, contains: readonly string[] = []) => [name, { name, contains, variables }] as unknown as [string, Held]
const BALANCE = { form: 'definition/1', name: 'try/balance#1', means: 'A balance.', visuals: { text: { shows: { frequency: 'frequency', lowest: 'lowest-since-loss' }, decimals: { frequency: 3, lowest: 3 } } } }
const seen = (all: ReadonlyMap<string, Held>, visual = {}, balance: object = BALANCE) => ({ all: new Map([...all].map(([name, its]) => [name, name === '/g/balance' ? { ...its, of: 'try/balance#1' } : its])), definitions: new Map([['try/balance#1', balance]]) as never, held: held('/g', {})[1], visual, date: '2026-01-12T07:00:00.000Z', time: 400 })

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
  // How many decimals is said in the definition alone: without it the number is said as in every view.
  expect(frequencyOf(seen(falls, {}, { ...BALANCE, visuals: { text: { shows: { frequency: 'frequency' } } } })).says).toBe('49.9')
})

test('how low the frequency fell since a loss, and what happened last, stand there from then on and not before', () => {
  const at = (variables: object) => happenedIn(seen(new Map([held('/g/balance', variables)])))
  expect(at({ frequency: 50, 'lowest-since-loss': null, news: null })).toEqual({ lowest: undefined, news: undefined })
  expect(at({ frequency: 49.8, 'lost-at': 120, 'lowest-since-loss': 49.6472, 'lowest-at': 131, news: 'Kvilldal tripped: it was requested.', 'news-at': 120 }))
    .toEqual({ lowest: 'Lowest 49.647 Hz at 07:02:11, since the loss at 07:02:00', news: '07:02:00 Kvilldal tripped: it was requested.' })
})

test('what the panel sends finds the weak corridor, and shows a remedy with before and after; nothing is changed by it', async () => {
  const scenario = 'nordland-corridor-security', { look, act, pass, at } = await start(sooner(definitions, scenario), scenario), SMIBELG = `${NORWAY}/lines/osm-0fb54dfbafcab6d8`, OUTAGE = 'lines/osm-ac345cb49df196e1'
  await act('/', 'set', { session: { speed: 1 } })
  await pass(2)
  const options = { emergency: true, allCircuits: false }, all = await gridSeen(look, NORWAY)
  // One outage alone, in the form in which every line is told.
  const answer = await act(`${NORWAY}/studies`, 'screen outages', { ...sentFor(options), outages: [`${NORWAY}/${OUTAGE}`] })
  if (!answer.done) throw new Error(answer.why)
  const told = answer.tells as unknown as Screened, outage = told.outages[0]!
  expect(told.outages).toHaveLength(1)
  expect(outage.of).toBe(OUTAGE)
  expect(outage.circuits).toBeNumber()
  expect(lostInWords(outage)).toMatch(/carried \d+/)
  expect(doesInWords(outage)).toMatch(/lines? overloaded/)
  expect(outage.overloaded.map(({ line }) => `${NORWAY}/${line}`)).toContain(SMIBELG)
  expect(outage.overloaded.map(({ loading }) => loading)).toEqual(outage.overloaded.map(({ loading }) => loading).sort((a, b) => b - a))
  expect(sumsInWords(told, options)).toContain('1 outage tried')
  const remedy = remedyOf(all, NORWAY, SMIBELG)!
  expect(remedy.action).toBe('open')
  const tried = await act(`${NORWAY}/studies`, 'try remedies', sentToTry(NORWAY, [remedy], options, OUTAGE))
  if (!tried.done) throw new Error(tried.why)
  const compared = tried.tells as unknown as Compared
  expect(compared.after.outages[0]!.of).toBe(OUTAGE)
  expect(besideEachOther(compared, true).find(({ says }) => says === 'Lines overloaded after the outage')).toMatchObject({ is: 'better' })
  expect(await at(SMIBELG)).toMatchObject({ is: 'closed' })
  const props = await given(definitions, all, NORWAY)
  const listed = await wordsOf('OutageList', { outages: told.outages, given: props, against: () => undefined, opens: () => undefined })
  for (const says of [outage.called, 'Try remedies against it', 'What it overloads', 'Try opening it']) expect(listed).toContain(says)
  expect(await wordsOf('OutageList', { outages: told.outages, given: props })).not.toContain('Try ')
  const words = await wordsOf('Outages', { given: props })
  for (const says of ['Try the loss of every line', 'What would help?', 'Against the loss of every line.', 'Add a remedy']) expect(words).toContain(says)
  // Both are asked of the studies, and of nothing else: a role that may ask those alone is offered both.
  expect(await wordsOf('Outages', { given: { ...props, may: (component: string) => component === `${NORWAY}/studies` } })).toBe(words)
  // A role that may only look is offered neither.
  expect(await wordsOf('Outages', { given: { ...props, may: () => false } })).toBe('What if a line is lost? None of your roles may ask the grid for that.')
}, 60_000)

test('an outage and a remedy are said in words, and before stands beside after', () => {
  const line = (loading: number, before: number) => ({ line: 'lines/x', called: 'X', loading, 'loading before': before }), outage = (more: Partial<Outage>): Outage => ({ of: 'lines/a', called: 'A', 'power lost': -390.4, circuits: 1, 'circuits lost': 1, overloads: 0, overloaded: [], 'splits the grid': false, 'not served': 0, ...more })
  expect([lostInWords(outage({})), lostInWords(outage({ circuits: 2 })), lostInWords(outage({ circuits: 2, 'circuits lost': 2 }))]).toEqual(['carried 390 MW', '1 of 2 circuits, carried 390 MW', 'all 2 circuits, carried 390 MW'])
  const { circuits: _c, 'circuits lost': _l, ...unit } = outage({ 'power lost': 1080 })
  expect(lostInWords(unit)).toBe('a unit that gave 1,080 MW')
  expect([doesInWords(outage({})), doesInWords(outage({ overloads: 2, overloaded: [line(243, 18), line(120, 105)], 'splits the grid': true, 'not served': 12.5 }))]).toEqual(['nothing is overloaded', '2 lines overloaded, 1 of them already now, splits the grid, 12.5 MW not served'])
  expect(loadingInWords(line(243.4, 18))).toBe('243 %, now 18 %')
  const all = new Map([held('/g/lines/a', { called: 'A', is: 'open' }), held('/g/generators/b', { called: 'B' }), held('/g/loads/c', { called: 'C' }), held('/g/buses/d', {})])
  const [a, b, c, d] = ['lines/a', 'generators/b', 'loads/c', 'buses/d'].map(name => remedyOf(all, '/g', `/g/${name}`))
  expect([a!.action, b!.action, c!.action, d]).toEqual(['close', 'dispatch', 'shed', undefined])
  const remedies = [a!, { ...b!, to: 900 }, { ...c!, to: 20, emergency: true as const }]
  expect(remedies.map(remedyInWords)).toEqual(['Close A (switch it on)', 'Order B to give 900 MW', 'Serve C only 20 MW, in an emergency'])
  expect(sentToTry('/g', remedies, { emergency: false, allCircuits: true }, 'lines/x')).toEqual({ 'emergency ratings': false, 'all circuits': true, most: 15, outages: ['/g/lines/x'],
    remedies: { 'remedy-1': { component: 'lines/a', action: 'close' }, 'remedy-2': { component: 'generators/b', action: 'dispatch', to: 900 }, 'remedy-3': { component: 'loads/c', action: 'shed', to: 20, emergency: true } } })
  expect(sentToTry('/g', remedies, { emergency: false, allCircuits: true })).not.toHaveProperty('outages')
  const sums = { screened: 1243, 'with overloads': 40, 'that split the grid': 7, overloads: 90, 'overloaded now': 3, 'loaded most now': line(131, 131) }
  expect(besideEachOther({ before: sums, after: { ...sums, 'with overloads': 12, 'overloaded now': 4, outages: [] } }, false).map(({ says, before, after, is }) => [says, before, after, is])).toEqual([
    ['Lines overloaded now', '3', '4', 'worse'], ['Loaded most now', '131 %', '131 %', 'the same'], ['Outages that overload a line', '40', '12', 'better'], ['Overloads over all outages', '90', '90', 'the same'], ['Outages that split the grid', '7', '7', 'the same']])
})

test('a stage of load shedding that has acted is served again and then made ready, with a button only where that may be requested', async () => {
  const row = (stage: string, is: string, off = 0) => ({ island: 'a', stage, below: 48.8, sheds: 0.05, is, off })
  const all = new Map([held('/g', {}), held('/g/buses/a', { called: 'Rana 420 kV' }), held('/g/islands', { stages: { list: [row('stage-1', 'operated', 1204), row('stage-2', 'disarmed'), row('stage-3', 'armed')] } })])
  const stages = stagesOf({ all, may: () => true }, '/g')
  expect(stages.map(({ stage, below, sheds, off, says, next }) => [stage, below, sheds, off, says, next?.says])).toEqual([['stage 1', '48.8 Hz', '5 %', '1,204 MW', 'has acted', 'Serve it again'], ['stage 2', '48.8 Hz', '5 %', '0 MW', 'not ready', 'Make it ready'], ['stage 3', '48.8 Hz', '5 %', '0 MW', 'ready', undefined]])
  expect(stages.map(({ next }) => next && [next.action, next.sent])).toEqual([['restore stage', { island: 'a', stage: 'stage-1' }], ['rearm stage', { island: 'a', stage: 'stage-2' }], undefined])
  expect(stagesOf({ all, may: () => false }, '/g').every(({ next }) => next === undefined)).toBe(true)
  expect(stagesOf({ all: new Map(), may: () => true }, '/g')).toEqual([])
  const drawn = (may: boolean) => wordsOf('Stages', { given: { ...seen(all), may: () => may } })
  expect(await drawn(true)).toContain('Serve it again')
  expect(await drawn(false)).not.toContain('Serve it again')
})

test('the part of the alarms counts what its list counts: also one whose cause is gone, until somebody has acknowledged it', () => {
  const alarm = (name: string, standing: boolean, acknowledged: boolean): [string, Held] => [`/g/alarms/${name}`, { name: `/g/alarms/${name}`, contains: [], variables: { standing, acknowledged } } as Held]
  const told = (...alarms: [string, Held][]): string => alarmsInWords(new Map([['/g/alarms', { name: '/g/alarms', contains: alarms.map(([name]) => name) } as Held], ...alarms]), '/g')
  expect(told(alarm('a', true, false), alarm('b', false, false), alarm('c', true, true), alarm('d', false, true))).toBe('Alarms: 2 stand, 1 has gone; 2 not acknowledged')
  expect(told(alarm('c', true, true))).toBe('Alarms: 1 stands')
  expect(told()).toBe('Alarms: 0 stand')
})

test('the alarms of the grid stand in the list of every engine, without those of the units beside it, and the map goes to what one is about', async () => {
  const of = (name: string, its: string, more: object, contains: readonly string[] = []) => [name, { name, of: its, contains, ...more }] as unknown as [string, Held]
  const alarm = (label: string, about: string) => ({ parameters: { label, priority: 'warning', about }, variables: { standing: true, acknowledged: false, since: 60, why: '112 % of its rating.' } })
  const all = new Map([
    held('/g', {}), of('/g/alarms', 't/alarms#1', { variables: { standing: 1, 'not acknowledged': 1 } }, ['/g/alarms/x']), of('/g/alarms/x', 't/alarm#1', alarm('A line carries too much', '/g/lines/a')), held('/g/lines/a', { called: 'A' }),
    of('/unit/alarms', 't/alarms#1', {}, ['/unit/alarms/y']), of('/unit/alarms/y', 't/alarm#1', alarm('A pump stands', '/unit/pump')),
  ])
  const list = { form: 'definition/1', name: 't/alarms#1', means: 'Alarms.', visuals: { panel: { code: 'alarms' } } }, its = { ...seen(all), definitions: new Map([['t/alarms#1', list]]) as never, may: () => true }
  expect([...alarmsAlone(its, '/g/alarms').keys()]).not.toContain('/unit/alarms')
  const words = await wordsOf('AlarmList', { given: { ...its, toMap: (name: string) => (name === '/g/lines/a' ? () => undefined : undefined) } })
  for (const says of ['1 stands; 1 not acknowledged', 'A line carries too much', '112 % of its rating.', 'Acknowledge', 'On the map']) expect(words).toContain(says)
  expect(words).not.toContain('A pump stands')
})
