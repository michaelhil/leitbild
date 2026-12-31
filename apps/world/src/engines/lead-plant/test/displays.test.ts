// The displays of the lead-cooled unit: written by their tool from the picture of today, bound to variables that the plant's parts
// have, and read in a session from one look at the real plant.
import { afterAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Answer, Definition, Use } from '@leitbild/scenario'
import { flowDrawing } from '../../../drawing/flow-symbols.ts'
import { sectionOf } from '../../../views/display/messages.ts'
import { type Drawn, type ReadAs, type Row, changesOf, namedBy, nothingBefore, readingsOf, saysWay, shownBy, valuesOf, wayNow, WINDOW } from '../../../views/display/readings.ts'
import { type Held, allIn, laidOver } from '@leitbild/view'
import { numberIn, signOf } from '../../../views/display/kelvin.ts'
import { tellAlarms } from '../../alarms.ts'
import { isShutDown, isStarting, startGoesOn } from '../laws/list.ts'
import { definitions as displays, faultsOf, fileOf, FOLDER, lacks, secondWays, SHELF, written } from '../tools/write-displays.ts'
import { definitions as parts } from '../tools/write-parts.ts'
import { start, store } from './definitions.ts'

const form = 'definition/1' as const
/** The two logs of a unit, each with what it writes. */
const logs = (Object.values(parts.find(one => one.name === 'lead-plant/unit')!.contains!) as readonly Use[]).filter(({ of }) => of === 'tools/log').map(({ parameters }) => parameters as { readonly of: readonly string[]; readonly every: number; readonly back?: number })
const shelf = displays.find(one => one.name === SHELF)!, shown = displays.filter(one => one.of === 'tools/display')
const offered = (shelf.properties!.offers!.is as { list: { of: string; label: string; about?: string[] }[] }).list
const drawnOf = (one: Definition): Drawn | undefined => one.properties?.drawing?.is as unknown as Drawn | undefined
const rowsIn = (one: Definition): readonly Row[] => valuesOf(one).rows
const short = (one: Definition): string => one.name!.slice(SHELF.length + 1)
/** A definition of this engine as its file says it. */
const onDisk = async (name: string): Promise<Definition> => await Bun.file(join(FOLDER, `${name}.json`)).json() as Definition

/** A unit that has the shelf beside its plant, a desk, what can happen to the unit, and something with one alarm about the cold pool,
 *  which the picture draws inside the reactor: the engine of the test raises it when it is asked to. */
const own: Definition[] = [
  {
    form, name: 'tools/watching the lead', means: 'It raises one alarm.', engine: { code: 'watching', moves: ['tools/alarm'] },
    contains: { cold: { of: 'tools/alarm', parameters: { label: 'The lead is cold', priority: 'warning', about: '../unit/plant/cold' } } },
  },
  {
    form, name: 'tools/lead unit with displays', means: 'One lead-cooled unit with its displays, a desk, and what can happen to the unit.',
    contains: {
      desk: { of: 'people/desk' }, events: { of: 'lead-plant/events' }, watching: { of: 'tools/watching the lead' },
      unit: { of: 'lead-plant/unit', contains: { displays: { of: SHELF } } },
    },
  },
  {
    form, name: 'tools/lead unit with displays on its third day', means: 'The same three days after a trip by hand.',
    contains: { desk: { of: 'people/desk' }, unit: { of: 'lead-plant/unit', parameters: { start: 'third-day' }, contains: { displays: { of: SHELF } } } },
  },
]
const { definitions, clear } = await store(...own)
afterAll(clear)

test('the files are what the tool writes, and nothing else lies beside them; each is a definition with units of the table', async () => {
  for (const one of displays) expect(await Bun.file(fileOf(one)).text()).toBe(written(one))
  const lying = [...new Bun.Glob('**/*').scanSync(join(FOLDER, SHELF))].map(file => file.replaceAll('\\', '/')).sort()
  expect(lying).toEqual(shown.map(one => `${short(one)}.json`).sort())
  expect(faultsOf(displays)).toEqual([])
  // The shelf offers each display once, under the words it is called by.
  expect(offered.map(({ of, label }) => ({ of, label }))).toEqual(shown.map(one => ({ of: one.name!, label: (one.parameters!.label as { is: string }).is })))
  // From the card of every part one display opens: its own, or that of the box it is drawn in.
  const about = offered.flatMap(one => one.about ?? [])
  expect(about.toSorted()).toEqual(Object.keys((await onDisk('lead-plant/plant')).contains!).map(part => `../plant/${part}`).sort())
  expect(offered.find(one => one.about?.includes('../plant/sg1'))?.of).toBe(`${SHELF}/sga`)
  expect(shown.every(one => (one.parameters!.shown as { is: string }).is === '../plant')).toBe(true)
  // One of the whole unit, and one for each part that today's picture has a display of.
  expect(short(shown[0]!)).toBe('overview')
  expect(shown.length).toBe(51)
  // Today's 48 items, and one for the speeds of each of the four pairs of lead pumps.
  const drawn = drawnOf(shown[0]!)!
  expect(drawn.nodes.length).toBe(52); expect(drawn.edges.length).toBe(65)
  // It writes another list for each way the unit leads.
  expect(valuesOf(shown[0]).ways.map(({ values }) => values.length)).toEqual([9, 9, 8, 8])
  // After a trip the lead flow stands under today's eight, and the feedwater, a quarter of a kilogram a second after days, is not written as 0.
  const shutDown = valuesOf(shown[0]).ways[1]!.values, feed = shutDown.find(({ ref }) => ref === 'fp.flow')!
  expect(shutDown.at(-1)!.ref).toBe('core.lead-flow')
  expect([numberIn(0.25, feed), numberIn(0, feed), numberIn(6.214, feed)]).toEqual(['0.25', '0.00', '6.21'])
  expect(shown.slice(1).flatMap(one => valuesOf(one).ways)).toEqual([])
})

test('the overview chooses its list as the plant chooses what the unit leads with, and says when it changed and why', () => {
  const values = valuesOf(shown[0]), [starts, shutDown, hot, atPower] = values.ways, both = [false, true]
  for (const starting of both) for (const down of both) for (const byTrip of both) {
    const told: Readonly<Record<string, boolean>> = { 'CORE.starting': starting, 'CORE.shutDown': down, 'TG.loadSetByTrip': byTrip }, plant = { runtime: { readVariable: (path: string) => told[path] } } as never
    const all = new Map<string, Held>([['/u/core', { name: '/u/core', contains: [], variables: { starting, 'shut-down': down } }], ['/u/tg', { name: '/u/tg', contains: [], variables: { 'load-set-by-trip': byTrip } }]] as const)
    // As laws/projection.ts asks it: leadSignals.
    expect(wayNow(values, '/u', all)!.label).toBe((isStarting(plant) ? starts : startGoesOn(plant) ? hot : isShutDown(plant) ? shutDown : atPower)!.label)
  }
  // Where the plant is not seen nothing is claimed.
  expect(wayNow(values, '/u', new Map())).toBeUndefined()
  const since = changesOf()
  expect([since(atPower, 0), since(atPower, 5), since(shutDown, 10), since(shutDown, 700)]).toEqual([undefined, undefined, 10, 10])
  // The session went back: to a time after the change, before it, and to where another list was shown.
  expect([since(shutDown, 30), since(shutDown, 9), since(starts, 20), since(shutDown, 15), since(undefined, 16)]).toEqual([10, undefined, 20, undefined, undefined])
  expect([saysWay(shutDown!, undefined, undefined, 700), saysWay(shutDown!, 10, undefined, 700)]).toEqual(['Values for a unit that is shut down.', 'Values for a unit that is shut down. The values changed at 00:00:10: the reactor is shut down.'])
})

test('every binding names a variable that its part has, and every part that is drawn is a component of the plant', async () => {
  const plant = await onDisk('lead-plant/plant'), parts = plant.contains as { [name: string]: { of: string } }
  const has = new Map<string, Set<string>>()
  for (const [name, { of }] of Object.entries(parts)) {
    const variables = new Set<string>()
    for (let from: string | undefined = of; from !== undefined && from.startsWith('lead-plant/');) { const said: Definition = await onDisk(from); for (const one of Object.keys(said.variables ?? {})) variables.add(one); from = said.of }
    has.set(name, variables)
  }
  const missing: string[] = [], pressed = new Set<string>()
  for (const one of shown) {
    const drawn = drawnOf(one)
    for (const ref of namedBy(drawn, rowsIn(one))) { const dot = ref.lastIndexOf('.'); if (has.get(ref.slice(0, dot))?.has(ref.slice(dot + 1)) !== true) missing.push(`${short(one)}: ${ref}`) }
    for (const node of drawn?.nodes ?? []) for (const element of [node.element, ...(node.stop?.far.map(far => far.element) ?? [])]) if (element !== undefined) pressed.add(element)
  }
  expect(missing).toEqual([])
  expect([...pressed].filter(element => !Object.hasOwn(parts, element))).toEqual([])
  // A temperature is told in kelvin and drawn in degrees Celsius; how far two are apart is drawn as it is told.
  const units = new Map<string, string | undefined>()
  for (const [name, { of }] of Object.entries(parts)) for (const [variable, spec] of Object.entries((await onDisk(of)).variables ?? {})) units.set(`${name}.${variable}`, spec.unit)
  for (const one of shown) for (const binding of [...rowsIn(one), ...(drawnOf(one)?.nodes.flatMap(node => node.bindings) ?? [])]) {
    if (binding.turns !== undefined) continue
    const unit = units.get(binding.ref), says = `${short(one)}: ${binding.ref} ${binding.quantity} ${binding.unit}`
    if (unit === 'K') expect(says).toEndWith(' temperature degC')
    else if (unit === 'dK') expect(says).toEndWith(' temperature-difference degC')
    else expect(binding.unit === 'degC' ? says : '').toBe('')
  }
  // A display holds one reading of each variable. Where today's picture reads one in two ways, the tool left the second out: the word
  // for how far a valve is open, whether a cable has power by the output it carries, and the number where a box runs by it.
  const twice = shown.flatMap(one => {
    const ways = new Map<string, Set<string>>(), drawn = drawnOf(one)
    const all: readonly (Pick<Row, 'ref' | 'unit' | 'quantity'> & ReadAs)[] = [...rowsIn(one), ...(drawn?.nodes ?? []).flatMap(node => [...node.bindings, ...(node.stop?.far.flatMap(far => far.bindings) ?? [])]), ...(drawn?.edges ?? []).flatMap(edge => edge.bindings)]
    for (const { ref, unit, quantity, turns, share } of all) ways.set(ref, (ways.get(ref) ?? new Set()).add(JSON.stringify([turns ?? null, share ?? null, unit === 'degC' && quantity === 'temperature'])))
    return [...ways].filter(([, its]) => its.size > 1).map(([ref]) => `${short(one)}: ${ref}`)
  })
  expect(twice).toEqual([])
  // A second way has a name of its own that no reading of the display has as its variable, and says a variable that the display reads
  // under its own name too: how far a valve is open stands beside the word for it.
  const astray = shown.flatMap(one => {
    const drawn = drawnOf(one)
    const all: readonly (Pick<Row, 'ref'> & ReadAs)[] = [...rowsIn(one), ...(drawn?.nodes ?? []).flatMap(node => [...node.bindings, ...(node.stop?.far.flatMap(far => far.bindings) ?? [])]), ...(drawn?.edges ?? []).flatMap(edge => edge.bindings)]
    const own = new Set(all.filter(({ variable }) => variable === undefined).map(({ ref }) => ref))
    return all.filter(({ ref, variable }) => variable !== undefined && (own.has(ref) || !own.has(variable) || !ref.startsWith(`${variable} `))).map(({ ref }) => `${short(one)}: ${ref}`)
  })
  expect(astray).toEqual([])
  const sorts = new Map<string, number>()
  for (const { ref, what } of secondWays) { const sort = `${what.replace(/ [A-Z][A-Z0-9-]*$/, '').replace(/ ".*"$/, '')} by ${ref.slice(ref.indexOf('.') + 1)}`; sorts.set(sort, (sorts.get(sort) ?? 0) + 1) }
  expect(Object.fromEntries(sorts)).toEqual({ 'conducting of the box by position': 90, 'conducting of the line by electric-power': 4, 'conducting of the line by power': 8, 'the row by position': 11, 'the row by speed': 5 })
  // What today's picture reads and no variable of the plant tells: four small lines, and what is of the unit as a whole.
  expect(lacks.map(one => one.path).sort()).toEqual(['COLD-OX.flowKgPerS', 'HOT-RT.flowKgPerS', 'OX-COLD.flowKgPerS', 'VESSEL-HOT.flowKgPerS', 'csf.fuel-cooling', 'csf.heat-removal', 'csf.lead-liquid', 'csf.shutdown', 'csf.supply', 'mode'])
})

/** A session of a unit with the shelf, somebody at the desk who took the given displays in from it, and one look at everything that
 *  is held open: from then on it is told what differs, and nothing asks again. */
const seeing = async (scenario: string, taken: readonly Definition[], more: Parameters<typeof start>[4] = {}) => {
  const { session, act, pass } = await start(definitions, scenario, 'try-1', '/desk', more)
  expect(await act('/', 'set', { session: { speed: 1 } })).toMatchObject({ done: true })
  for (const one of taken) expect(await act('/unit/displays', 'take in', { name: short(one), of: one.name! })).toMatchObject({ done: true })
  let use: Use | undefined
  const tell = (answer: Answer): void => { if (answer.done && answer.seen !== undefined) use = laidOver(use, answer.seen as Use) }, closes = new AbortController()
  tell(await session.look('person one', { from: '/desk', component: '/', open: true }, tell, closes.signal))
  /** What a display reads now, and its drawing as today's drawing code makes it of that. */
  const reads = (one: Definition, time: number) => {
    const all = allIn('/', use!), display = all.get(`/unit/displays/${short(one)}`)!, drawn = drawnOf(one)
    expect(shownBy(display)).toBe('/unit/plant')
    const readings = readingsOf(drawn, rowsIn(one), shownBy(display), all, time, nothingBefore()), drawing = drawn === undefined ? undefined : flowDrawing(sectionOf(drawn), readings, [], false)
    return {
      way: wayNow(valuesOf(one), shownBy(display), all)?.label, readings, drawing, unknown: readings.filter(({ value }) => value === null).map(({ ref }) => `${short(one)}: ${ref}`), of: (ref: string) => readings.find(reading => reading.ref === ref)!,
      texts: Object.fromEntries((drawing?.texts ?? []).map(({ id, lines, tone }) => [id, { tone, lines: lines.map(line => line.text) }])),
    }
  }
  return { act, pass, reads, close: () => closes.abort() }
}

test('at full power every display taken in from the shelf reads all its values; an alarm marks the box of its part; a silent thermometer has no reading', async () => {
  let cold: string | undefined
  const watching = () => ({ compute: (to: number, read: never) => ({ variables: tellAlarms(read, to, { '/watching/cold': cold }) }) })
  const { act, pass, reads, close } = await seeing('tools/lead unit with displays', shown, { watching: watching as never })
  await pass(5)
  expect(shown.flatMap(one => reads(one, 5).unknown)).toEqual([])
  const [overview] = shown, before = reads(overview!, 5)
  // The words and numbers of today's picture: megawatts, degrees Celsius of what is told in kelvin, and whether a thing runs.
  expect(before.texts.CORE).toEqual({ tone: null, lines: ['Reactor', '140 MWt', '550.0 °C', ''] })
  expect(before.texts.LP1).toEqual({ tone: null, lines: ['Lead pump 1/2', 'RUN 2/2'] })
  // How fast each lead pump turns stands over its pair.
  for (const [first, second] of [[1, 2], [3, 4], [5, 6], [7, 8]]) expect(before.texts[`LP${first}-SPEED`]).toEqual({ tone: null, lines: [`Pump ${first} 450 rpm`, `Pump ${second} 450 rpm`] })
  expect(before.texts.TG!.lines.slice(0, 2)).toEqual(['Turbine', 'ON LINE'])
  expect(before.texts.GCB!.lines).toEqual(['Generator breaker', 'CLOSED'])
  expect(before.texts.SGA!.lines).toEqual(['SG 1+2', expect.stringMatching(/^4\d\d\.\d °C$/)])
  expect(before.drawing!.devices.filter(({ unknown }) => unknown).map(({ id }) => id)).toEqual([])
  // No line is drawn as not known: one with a reading by it, one with none as open.
  expect(before.drawing!.segments.filter(({ value }) => value === 'closed-dash')).toEqual([])
  expect(before.of('core.outlet-temperature').value).toBeCloseTo(550, 0)
  // A variable read in a second way: the word stands beside the number, and says the same. A valve is open from 95 %, shut up to 5 %.
  const inWords = shown.flatMap(one => { const now = reads(one, 5); return now.readings.filter(({ ref }) => ref.endsWith('.position in words')).map(({ ref, value }) => ({ at: `${short(one)}: ${ref}`, value, number: now.of(ref.slice(0, -' in words'.length)).value as number })) })
  expect(inWords.length).toBeGreaterThan(80)
  expect(inWords.filter(({ value, number }) => value !== (number >= 95 ? 'on' : number <= 5 ? 'off' : 'between')).map(({ at }) => at)).toEqual([])
  expect(new Set(inWords.map(({ value }) => value)).size).toBeGreaterThan(1)
  // An alarm about a part marks the box that reads the part: the cold pool is drawn inside the reactor, and nothing of it is written there.
  cold = 'the lead is cold'; await pass(1)
  const alarmed = reads(overview!, 6)
  expect(alarmed.of('cold.temperature').priority).toBe('warning')
  expect(alarmed.texts.CORE).toEqual({ tone: 'warning', lines: before.texts.CORE!.lines })
  expect(Object.entries(alarmed.texts).filter(([, { tone }]) => tone !== null).map(([id]) => id)).toEqual(['CORE'])
  // The plant's own alarms name their part: a lead pump that stops marks its own box.
  expect(await act('/events', 'lead-pump-stops')).toMatchObject({ done: true }); await pass(20)
  const stopped = reads(overview!, 26)
  expect(stopped.texts.LP1).toEqual({ tone: 'caution', lines: ['Lead pump 1/2', 'RUN 1/2'] })
  expect(stopped.texts.LP3).toEqual({ tone: null, lines: ['Lead pump 3/4', 'RUN 2/2'] })
  // A thermometer that is silent has no reading: its value is told as not set, never as nothing at all.
  const core = shown.find(one => short(one) === 'core')!
  expect(await act('/events', 'outlet-a-silent')).toMatchObject({ done: true }); await pass(2)
  const silent = reads(core, 28)
  expect(silent.unknown).toEqual(['core: core.outlet-a'])
  expect(silent.of('core.outlet-a')).toMatchObject({ value: null, quality: 'bad' })
  expect(silent.of('core.outlet-b')).toMatchObject({ value: expect.any(Number), quality: 'good' })
  close()
}, 60_000)

test('three days after a trip the overview reads all its values, those of a unit that is shut down first; how fast the lead cools is no temperature', async () => {
  const shutDown = shown[0]!, { pass, reads, close } = await seeing('tools/lead unit with displays on its third day', [shutDown])
  await pass(5)
  const read = reads(shutDown, 5)
  expect(read.unknown).toEqual([])
  expect(read.way).toBe('Values for a unit that is shut down')
  // The coldest lead is told in kelvin and read in degrees Celsius; what it loses in an hour is read as it is told.
  expect(read.of('cold.coldest-lead').value).toBeCloseTo(397.5, 0)
  expect(read.of('cold.change-per-hour').value).toBeCloseTo(-0.3, 1)
  expect(read.of('core.outlet-temperature').value).toBeCloseTo(400.2, 0)
  expect(read.of('core.decay-heat').value).toBeGreaterThan(400)
  expect(read.texts.CORE!.lines.slice(0, 3)).toEqual(['Reactor', '0.533 MWt', expect.stringMatching(/^40\d\.\d °C$/)])
  close()
}, 60_000)

/** A row of values as the display writes it. */
const rowSaid = (one: Definition, ref: string, value: unknown): string => { const row = rowsIn(one).find(row => row.ref === ref)!; return `${numberIn(value as number, row)} ${signOf(row)}`.trim() }

test('the box of a pair names a steam generator that is isolated; the speeds of the lead pumps follow; the heat can be read after a trip', async () => {
  const taken = ['overview', 'fva', 'fwh', 'sva'].map(name => shown.find(one => short(one) === name)!), [overview, valve, header, steam] = taken as [Definition, Definition, Definition, Definition]
  const { act, pass, reads, close } = await seeing('tools/lead unit with displays', taken)
  await pass(5)
  const says = (one: Definition, ref: string, time: number): string => rowSaid(one, ref, reads(one, time).of(ref).value)
  const flows = (time: number) => [says(valve, 'fva.flow', time), says(header, 'fwh.flow', time), says(steam, 'sva.flow', time), says(overview, 'fp.flow', time)]
  // Feedwater and steam are written whole, as the view's table of units has kg/s.
  expect(flows(5)).toEqual(['19 kg/s', '78 kg/s', '19 kg/s', '78 kg/s'])
  expect(says(overview, 'core.lead-flow', 5)).toMatch(/^\d+ kg\/s$/)
  // One is isolated, then the other of its pair too: each is named once it is shut on both sides, and the other pairs say nothing of it.
  const celsius = expect.stringMatching(/^\d+\.\d °C$/)
  expect(await act('/unit/plant/sg2', 'set isolate', { to: 'Isolated' })).toMatchObject({ done: true }); await pass(20)
  const one = reads(overview, 25)
  expect(one.texts.SGA!.lines).toEqual(['SG 1+2', 'SG 2 ISOLATED', celsius])
  for (const pair of ['SGB', 'SGC', 'SGD']) expect(one.texts[pair]!.lines).toEqual([expect.stringMatching(/^SG \d\+\d$/), celsius])
  expect(await act('/unit/plant/sg1', 'set isolate', { to: 'Isolated' })).toMatchObject({ done: true }); await pass(20)
  expect(reads(overview, 45).texts.SGA!.lines).toEqual(['SG 1+2', 'SG 1 ISOLATED', 'SG 2 ISOLATED', celsius])
  // One pump of a pair at half its speed: the pair still says that both run, and the speeds tell them apart.
  expect(await act('/unit/plant/core', 'set flow automatic', { to: 'By hand' })).toMatchObject({ done: true })
  expect(await act('/unit/plant/lp3', 'set speed demand', { to: 50 })).toMatchObject({ done: true }); await pass(20)
  expect(reads(overview, 65).texts).toMatchObject({ LP3: { lines: ['Lead pump 3/4', 'RUN 2/2'] }, 'LP3-SPEED': { lines: ['Pump 3 225 rpm', 'Pump 4 450 rpm'] } })
  // After a trip the reactor's heat has decimals, in the box and in the rows.
  expect(reads(overview, 65).way).toBe('Values at power')
  const ways: (string | undefined)[] = []
  expect(await act('/unit/plant/prot', 'press manual trip')).toMatchObject({ done: true })
  for (let second = 0; second < 600; second += second < 10 ? 1 : 10) { await pass(second < 10 ? 1 : 10); ways.push(reads(overview, 66 + second).way) }
  // From the trip on the overview has the list of a unit that is shut down, and passes no other on the way.
  expect([...new Set(ways)]).toEqual(['Values for a unit that is shut down'])
  const after = reads(overview, 665), heat = after.of('core.thermal-power').value as number
  expect(heat).toBeGreaterThan(1); expect(heat).toBeLessThan(10)
  expect(after.texts.CORE!.lines[1]).toBe(`${heat.toFixed(2)} MWt`)
  expect(says(overview, 'core.thermal-power', 665)).toBe(`${heat.toFixed(2)} MWt`)
  expect(flows(665)).toEqual(['0 kg/s', expect.stringMatching(/^\d+ kg\/s$/), '0 kg/s', expect.stringMatching(/^\d+ kg\/s$/)])
  close()
}, 60_000)

test('a log of the unit keeps every reading that a display draws as a line, once, for as long as a display looks back', () => {
  const lines = [...new Set(shown.flatMap(one => rowsIn(one).flatMap(row => (row.traced === true ? [`plant/${row.variable ?? row.ref}`] : []))))], [leading, curves] = logs
  expect(logs).toHaveLength(2)
  expect(lines.length).toBeGreaterThan(100)
  expect(lines.filter(one => logs.filter(({ of }) => of.includes(one)).length !== 1)).toEqual([])
  // The second keeps nothing else, and only for the ten minutes: an hour of all of it would be some thirty thousand lines.
  expect(curves!.of.filter(one => !lines.includes(one))).toEqual([])
  expect([leading!.back, leading!.every, curves!.back, curves!.every]).toEqual([undefined, 5, WINDOW, 5])
})
