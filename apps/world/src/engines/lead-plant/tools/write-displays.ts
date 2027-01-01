// Writes the displays of the lead-cooled unit as definitions, from the displays of today: the layout as today's composer makes it of the
// plant's own picture (laws/places.ts and screen.ts), and each value from a variable of the plant's components. One of the whole
// unit for each way it leads (at power, shut down, in a start, with the lead hot), one for each part, and the shelf of a unit that
// offers them. Run it by hand, after the plant, its picture or a display of today was changed. It runs the plant for some minutes of
// its own time and takes a few seconds:
//   bun apps/world/src/engines/lead-plant/tools/write-displays.ts
// It writes under definitions/lead-plant/displays and the file beside that folder, and nowhere else.
import { mkdir, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { checkDefinition, type Data, type Definition } from '@leitbild/scenario'
import { COMMON, read } from '@shared/components'
import { type ObjectId, type OperationalObject, recordingSeriesIdFor } from '../../../core/model/index.ts'
import type { WorldPlugin } from '../../../core/plugins/protocol.ts'
import { composeDefault } from '../../../features/displays/compose/compose.ts'
import { declaredRefs, valueOf } from '../../../features/displays/compose/declared.ts'
import { LEAD_ROWS } from '../../../features/displays/compose/defaults.ts'
import type { VignetteSection, VignetteValue } from '../../../features/displays/compose/model.ts'
import type { ComposeScene } from '../../../features/displays/compose/resolve.ts'
import { compileVignette } from '../../../features/displays/compose/view.ts'
import { FLOW_TEXT, textWidth } from '../../../features/displays/topology/text.ts'
import { createObservationCache, createObservationPort } from '../../../features/displays/observation/port.ts'
import { compileLfr } from '../laws/definition.ts'
import { type LfrEventId, type LfrStart, lfrHotLeadPaths, lfrLeadPaths, lfrPluginId, lfrShutdownLeadPaths, lfrStartLeadPaths, startingProjection } from '../laws/model.ts'
import { recordedPlantVariables } from '../laws/plant-kit.ts'
import { lfrPlugin } from '../../../plugins/lfr-1/plugin.ts'
import { answerLfrQuery } from '../../../plugins/lfr-1/queries.ts'
import { shownAs } from '../laws/screen.ts'
import { controlOrders, eventOrders } from '../laws/sim/orders.ts'
import { startUnit } from '../laws/sim/starts.ts'
import { unitFaults } from '../../../scenarios/tools/units.ts'
import { writtenAsText } from '../../../scenarios/tools/written-as-text.ts'
import type { Drawn, ReadAs, Row, Turns, Way } from '../../../views/display/readings.ts'
import { localOf, nameOf, type Word, wordsOf } from '../words.ts'

const ID = 'unit', form = 'definition/1' as const
/** The shelf, and the folder its displays are written into: both of this engine's own definitions. */
export const SHELF = 'lead-plant/displays'
export const FOLDER = join(import.meta.dir, '../definitions')
const plant = compileLfr(ID), { graph } = plant, words = wordsOf(graph)
const parts = new Map(graph.components.map(part => [String(part.id), part])), lines = new Set(graph.links.map(link => String(link.id)))
const pathOf = (ref: string): string => ref.slice(ref.indexOf('#') + 1), partOf = (path: string): string => path.slice(0, path.indexOf('.'))

// ---- The displays of today -------------------------------------------------------------------------------------------------------------

type Section<K extends VignetteSection['kind']> = Extract<VignetteSection, { kind: K }>
/** With how many digits after the point a reading is written where its unit's own are too few, by its path in the plant's model. */
type Digits = { readonly [path: string]: number }
type Today = {
  /** The name it is written under, and the part it is of, by its name in the plant's own model; a display of the whole unit has none. */
  readonly name: string; readonly part?: string; readonly label: string; readonly means: string
  /** Undefined: today it is not drawn, and `refused` says why. */
  readonly drawing?: Section<'topology'>; readonly values: readonly VignetteValue[]; readonly traced: readonly string[]; readonly refused?: string
  /** Of the whole unit, in place of `values`: a list for each way it leads. */
  readonly ways?: readonly (Omit<Way, 'values'> & Pick<Today, 'values' | 'traced'> & { readonly digits?: Digits })[]
}
/** What the scenes of today record of a unit: a reading that is recorded is drawn with how it ran. */
const recording = { seriesIds: new Set(recordedPlantVariables(plant, 'operations').map(({ path }) => String(recordingSeriesIdFor(ID as ObjectId, path)))), intervalMs: 1_000 }

/** A unit of today as its displays ask it, with no scene around it (as apps/world/tests/lfr-1-overview.test.ts asks it). */
const asked = (start: LfrStart): ComposeScene => {
  const unit = startUnit({ id: ID, sceneId: ID as never, start }), at = new Date(Date.UTC(2026, 0, 1)).toISOString() as never
  const object = {
    id: ID, label: 'Unit', pluginId: lfrPluginId, pluginData: { type: lfrPluginId, projection: startingProjection },
    spatial: {}, operational: { status: '' }, alerts: [], relationships: [], lifecycle: 'active', timestamps: { createdAt: at, updatedAt: at },
  } as unknown as OperationalObject
  const query = async (capabilityId: string, input: unknown): Promise<unknown> =>
    answerLfrQuery({ request: { capabilityId, input } as never, units: new Map([[ID, unit]]), objects: new Map([[ID as ObjectId, object]]), simulationTime: at, recording })
  const plugin = lfrPlugin as WorldPlugin
  const port = createObservationPort({ object: name => (name === ID ? object : undefined), provider: () => plugin.observation, query, cache: createObservationCache() })
  return { objects: [object], plugins: [plugin], port, clock: undefined, connections: [] }
}

/** The ways the unit leads, in the order they are asked: the plant's own lists (laws/model.ts), of which a display of today shows the
 *  first eight. In a start the third place goes from the count to the hottest cladding: here both stand. `when` is the reading by which
 *  the plant's own code chooses the list (laws/projection.ts: leadSignals), so the overview and the unit's "leading" change together.
 *  `more` stands under today's eight, and is written on the page of a session alone. */
const WAYS: readonly (Omit<Way, 'values'> & { readonly leads: readonly string[]; readonly more?: readonly string[]; readonly digits?: Digits; readonly start?: LfrStart })[] = [
  {
    when: 'CORE.starting', label: 'Values for a start', because: 'the shutdown rods are drawn out and the unit is starting up',
    leads: [...new Set([...lfrStartLeadPaths.counting.slice(0, LEAD_ROWS), ...lfrStartLeadPaths.warming.slice(0, LEAD_ROWS)])],
  },
  {
    when: 'CORE.shutDown', label: 'Values for a unit that is shut down', because: 'the reactor is shut down', leads: lfrShutdownLeadPaths.slice(0, LEAD_ROWS), start: 'third-day',
    // How the heat leaves the core. And days after a trip a quarter of a kilogram of water a second takes all of it: whole kilograms say 0.
    more: ['CORE.leadFlow'], digits: { 'FP.flow': 2 },
  },
  { when: 'TG.loadSetByTrip', label: 'Values for a start with the lead hot', because: 'the reactor runs, and since the last reactor trip nobody has asked for a load', leads: lfrHotLeadPaths.slice(0, LEAD_ROWS) },
  { label: 'Values at power', because: 'a load is asked for', leads: lfrLeadPaths.slice(0, LEAD_ROWS), start: 'full-power' },
]

const todaysDisplays = async (): Promise<readonly Today[]> => {
  const power = asked('full-power'), shutDown = asked('third-day'), both = [power, shutDown] as const
  const composed = async (given: ComposeScene, part: string | undefined) => {
    const made = await composeDefault(given, part === undefined ? ID : `${ID}#${part}`)
    return made.ok ? { view: await compileVignette(given, made.state) } : { refused: made.issues.map(issue => issue.message).join('; ') }
  }
  const valuesIn = (sections: readonly VignetteSection[]): readonly VignetteValue[] =>
    sections.flatMap(section => (section.kind === 'values' ? [...section.values, ...(section.table?.lines.flatMap(line => line.values.flatMap(value => value ?? [])) ?? [])] : []))
  const tracedIn = (sections: readonly VignetteSection[]): readonly VignetteValue[] => sections.flatMap(section => (section.kind === 'trend' ? section.strips.flat() : []))
  const drawingIn = (sections: readonly VignetteSection[]): Section<'topology'> | undefined => sections.find((section): section is Section<'topology'> => section.kind === 'topology')

  // The whole unit: one drawing, and for each way it leads the plant's own list, the way it stands now chosen as the plant does. Where a
  // unit of today can be asked in that way, it must lead with the same, or this tool no longer writes what today's display shows.
  const whole = await composed(power, undefined)
  if (whole.view === undefined) throw new Error(`Today's display of the whole unit is refused: ${whole.refused}`)
  const ways: NonNullable<Today['ways']>[number][] = []
  for (const { leads, more = [], start, ...way } of WAYS) {
    const name = way.label, refsOf = (paths: readonly string[]): readonly string[] => paths.map(path => `${ID}#${path}`)
    const todays = refsOf(leads), refs = [...todays, ...refsOf(more)], declared = await declaredRefs(power, refs), led = refs.flatMap(ref => { const one = declared.get(ref); return one === undefined ? [] : [valueOf(one)] })
    if (led.length !== refs.length) throw new Error(`${name}: the unit declares no ${refs.filter(ref => !declared.has(ref)).join(', ')}`)
    if (start !== undefined) {
      const today = await composed(start === 'full-power' ? power : shutDown, undefined), shown = today.view === undefined ? [] : valuesIn(today.view.sections).map(value => value.ref)
      if (shown.join() !== todays.join()) throw new Error(`${name}: today's display leads with ${shown.map(pathOf).join(', ')}, and the plant's list says ${leads.join(', ')}`)
    }
    // The states of the unit as a whole stand over the values, as today; and what the scenes record is drawn with how it ran.
    ways.push({ ...way, values: [...(whole.view.chips ?? []), ...led], traced: led.filter(value => value.series !== null && value.valueType === 'number').map(value => value.ref) })
  }
  const picture = drawingIn(whole.view.sections), all: Today[] = [{
    name: 'overview', label: 'Overview', values: [], traced: [], ways, ...(picture === undefined ? {} : { drawing: picture }),
    means: 'The whole unit as one drawing, with what it is judged by first as it stands now: at power, shut down, and in a start before and after the lead is hot. It changes by itself, and says when and why.',
  }]

  // Each part: what today's display of it reads at power and three days after a trip, and its drawing at power.
  const [declaration] = await power.port.declarations([ID as ObjectId])
  if (declaration === undefined || 'refused' in declaration) throw new Error('The unit declares nothing')
  for (const { id, label } of declaration.elements) {
    if (lines.has(id)) continue
    const name = id.toLowerCase(), means = `${label}: what is read of it, and what it is joined to.`, views = []
    let refused: string | undefined
    for (const given of both) { const one = await composed(given, id); if (one.view === undefined) refused ??= one.refused; else views.push(one.view) }
    if (refused !== undefined || views.length === 0) { all.push({ name, part: id, label, means, values: [], traced: [], refused: refused ?? 'nothing is composed' }); continue }
    const values = views.flatMap(view => [...(view.chips ?? []), ...valuesIn(view.sections)]), traced = views.flatMap(view => tracedIn(view.sections)), drawing = drawingIn(views[0]!.sections)
    all.push({
      name, part: id, label, means, values: [...new Map([...values, ...traced].map(value => [value.ref, value])).values()], traced: [...new Set(traced.map(({ ref }) => ref))],
      ...(drawing === undefined ? {} : { drawing }),
    })
  }
  return all
}

// ---- Which variable says what a display of today reads ------------------------------------------------------------------------------------

type Binding = Drawn['nodes'][number]['bindings'][number]
type Said = { readonly ref: string } & ReadAs
/** A reading of a part that a look tells: its name in the plant's model, and the variable that tells it. */
type Told = { readonly part: string; readonly path: string; readonly unit: string; readonly ref: string; readonly word: Word }
/** A valve is shut up to 5 % of its way and open from 95 %, as today's drawing says it. */
const SHUT = 0.05, OPEN = 0.95
/** The states of a part that are one word: it runs, it has power, it is open or shut. */
const SWITCHING: ReadonlySet<string> = new Set(['running', 'energized', 'position'])

const told: readonly Told[] = graph.components.flatMap(part => part.variables.flatMap(one => {
  const word = words.get(part.kind)?.get(localOf(one.path))
  return word === undefined ? [] : [{ part: String(part.id), path: String(one.path), unit: one.unit, ref: `${nameOf(part)}.${word.name}`, word }]
}))
const byPath = new Map(told.map(one => [one.path, one])), byRef = new Map(told.map(one => [one.ref, one]))
/** The readings that say nothing while their thermometer is silent: a look tells them as not set. */
const silentAtTimes: ReadonlySet<string> = new Set(graph.components.flatMap(part => (part.semantics?.meaningfulWhile ?? []).flatMap(({ variables }) => variables.map(String))))

// What passes a line of the plant. The plant's own model reads a flow for each pipe and whether each cable has power, and the unit has
// components only for its parts. The plant copies each of them from a reading of a part (sim/physics/plant.ts), in a table that it keeps
// to itself: the tool runs the plant through a few mishaps and takes the reading of a part that was what the line's own was at every
// second read, and that was not the same all the time. The parts a line joins are asked first. A line with none is drawn with no
// reading: nothing is guessed.
type Mishap = readonly (LfrEventId | readonly [control: string, to: number | boolean | undefined])[]
const MISHAPS: readonly Mishap[] = [
  [], ['turbine-trip'], [['PROT.manualTrip', undefined]], ['grid-lost'], ['all-power-lost'], ['lead-pump-stops'], ['sea-water-lost'], ['top-heater-steam-lost'], ['tube-breaks'],
  [['DMP.positionDemand', 30]], [['FP.feedAutomatic', false], ['FP.feedDemand', 60]], [['OX.dosersAutomatic', false], ['OX.doserDemand', 100]], ['argon-lost'],
  ['feed-valve-sticks'], ['safety-valve-sticks'], ['all-lead-pumps-stop'], ['dampers-fall-shut'], [['SG1.isolate', true]], [['TG.loadDemand', 30]],
]
const EVERY = 2, LONG = 40, BEFORE = 4
type Runs = (path: string) => readonly unknown[]
const runsOf = (paths: readonly string[]): Runs => {
  const seen = new Map(paths.map(path => [path, [] as unknown[]])), now = () => '2026-01-01T00:00:00.000Z' as never
  for (const mishap of MISHAPS) {
    const unit = startUnit({ id: ID, sceneId: ID as never, start: 'full-power' }), { runtime } = unit.instance, asks = (path: string) => runtime.readVariable(path as never)
    for (let second = 0; second < LONG; second += EVERY) {
      // One step of a mishap at a time: what a step may order can hang on the step before.
      const one = mishap[(second - BEFORE) / EVERY]
      if (one !== undefined) for (const { path, value } of typeof one === 'string' ? eventOrders(asks, one, 'the tool') : controlOrders(asks, one[0], one[1])) runtime.writeCommand({ type: 'setVariable', path, value })
      unit.advance(EVERY * 1_000, now)
      for (const [path, list] of seen) list.push(runtime.readVariable(path as never))
    }
    const halt = unit.halt()
    if (halt !== undefined) throw new Error(`The unit stood still while its lines were read: ${halt.why}`)
  }
  return path => seen.get(path) ?? []
}
const ofLines = (): ReadonlyMap<string, Said | string> => {
  const own = graph.links.flatMap(link => link.variables.map(one => ({ path: String(one.path), unit: one.unit, ends: [link.fromComponentIndex, link.toComponentIndex].map(index => String(graph.components[index]!.id)) })))
  const runs = runsOf([...own.map(({ path }) => path), ...told.map(({ path }) => path)])
  return new Map(own.map(({ path, unit, ends }): [string, Said | string] => {
    const line = runs(path), asked = [...ends.flatMap(end => told.filter(one => one.part === end)), ...told.filter(one => !ends.includes(one.part))]
    if (line.every(x => x === line[0])) return [path, 'of a line: it was the same all the time the plant was run, and so nothing shows which reading it is']
    const same = asked.find(one => one.unit === unit && runs(one.path).every((x, i) => x === line[i]))
    if (same !== undefined) return [path, { ref: same.ref, ...(unit === 'boolean' ? { turns: {} } : {}) }]
    // A cable has power while a part's reading says so: yes itself, or more than nothing.
    const more = unit !== 'boolean' ? undefined : asked.find(one => one.unit !== 'boolean' && runs(one.path).every((x, i) => typeof x === 'number' && x > 0 === line[i]))
    return [path, more === undefined ? 'of a line: no reading of a part was the same all the time' : { ref: more.ref, turns: { 'off to': 0, 'on from': 0 } }]
  }))
}

// The view has no field for decimals: a unit of its table has its own (core/observation/model.ts: unitDecimals), whole ones for MW and
// kg/s, and a number in any other unit is written with three figures that count.
/** Heat in megawatts says that it is heat, as a plant writes it beside its electric megawatts: "140 MWt" at power and "0.533 MWt" after
 *  a trip, where whole megawatts read "1 MW" or "0 MW" for the decay heat. Feedwater and steam in kg/s stay whole until a reading can
 *  say its decimals: asked of the move's session on 28 December 2026. */
const HEAT = 'MWt'

const binder = () => {
  const said = new Map<string, Said | string>(ofLines())
  /** The state of a part, `<part>.state` to a display of today: its one reading that says whether it runs, has power or is open. */
  for (const part of graph.components) {
    const states = part.semantics.aspects.filter(one => SWITCHING.has(one.aspect) && one.state !== undefined)
    if (states.length === 0) continue
    if (states.length > 1 || part.semantics.embedded.length > 0) throw new Error(`${part.id} has more than one state that is one word, and the tool knows how to say one`)
    const { aspect, state, command, travel } = states[0]!, reading = byPath.get(String(state!.path))
    if (command !== undefined && travel !== undefined) throw new Error(`${part.id} may not follow what is ordered of it, and the tool does not say that yet (views/display/readings.ts: ordered)`)
    if (reading === undefined) { said.set(`${part.id}.state`, 'its state is a reading that no look tells'); continue }
    const whole = reading.unit === 'percent' ? 100 : 1
    const turns: Turns = reading.unit === 'boolean' ? {} : aspect === 'position' ? { 'off to': SHUT * whole, 'on from': OPEN * whole } : { 'off to': 0, 'on from': 0 }
    said.set(`${part.id}.state`, { ref: reading.ref, turns })
  }

  /** What was looked for and is not there, with why, and in how many displays. */
  const lacking = new Map<string, { readonly why: string; readonly in: Set<string> }>()
  const find = (ref: string, display: string): Said | undefined => {
    const path = pathOf(ref), own = byPath.get(path), has = own === undefined ? said.get(path) : { ref: own.ref }
    if (typeof has === 'object') return has
    const why = has ?? 'nothing in the plant has it: it is of the unit as a whole', all = lacking.get(path) ?? { why, in: new Set<string>() }
    all.in.add(display); lacking.set(path, all)
    return undefined
  }
  /** As the variable tells it. A look tells kelvin, and the view takes 273.15 off a temperature in degrees Celsius; how far two
   *  temperatures are apart is told as it is (unit dK), and is drawn as a difference, which the view leaves as it is. */
  const asTold = <T extends { readonly quantity: Binding['quantity']; readonly unit: string }>(one: T, found: Said): T => {
    if (found.turns !== undefined || found.share !== undefined) return one
    const { word, path } = byRef.get(found.ref)!
    if (word.unit === 'dK') return one.unit === 'degC' ? { ...one, quantity: 'temperature-difference' } : fails(`${path} is a difference in degrees, and today's display reads it in ${one.unit}`)
    if (word.unit === 'K' && !(one.unit === 'degC' && one.quantity === 'temperature')) return fails(`${path} is told in kelvin, and today's display reads it as ${one.quantity} in ${one.unit}`)
    return one.quantity === 'thermal-power' && one.unit === 'MW' ? { ...one, unit: HEAT } : one
  }
  const fails = (why: string): never => { throw new Error(why) }
  return {
    lacking,
    /** The bindings of a part or a line in a drawing. */
    bindings: (display: string, all: readonly Binding[]): readonly Binding[] => all.flatMap(({ series: _series, commanded: _commanded, while: flag, ...binding }) => {
      const found = find(binding.ref, display), on = flag === undefined ? undefined : find(flag, display)
      if (found === undefined || (flag !== undefined && on === undefined)) return []
      return [{ ...asTold(binding, found), ...found, ...(on === undefined ? {} : { while: on.ref }) } as Binding]
    }),
    row: (display: string, value: VignetteValue, traced: boolean): readonly Row[] => {
      const found = find(value.ref, display)
      if (found === undefined) return []
      const truth = value.valueType === 'boolean' && found.turns === undefined, states = value.states?.map(state => (truth ? { ...state, value: state.value === 'true' ? 'on' : state.value === 'false' ? 'off' : state.value } : state))
      const limits = value.thresholds.map(limit => ({ at: limit.value, says: `${limit.effect} ${limit.direction}` }))
      return [{
        label: value.label.replace(/^Unit · /, ''), ...asTold({ quantity: value.quantity, unit: value.unit }, found), ...found, ...(truth ? { turns: {} } : {}),
        ...(states === undefined ? {} : { states }), ...(value.decades === true ? { decades: true as const } : {}), ...(traced ? { traced: true as const } : {}), ...(limits.length === 0 ? {} : { limits }),
      }]
    },
  }
}

// ---- One reading of a variable in a display -----------------------------------------------------------------------------------------------

// A display holds one reading under each name (views/display/readings.ts: bindingsOf keeps one for each). Today's picture reads
// some variables in two ways: how far a valve is open as a number and as the word for it, the speed of a pump as a number and as
// whether it runs, the output of a generator as a number and as whether its cable has power. So one way keeps the variable's name,
// the one the drawing needs most: first how far a box is open, then whether a box runs or has power, then a number of a box or a
// row, and last what a line reads. What reads the variable another way gets a name of its own and says the variable under `variable`.
type Read = Pick<Binding, 'ref' | 'unit' | 'quantity'> & ReadAs
export type Second = { readonly display: string; readonly ref: string; readonly what: string }
/** The name of a second way to read a variable: no variable has it, and it says how the reading differs. */
const secondName = (ref: string, { turns, share }: Read, nth: number): string => `${ref} ${turns !== undefined ? 'in words' : share !== undefined ? 'as a share' : 'as a number'}${nth === 0 ? '' : ` ${nth + 1}`}`
/** How the view reads a variable (views/display/readings.ts: drawnAs). */
const wayOf = ({ unit, quantity, turns, share }: Read): string => JSON.stringify([turns ?? null, share ?? null, unit === 'degC' && quantity === 'temperature'])
const STATES: ReadonlySet<string> = new Set(['running', 'conducting', 'stopped'])
const inOneWay = (display: string, drawn: Drawn | undefined, rows: readonly Row[], second: Second[]): { readonly drawing: Drawn | undefined; readonly values: readonly Row[] } => {
  const stays = new Map<string, { readonly rank: number; readonly way: string }>()
  const see = (one: Read, rank: number): void => { const has = stays.get(one.ref); if (has === undefined || rank < has.rank) stays.set(one.ref, { rank, way: wayOf(one) }) }
  const rankOf = ({ role }: Binding): number => (role === 'position' ? 0 : STATES.has(role) ? 1 : 2)
  for (const node of drawn?.nodes ?? []) for (const binding of [...node.bindings, ...(node.stop?.far.flatMap(far => far.bindings) ?? [])]) see(binding, rankOf(binding))
  for (const row of rows) see(row, 2)
  for (const edge of drawn?.edges ?? []) for (const binding of edge.bindings) see(binding, 3)
  const others = new Map<string, string[]>()
  const kept = <T extends Read>(all: readonly T[], what: (one: T) => string): T[] => all.map(one => {
    const way = wayOf(one)
    if (stays.get(one.ref)!.way === way) return one
    const ways = others.get(one.ref) ?? [], nth = ways.includes(way) ? ways.indexOf(way) : ways.length
    if (nth === ways.length) others.set(one.ref, [...ways, way])
    second.push({ display, ref: one.ref, what: what(one) })
    return { ...one, ref: secondName(one.ref, one, nth), variable: one.ref }
  })
  return {
    values: kept(rows, row => `the row "${row.label}"`),
    drawing: drawn && {
      ...drawn,
      nodes: drawn.nodes.map(({ stop, ...node }) => ({
        ...node, bindings: kept(node.bindings, binding => `${binding.role} of the box ${node.id}`),
        ...(stop === undefined ? {} : { stop: { ...stop, far: stop.far.map(far => ({ ...far, bindings: kept(far.bindings, binding => `${binding.role} of ${far.id} beyond the drawing`) })) } }),
      })) as Drawn['nodes'],
      edges: drawn.edges.map(edge => ({ ...edge, bindings: kept(edge.bindings, binding => `${binding.role} of the line ${edge.id}`) })),
    },
  }
}

// ---- What the overviews say more than today's picture ----------------------------------------------------------------------------------------

type Node = Drawn['nodes'][number]
type Placed = Drawn['layout']['nodes'][number]
/** A pair of lead pumps is one box, and the drawing writes only how many of a pair run. How fast each turns is written over their symbol,
 *  where the picture has room: an item of its own that draws nothing and has no name. No variable tells the mean of the two. */
const speedsOf = (drawn: Drawn, { id, x, y, width, members = [] }: Placed): { readonly node: Node; readonly place: Placed } | undefined => {
  const speeds = members.flatMap(member => drawn.nodes.find(node => node.id === member)?.bindings.filter(({ ref, role }) => role === 'value' && /^lp\d\.speed$/.test(ref)) ?? [])
  if (speeds.length === 0) return undefined
  const pumps = speeds.map(({ ref }) => ref.replace(/^lp(\d)\..*$/, '$1')), bindings = speeds.map((binding, i) => ({ ...binding, word: `Pump ${pumps[i]}` }))
  const wide = Math.max(...bindings.map(({ word }) => textWidth(`${word} 1000 rpm`, 'reading'))) / GRID_PX, high = speeds.length * FLOW_TEXT.reading.line / GRID_PX
  const box = { x: x + width / 2 - wide / 2, y: y - high, width: wide, height: high }
  return {
    node: { id: `${id}-SPEED`, class: 'junction', label: `Speed of lead pumps ${pumps.join(' and ')}`, shortLabel: '', bindings } as Node,
    place: { id: `${id}-SPEED`, ...box, ports: {}, text: { ...box, lines: speeds.length + 1, side: 'top' } },
  }
}
/** The pixels of one step of a layout's grid (features/displays/topology/flow-sizing.ts: GRID). */
const GRID_PX = 24
/** The steam generators of a pair that are isolated are named in the box of the pair, and one in service is not. The drawing writes one
 *  state and two readings of an item at most: the first of the pair is its state, the second a reading before the temperature. */
const isolatedIn = (node: Node): Node => {
  const [first, second] = node.bindings.flatMap(({ ref }) => /^(sg\d)\.heat$/.exec(ref)?.[1] ?? [])
  if (first === undefined || second === undefined) return node
  const says = (unit: string, role: 'conducting' | 'value') =>
    ({ role, ref: `${unit}.isolated`, quantity: 'state', unit: '', turns: {}, states: [{ value: 'on', label: `SG ${unit.slice(2)} ISOLATED`, active: true }, { value: 'off', label: '' }] }) as Binding
  for (const unit of [first, second]) if (!byRef.has(`${unit}.isolated`)) throw new Error(`No reading says whether ${unit} is isolated`)
  return { ...node, bindings: [says(first, 'conducting'), says(second, 'value'), ...node.bindings] } as Node
}
const saidMore = (drawn: Drawn): Drawn => {
  const speeds = drawn.layout.nodes.flatMap(placed => speedsOf(drawn, placed) ?? []), nodes = drawn.nodes.map(isolatedIn), changed = new Set(nodes.filter((node, i) => node !== drawn.nodes[i]).map(({ id }) => id))
  const roomier = (placed: Placed): Placed => (placed.text === undefined || !changed.has(placed.id) ? placed
    : { ...placed, text: { ...placed.text, width: Math.max(placed.text.width, textWidth('SG 8 ISOLATED', 'vesselReading') / GRID_PX), height: placed.text.height + (FLOW_TEXT.word.line + FLOW_TEXT.vesselReading.line) / GRID_PX, lines: placed.text.lines + 2 } })
  return { ...drawn, nodes: [...nodes, ...speeds.map(({ node }) => node)], layout: { ...drawn.layout, nodes: [...drawn.layout.nodes.map(roomier), ...speeds.map(({ place }) => place)] } }
}

// ---- The definitions ----------------------------------------------------------------------------------------------------------------------

const plain = <T extends object>(x: T): Data => JSON.parse(JSON.stringify(x)) as Data
const BY = 'engines/lead-plant/tools/write-displays.ts'

const made = async () => {
  const all = await todaysDisplays(), bind = binder(), given = asked('full-power')
  const declared = await declaredRefs(given, told.map(({ path }) => `${ID}#${path}`))
  /** A part that the picture draws inside another (laws/screen.ts: the pools, the rods and the protection in the reactor, the
   *  two steam generators of a pair in the pair, the air in its dampers, the stack in the air cooling) has no box of its own. Its box
   *  reads one of its readings and writes nothing of it, so that an alarm about the part marks the box, as today. */
  const inside = new Map<string, readonly Binding[]>()
  for (const part of graph.components) {
    const id = String(part.id), box = shownAs(id)
    if (box === id) continue
    const reading = told.find(one => one.part === id && !silentAtTimes.has(one.path) && one.unit !== 'boolean' && one.unit !== 'percent' && one.unit !== 'fraction' && declared.has(`${ID}#${one.path}`))
    if (reading === undefined) continue
    const { quantity, unit } = declared.get(`${ID}#${reading.path}`)!.observable
    inside.set(box, [...inside.get(box) ?? [], ...bind.bindings('', [{ role: 'available', ref: `${ID}#${reading.path}`, quantity, unit } as Binding])])
  }
  const element = (id: string | undefined): { readonly element?: string } => (id === undefined ? {} : { element: nameOf(parts.get(id) ?? fails(`${id} is drawn and is no part of the plant`)) })
  const fails = (why: string): never => { throw new Error(why) }

  const drawnOf = (name: string, { drawing }: Today): Drawn | undefined => drawing && {
    rows: drawing.rows, layout: drawing.layout,
    // What is pressed is a part of the plant, by the name of its component.
    nodes: drawing.nodes.map(({ stop, element: pressed, ...node }) => {
      const own = bind.bindings(name, node.bindings), read = new Set(own.map(({ ref }) => partOf(ref)))
      return {
        ...node, bindings: [...own, ...(inside.get(node.id) ?? []).filter(({ ref }) => !read.has(partOf(ref)))], ...element(pressed),
        ...(stop === undefined ? {} : { stop: { ...stop, far: stop.far.map(far => ({ ...far, ...element(far.element), bindings: bind.bindings(name, far.bindings) })) } }),
      }
    }) as Drawn['nodes'],
    edges: drawing.edges.map(edge => ({ ...edge, bindings: bind.bindings(name, edge.bindings) })),
  }
  /** The variable by which a list is chosen: the unit's part tells it, as yes or no. */
  const whenOf = (path: string): string => { const one = byPath.get(path); return one?.unit === 'boolean' ? one.ref : fails(`${path} chooses what the overview writes, and no part tells it as yes or no`) }
  const second: Second[] = []
  const definitionOf = (today: Today): Definition => {
    const drawn = drawnOf(today.name, today)
    const rowsOf = ({ values, traced }: Pick<Today, 'values' | 'traced'>, digits: Digits = {}): readonly Row[] => values.flatMap(value => {
      const decimals = digits[pathOf(value.ref)]
      return bind.row(today.name, value, traced.includes(value.ref)).map(row => (decimals === undefined ? row : { ...row, decimals }))
    })
    const byWay = (today.ways ?? []).map(({ values, traced, when, digits, ...way }) => ({ way: { ...(when === undefined ? {} : { when: whenOf(when) }), ...way }, rows: rowsOf({ values, traced }, digits) }))
    const { drawing, values: all } = inOneWay(today.name, drawn !== undefined && today.part === undefined ? saidMore(drawn) : drawn, [...rowsOf(today), ...byWay.flatMap(({ rows }) => rows)], second)
    let from = 0
    const next = (rows: readonly Row[]): readonly Row[] => all.slice(from, from += rows.length)
    const values = next(rowsOf(today)), ways: readonly Way[] = byWay.map(({ way, rows }) => ({ ...way, values: next(rows) }))
    return {
      form, name: `${SHELF}/${today.name}`, of: 'tools/display', means: today.means,
      properties: {
        ...(drawing === undefined ? {} : { drawing: { means: `The drawing, written by the tool ${BY}.`, is: plain(drawing) } }),
        ...(values.length === 0 ? {} : { values: { means: 'The values it writes, written by the same tool.', is: { list: plain(values) } } }),
        ...(ways.length === 0 ? {} : { ways: { means: 'The values it writes for each way the unit stands, written by the same tool.', is: { list: plain(ways) } } }),
      },
      parameters: { label: { means: 'What it is called where it is shown.', is: today.label }, shown: { means: 'The plant it shows.', sort: 'name', is: '../plant' } },
    }
  }

  const displays = all.filter(one => one.refused === undefined).map(definitionOf)
  const empty = displays.filter(one => one.properties!.drawing === undefined && one.properties!.values === undefined && one.properties!.ways === undefined), kept = displays.filter(one => !empty.includes(one))
  /** The parts a display is of: its own, and those that the picture draws in its box and that have no display of their own. */
  const own = new Set(kept.map(one => one.name!.slice(SHELF.length + 1))), about = new Map<string, string[]>()
  for (const part of graph.components) { const at = own.has(nameOf(part)) ? nameOf(part) : nameOf({ id: shownAs(String(part.id)) as typeof part.id }); about.set(at, [...about.get(at) ?? [], nameOf(part)]) }
  const aboutOf = (name: string): { readonly about?: readonly string[] } => { const its = about.get(name); return its === undefined ? {} : { about: its.map(part => `../plant/${part}`) } }
  const shelf: Definition = {
    form, name: SHELF, of: 'tools/shelf', means: 'The displays of a lead-cooled unit. It is put into the unit, beside its plant.',
    properties: { offers: { means: `What it offers, written by the tool ${BY}.`, is: { list: plain(kept.map(one => ({ of: one.name!, label: (one.parameters!.label as { is: string }).is, ...aboutOf(one.name!.slice(SHELF.length + 1)) }))) } } },
    parameters: { label: { means: 'What it is called where it is shown.', is: 'Displays' } },
  }
  return { all, kept, empty, shelf, lacking: [...bind.lacking], second }
}

const { all, kept, empty, shelf, lacking, second } = await made()
/** The displays of the unit and the shelf that offers them, the shelf last. */
export const definitions: readonly Definition[] = [...kept, shelf]
/** What today's displays read and no variable of the plant tells, by its name in the plant's own model, with why and in which displays. */
export const lacks: readonly { readonly path: string; readonly why: string; readonly in: readonly string[] }[] = lacking.map(([path, one]) => ({ path, why: one.why, in: [...one.in] }))
/** What today's displays read in a second way of a variable that the same display reads already, and that has a name of its own
 *  for it: in which display, of which variable, and what it is (a row by its label, a box or a line by its name and what the reading is for). */
export const secondWays: readonly Second[] = second
/** Deep in a drawing nobody reads the steps. */
export const written = (one: Definition): string => `${writtenAsText(one).replace(/^ {6,}/gm, '      ')}\n`
export const fileOf = (one: Definition): string => join(FOLDER, `${one.name}.json`)
export const faultsOf = (these: readonly Definition[]): readonly string[] => {
  const { units } = read([COMMON]).words
  return these.flatMap(one => [...checkDefinition(one).faults ?? [], ...unitFaults(units, one)].map(fault => `${one.name}: ${fault.in}: ${fault.why}`))
}

if (import.meta.main) {
  const faults = faultsOf(definitions)
  if (faults.length > 0) { console.error(faults.join('\n')); process.exit(1) }
  await rm(join(FOLDER, SHELF), { recursive: true, force: true })
  let characters = 0
  for (const one of definitions) { const file = fileOf(one), text = written(one); await mkdir(dirname(file), { recursive: true }); await Bun.write(file, text); characters += text.length }
  const drawn = kept.filter(one => one.properties!.drawing !== undefined).length
  console.log(`${all.length} displays today; ${kept.length} written, ${drawn} of them with a drawing; ${characters} characters`)
  for (const { name, refused } of all) if (refused !== undefined) console.log(`not written: ${name}: ${refused}`)
  for (const one of empty) console.log(`not written: ${one.name}: nothing it shows has a variable`)
  const whole = new Set(lacks.flatMap(one => one.in))
  console.log(`${kept.filter(one => !whole.has(one.name!.slice(SHELF.length + 1))).length} have all that today's have. ${lacks.length} readings have no variable:`)
  for (const one of lacks) console.log(`  ${one.path}: ${one.why} (${one.in.length}: ${one.in.slice(0, 3).join(', ')})`)
  const sorts = new Map<string, number>()
  for (const { ref, what } of secondWays) { const sort = `${what.replace(/ [A-Z][A-Z0-9-]*( |$)/, ' … ').replace(/"[^"]*"/, '…').trim()} reads ${ref.replace(/^[a-z]+?[a-d1-8]?\./, '….')}`; sorts.set(sort, (sorts.get(sort) ?? 0) + 1) }
  console.log(`${secondWays.length} readings are a second way of a variable that their display reads already, each under a name of its own:`)
  for (const [sort, times] of sorts) console.log(`  ${times} × ${sort}`)
}
