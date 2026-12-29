// The grid: the engine that works out the flows, the frequency and the automatic controls of a transmission grid. The law is today's,
// imported as it is (law.ts). This file finds the components, lets the law go on, and gives what changed as variables of buses, lines,
// generating units, loads, links and neighbours. The law holds what it computes on while the session runs; "carried" is all of that, packed.
import type { CarriedOut, Computed, Data, EngineCode, Named, Read, Refusal, Requested } from '@leitbild/scenario'
import { dispatchGridFromLiveIslands } from '../../plugins/electric-grid/runtime/dispatch.ts'
import { alarmOrders, carryOutOn, orderOf, type Ordered, stageOrder } from './actions.ts'
import { alarmsTold, LIST, type Low, lowAfter } from './alarms.ts'
import { begin, copied, definitionOf, type Grid, hourAt, packed, STEP, type Started, step, stepsAt, unpacked } from './law.ts'
import { assetsOf, inOurWords, STUDIES } from './names.ts'
import { LEAVES_OUT, remedied, screened } from './tells.ts'
import { type Parts, variablesOf } from './variables.ts'

/** So many things that happened at once are told one by one. */
const MOST_NEWS = 8
const refused = (why: string, instead?: string): Refusal => ({ done: false, why, ...(instead === undefined ? {} : { instead }) })
const words = (fault: unknown): string => (fault instanceof Error ? fault.message : String(fault))
const same = (a: Data | undefined, b: Data | undefined): boolean => (a ?? null) === (b ?? null) || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b))

const EARLIER = 'This session was kept by an earlier version of the grid engine and cannot go on: start the scenario anew'
/** What a kept session is of stays as it was: where its definitions have not got what this engine tells, an earlier one kept it. So did it where
 *  the grid itself has actions: today it has none, its studies have them. */
const isOfEarlier = (grid: Grid, parts: Parts, read: Read): boolean => read.component(read.engine)!.actions.length > 0 || [...variablesOf(grid, parts)]
  .some(([name, variables]) => { const sorts = read.component(`${read.engine}/${name}`)?.sorts; return Object.keys(variables).some(variable => sorts?.[variable] === undefined) })

/** What the grid is started on, from its property, its parameters and its bays. */
const startOf = (read: Read): Started => {
  const { properties, parameters } = read.component(read.engine)!, { start, automation } = parameters, { date } = read
  if (typeof start !== 'string' || typeof automation !== 'string') throw new Error('it needs the parameters "start" and "automation"')
  const definition = definitionOf(String(properties.model), start, automation)
  // What is asked for follows the hour of the day. A scenario that says no date has the hour the start of its grid is of.
  const from = Date.parse(date ?? definition.model.demandProfiles.find(({ series }) => series !== null)?.series?.referenceHour ?? '')
  if (Number.isNaN(from)) throw new Error(`the date of the session is ${date}, and no date with an hour, as 2026-01-12T07:00:00Z`)
  return { definition, from, bays: Object.values(baysIn(read, definition.model.connectionPoints.map(({ id }) => id))) }
}
/** The bays in the grid: the bay "unit-1" is the law's point "unit-1-420kv". */
const baysIn = (read: Read, points: readonly string[]): Named<string> => Object.fromEntries(points.flatMap(id => { const name = id.replace(/-\d+kv$/, ''); return read.component(`${read.engine}/${name}`) ? [[name, id]] : [] }))
/** What a bay of the grid is connected with: the bay of a station. */
const stationAt = (read: Read, bay: string): string | undefined => read.component(`${read.engine}/${bay}`)!.connected[0]

export const engine: EngineCode = first => {
  const fullName = (name: string): string => `${first.engine}/${name}`, inside = (name: string): string => (name.startsWith(`${first.engine}/`) ? name.slice(first.engine.length + 1) : name)
  let started: Started, parts: Parts, grid: Grid, said: string
  /** What it went on from, until its first step or order. The flows of the grid taken out of it are worked out once more, and are not
   *  quite those the session has: until then the session's are the right ones, and what is kept is what was kept. */
  let wentOnFrom: Named<Data> | undefined
  const byName = new Map<string, Parts['assets'][number]>()
  let low: Low = { 'lost-at': null, 'lowest-since-loss': null, 'lowest-at': null }
  /** What the session has of each component, as it was last given: only what is otherwise is given again. */
  const has = new Map<string, Named<Data>>()
  const secondOf = (date: string): number => Math.round((Date.parse(date) - started.from) / 100) / 10
  const inWords = (text: string): string => inOurWords(text, parts.nameById)
  /** What is read once, when it starts. What it is called may change. */
  const saidOf = (read: Read): string => { const { start, automation } = read.component(read.engine)!.parameters; return JSON.stringify([start, automation, read.date]) }

  /** The components of the grid must be those of the law's model, each connected as there: the law moves no others. */
  const unfit = (read: Read): string | undefined => {
    const names = new Set(read.moves.map(inside))
    for (const { name, buses } of parts.assets) {
      if (!names.delete(name)) return `${name} is not there: the network it works out is that of its model`
      const { connected } = read.component(fullName(name))!
      if (!buses.every(bus => connected.includes(fullName(bus)))) return `${name} is not connected as it is in its model, with ${buses.join(' and ')}`
    }
    const more = [...names].find(name => /^(buses|lines|generators|loads|links|neighbours)\//.test(name))
    return more && `${more} is not in its model: the network cannot grow while it is worked out`
  }
  try {
    started = startOf(first), said = saidOf(first)
    const assets = assetsOf(started.definition.model), nameById = new Map(assets.map(({ id, name }) => [id, name]))
    parts = { assets, bays: baysIn(first, started.definition.model.connectionPoints.map(({ id }) => id)), nameById, said: text => inOurWords(text, nameById) }
    for (const asset of assets) byName.set(asset.name, asset)
    const wrong = unfit(first)
    if (wrong !== undefined) return refused(wrong)
    const carried = first.component(first.engine)!.variables.carried
    grid = carried ? unpacked(started, carried) : begin(started, first.computedTo)
    if (carried && isOfEarlier(grid, parts, first)) return refused(EARLIER)
    if (carried) wentOnFrom = carried as Named<Data>
    if (carried) for (const name of first.moves) has.set(inside(name), first.component(name)!.variables)
    if (carried) low = { ...low, ...Object.fromEntries(Object.keys(low).map(name => [name, has.get('balance')?.[name] ?? null])) }
  } catch (fault) { return refused(words(fault)) }

  /** What is now otherwise than the session has it. */
  const changed = (now: ReadonlyMap<string, Named<Data>>, keep = true): Named<Named<Data>> => Object.fromEntries([...now].flatMap(([name, variables]) => {
    const before = has.get(name) ?? {}, other = Object.entries(variables).filter(([variable, x]) => !same(x, before[variable]))
    if (other.length === 0) return []
    if (keep) has.set(name, { ...before, ...Object.fromEntries(other) })
    return [[fullName(name), Object.fromEntries(other)]]
  }))
  /** Everything of a grid that the session has otherwise. `from`: the role of the request that is carried out. News of one time is one text. */
  const tellsOf = (on: Grid, read: Read, time: number, lowest: Low, keep = true, from?: string): Pick<Computed, 'variables' | 'takesIn' | 'takesOut'> => {
    const now = new Map(variablesOf(on, parts)), alarms = alarmsTold(on, parts, read, has, secondOf, from), had = has.get('balance') ?? {}
    const opened = [...now].flatMap(([name, { is, called }]) => (name.startsWith('lines/') && is === 'open' && has.get(name)?.is === 'closed' ? [`${called} was opened.`] : [])), all = [...opened, ...alarms.news]
    const news = [...(had['news-at'] === time ? [had.news as string] : []), ...all.slice(0, MOST_NEWS), ...(all.length > MOST_NEWS ? [`And ${all.length - MOST_NEWS} more: the alarms name them.`] : [])].join(' ')
    for (const [name, variables] of alarms.variables) now.set(name, variables)
    now.set('balance', { ...now.get('balance'), ...lowest, ...(all.length === 0 ? {} : { news, 'news-at': time }) })
    const variables = changed(now, keep)
    if (keep) { for (const [name, use] of alarms.comes) has.set(name, use.variables!); for (const name of alarms.goes) has.delete(name) }
    return { variables, takesIn: Object.fromEntries(alarms.comes), takesOut: alarms.goes.map(fullName) }
  }
  /** What the stations give, read from the bays connected with the grid's own. The power they give is above 0. */
  const readStations = (read: Read): void => {
    for (const [name, id] of Object.entries(parts.bays)) {
      const bay = grid.externalConnections.get(id), station = stationAt(read, name), says = station === undefined ? {} : read.component(station)?.variables ?? {}
      if (bay === undefined) continue
      const { maximumSystemExportMw: most, maximumSystemImportMw: least } = bay.definition
      bay.systemPresent = typeof says.power === 'number'
      bay.connected = bay.systemPresent && says.joined === true
      bay.systemActivePowerMw = bay.systemPresent ? Math.max(-least, Math.min(most, says.power as number)) : 0
    }
    // The units of the grid are dispatched once around what the stations give; then its relays begin.
    // One that has said nothing by the first step counts as absent.
    if (!grid.protection.startingDispatchPending) return
    dispatchGridFromLiveIslands(grid, Date.parse(hourAt(started, read.computedTo)))
    grid.protection.startingDispatchPending = false
  }
  /** Nobody but the law says what the components do, and what the grid was started on stays. */
  const changedByOthers = (read: Read): Refusal | undefined => {
    if (saidOf(read) !== said) return refused('the start, the automatic controls and the date of a grid are read when it starts', 'Set "of" of the grid together with its parameters: it then starts anew.')
    const wrong = unfit(read)
    if (wrong !== undefined) return refused(wrong, 'Open a line, stop a unit or shed a load instead.')
    for (const [name, variables] of has) {
      const now = read.component(fullName(name))?.variables ?? {}
      const other = Object.keys(variables).find(variable => !same(variables[variable], now[variable]))
      if (other !== undefined) return refused(`"${other}" of ${name} is worked out, and is not set`, 'Request an action of it: a look says which it has.')
    }
    return undefined
  }

  const compute = (to: number, read: Read): Computed | Refusal => {
    if (to === read.computedTo) {
      const not = changedByOthers(read)
      if (not) return not
    } else {
      const last = stepsAt(to)
      if (last > stepsAt(read.computedTo)) readStations(read)
      for (let at = stepsAt(read.computedTo) + 1; at <= last; at++) step(grid, STEP, hourAt(started, at * STEP)), low = lowAfter(grid, low, at * STEP, secondOf), wentOnFrom = undefined
    }
    // A line has the time that was computed to before: news is written down with the next computing, and so with its own time.
    const balance = fullName('balance'), { news, 'news-at': at } = read.component(balance)!.variables, writes: Computed = to > read.computedTo && at === read.computedTo ? { writes: { [balance]: { news: news! } } } : {}
    if (wentOnFrom) return { ...writes, variables: { [read.engine]: { carried: null } } }
    const tells = tellsOf(grid, read, to, low)
    return { ...writes, ...tells, variables: { ...tells.variables, [read.engine]: { carried: null } } }
  }

  const ordered = (on: Grid, { component, action, with: sent }: Requested): readonly Ordered[] | string => {
    const name = inside(component), asset = byName.get(name)
    if (name === LIST || name.startsWith(`${LIST}/`)) return alarmOrders(on, name, action, sent)
    const order = asset ? orderOf(asset, action, sent) : name === 'islands' ? stageOrder(on, action, sent) : undefined
    return order ? [order] : `it carries out no "${action}" of ${name}`
  }
  const carryOut = async (request: Requested, read: Read): Promise<CarriedOut | Refusal> => {
    try {
      if (inside(request.component) === STUDIES) {
        // A name that was sent is a full one here; the grid's own components are known by what comes after its name.
        const outages = request.with.outages as string[] | undefined, sent = { ...request.with, ...(outages ? { outages: outages.map(inside) } : {}) }
        const tells = request.action === 'leaves out' ? LEAVES_OUT : await (request.action === 'try remedies' ? remedied : screened)(grid, { byName, nameById: parts.nameById }, sent)
        return { done: true, tells }
      }
      // On a copy, which takes the grid's place once all of it is worked out: whatever fails leaves the grid as it was.
      const on = copied(started, grid, read.computedTo), orders = ordered(on, request)
      if (typeof orders === 'string') return refused(orders)
      for (const order of orders) carryOutOn(on, order)
      step(on, 0, hourAt(started, read.computedTo))
      const lowest = lowAfter(on, low, read.computedTo, secondOf), tells = tellsOf(on, read, read.computedTo, lowest, request.tried !== true, request.from)
      if (!request.tried) grid = on, low = lowest, wentOnFrom = undefined
      return { done: true, told: orders[0]!.told, ...tells }
    } catch (fault) { return refused(inWords(words(fault))) }
  }
  return { compute, carryOut, carries: read => ({ [read.engine]: { carried: wentOnFrom ? { ...wentOnFrom, time: read.computedTo } : packed(grid, read.computedTo) } }) }
}
