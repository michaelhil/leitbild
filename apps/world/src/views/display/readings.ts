// What a display reads now: the variables its definition names, taken from what the roles see. Pure, and with no drawing code in it, so the
// page of the session loads none.
// A display names what it shows in a parameter, and is connected with nothing: a role that sees the display and not the plant is told
// nothing of the plant. A display for such a role would need a link for each variable it draws; the overview has well over thirty.
import { type Data, type Definition, type Line, fullName, scenarioOf, timeInWords } from '@leitbild/scenario'
import type { VignetteSection } from '../../features/displays/compose/model.ts'
import type { Observation } from '../../core/observation/model.ts'
import type { Held } from '@leitbild/view'
import { type Priority, rankOf, standingIn } from '../at-a-glance.ts'
import { type Stands, standsOf } from '../stands.ts'

/** How a number or true and false is said as on, off or in between: off up to the one, on from the other. With neither, it is true or false. */
export type Turns = { readonly 'off to'?: number; readonly 'on from'?: number }
/** How a variable is read where it does not stand in the drawing as it is. */
export type ReadAs = {
  /** The variable it reads, where `ref` is a name of its own: a display that reads one variable in two ways, as how far a valve is open
   *  and whether that is open or shut, has two readings, and the second says "ref": "valve.position in words", "variable": "valve.position". */
  readonly variable?: string
  /** How many digits it is written with after the point, from 0 to 6 (decimals.ts); left out, as many as its unit has in the table of the view. */
  readonly decimals?: number
  /** It is on, off or in between. */
  readonly turns?: Turns
  /** It is a share between two ends: how far a group of rods is in. */
  readonly share?: { readonly 'none at': number; readonly 'all at': number }
  /** What is ordered of the same part, and how many seconds it may take to follow before that is said. */
  readonly ordered?: { readonly ref: string; readonly turns: Turns; readonly within: { readonly on: number; readonly off: number } }
  /** A text that says more of it, and beside which of its values it is not written. */
  readonly more?: { readonly ref: string; readonly 'not beside': readonly string[] }
  /** Orders of which one list, when all of it was ordered, should have brought it about. */
  readonly 'should be on after'?: readonly (readonly { readonly ref: string; readonly is: number | boolean }[])[]
}
type Section = Extract<VignetteSection, { kind: 'topology' }>
type Bound<T> = T extends { readonly bindings: readonly (infer B)[] } ? Omit<T, 'bindings'> & { readonly bindings: readonly (B & ReadAs)[] } : T
/** What the property `drawing` of a display holds: what today's drawing code draws, with each `ref` as component.variable. */
export type Drawn = Pick<Section, 'rows' | 'layout'> & { readonly nodes: readonly Bound<Section['nodes'][number]>[]; readonly edges: readonly Bound<Section['edges'][number]>[] }
type Binding = Drawn['nodes'][number]['bindings'][number]
/** A value that a display writes in a row, from its property `values`. `traced`: with how it ran in the last ten minutes, from before the display was opened as far as a log keeps it. */
export type Row = Pick<Binding, 'ref' | 'unit' | 'quantity' | 'states' | 'decades'> & ReadAs & { readonly label: string; readonly traced?: true; readonly limits?: readonly { readonly at: number; readonly says: string }[] }

/** What stands where there is nothing to read. A number that is measured or worked out has no reading, as where its instrument is silent; a person
 *  would read "not set" as something they forgot to set. A state, an hour, or how long something lasts is not set, as in every other view. */
export const nothingAt = ({ quantity, states, turns }: Pick<Binding, 'quantity' | 'states'> & ReadAs): string =>
  (quantity === 'state' || quantity === 'time' || quantity === 'duration' || states !== undefined || turns !== undefined ? 'not set' : 'no reading')

/** The rows that the property `values` of a display holds. */
export const rowsOf = (values: Data | undefined): readonly Row[] => (values as { readonly list?: readonly Row[] } | undefined)?.list ?? []
/** One of the lists of values of a display that follows how its plant stands: `when` names a reading of the plant, true or false, and the
 *  first list whose reading is true is shown; the last names none. `because`: why it is this one, in the words of a person. */
export type Way = { readonly when?: string; readonly label: string; readonly because: string; readonly values: readonly Row[] }
/** What a display writes: one list, or a list for each way its plant can stand. */
export type Values = { readonly rows: readonly Row[]; readonly ways: readonly Way[] }
export const valuesOf = (definition: Pick<Definition, 'properties'> | undefined): Values => {
  const ways = (definition?.properties?.ways?.is as { readonly list?: readonly Way[] } | undefined)?.list ?? []
  // All of them are read all the time, so what is written after a change has its line from before it.
  return { ways, rows: [...rowsOf(definition?.properties?.values?.is), ...ways.flatMap(({ values }) => values)] }
}
/** The list that is shown now. Undefined: it has only one, or what decides it is not told. */
export const wayNow = ({ ways }: Values, shown: string, all: ReadonlyMap<string, Held>): Way | undefined => {
  for (const way of ways) {
    if (way.when === undefined) return way
    const dot = way.when.lastIndexOf('.'), is = all.get(`${shown}/${way.when.slice(0, dot)}`)?.variables?.[way.when.slice(dot + 1)]
    if (typeof is !== 'boolean') return undefined
    if (is) return way
  }
  return undefined
}
/** Since when a display shows the list it shows, as far as it was open: undefined where it showed no other before. Called with each time it is told. */
export const changesOf = (): (way: Way | undefined, time: number) => number | undefined => {
  let was: string | undefined, last = -Infinity, since: number | undefined
  return (way, time) => {
    if (way === undefined) return undefined
    const isOther = was !== undefined && was !== way.label
    // Of time that went back it is not known when it changed.
    if (time < last) { if (isOther || (since !== undefined && since > time)) since = undefined } else if (isOther) since = time
    was = way.label; last = time
    return since
  }
}
/** What a display says over its values: which list it is, and where that changed while it was open, when and why. */
export const saysWay = (way: Way, since: number | undefined, date: string | undefined, now: number): string =>
  `${way.label}.${since === undefined ? '' : ` The values changed at ${timeInWords(since, date, now)}: ${way.because}.`}`
/** The variable that a reading is of. */
const sourceOf = ({ variable, ref }: { readonly ref: string } & ReadAs): string => variable ?? ref

/** Everything a display reads, each reading once. */
export const bindingsOf = (drawn: Drawn | undefined, rows: readonly Row[] = []): readonly (Pick<Binding, 'ref' | 'unit' | 'quantity' | 'states'> & ReadAs)[] => {
  const all = [...(drawn?.nodes ?? []), ...(drawn?.edges ?? [])].flatMap(one => [...one.bindings, ...('stop' in one ? one.stop?.far.flatMap(far => far.bindings as readonly Binding[]) ?? [] : [])])
  const flags = all.flatMap(({ while: flag }) => (flag === undefined ? [] : [{ ref: flag, unit: '', quantity: 'state' as const }]))
  return [...new Map([...flags, ...rows, ...all].map(one => [one.ref, one])).values()]
}
/** Every name of a variable that a display says, also of what is ordered. */
export const namedBy = (drawn: Drawn | undefined, rows: readonly Row[] = []): readonly string[] =>
  [...new Set(bindingsOf(drawn, rows).flatMap(one => [sourceOf(one), ...(one.more === undefined ? [] : [one.more.ref]), ...(one.ordered === undefined ? [] : [one.ordered.ref]), ...(one['should be on after'] ?? []).flat().map(order => order.ref)]))]
/** The component a display shows, by its full name. */
export const shownBy = (display: Held): string => fullName(scenarioOf(display.name) ?? '/', String(display.parameters?.shown ?? '')) ?? display.name

/** The engine of what a display shows, while it stands: every view of a display says it and draws the display pale. */
export const standsIn = (shown: string, all: ReadonlyMap<string, Held>): Stands | undefined => standsOf([shown], all)[0]

export const turned = (x: Data, turns: Turns): 'on' | 'off' | 'between' | null => {
  if (typeof x === 'boolean') return x ? 'on' : 'off'
  if (typeof x !== 'number') return null
  return x <= (turns['off to'] ?? 0) ? 'off' : x >= (turns['on from'] ?? 0) ? 'on' : 'between'
}
/** The scale of units says kelvin; a drawing for people says degrees Celsius. A time of the session is said as the hour it was, with its day where that is another, so a row and
 *  a drawing write the same words, and none of it runs as a line. */
const drawnAs = (x: Data, { unit, quantity, turns, share }: Pick<Binding, 'unit' | 'quantity'> & ReadAs, date: string | undefined, now: number): Observation['value'] => {
  if (quantity === 'time') return typeof x === 'number' ? timeInWords(x, date, now) : null
  if (turns !== undefined) return turned(x, turns)
  if (share !== undefined) return typeof x === 'number' ? Math.min(1, Math.max(0, (x - share['none at']) / (share['all at'] - share['none at']))) : null
  return typeof x === 'number' ? (unit === 'degC' && quantity === 'temperature' ? x - 273.15 : x) : typeof x === 'boolean' || typeof x === 'string' ? x : null
}

/** What whoever draws holds of what it was told before: since when an order is not followed, and how what is traced ran. */
export type Before = { readonly unfollowed: Map<string, { readonly wanted: string; readonly since: number }>; readonly ran: Map<string, readonly { readonly t: number; readonly v: number }[]> }
export const nothingBefore = (): Before => ({ unfollowed: new Map(), ran: new Map() })
/** For so many seconds back it is held, and drawn. */
export const WINDOW = 600
/** Lays under what is held how it ran before, from the lines of logs, the oldest first: read as the display reads it now. */
export const ranBefore = (drawn: Drawn | undefined, rows: readonly Row[], shown: string, lines: readonly Line[], before: Before): void => {
  const written = new Map<string, Line[]>()
  for (const line of lines) { const its = written.get(line.component); if (its === undefined) written.set(line.component, [line]); else its.push(line) }
  for (const binding of bindingsOf(drawn, rows)) {
    const source = sourceOf(binding), dot = source.lastIndexOf('.'), variable = source.slice(dot + 1), had = before.ran.get(binding.ref) ?? [], first = had[0]?.t ?? Infinity
    const points = (written.get(`${shown}/${source.slice(0, dot)}`) ?? []).flatMap(({ time, variables }) => {
      const v = drawnAs(variables?.[variable] ?? null, binding, undefined, time)
      return typeof v === 'number' && time < first ? [{ t: time, v }] : []
    })
    if (points.length > 0) before.ran.set(binding.ref, [...points, ...had])
  }
}

/** The highest priority of the alarms that stand, by the full name of the component each is about. */
const alarmed = (all: ReadonlyMap<string, Held>): ReadonlyMap<string, Priority> => {
  const worst = new Map<string, Priority>()
  for (const { about, priority } of standingIn(all)) if (about !== undefined && rankOf(priority) > rankOf(worst.get(about))) worst.set(about, priority)
  return worst
}

/** What the display reads, as today's drawing code takes it. What no role sees is not set, as what its engine did not set. While the engine
 *  stands the last values stay, and no line runs on. `date`: the day the scenario says, for a time; without one it is counted from the start. */
export const readingsOf = (drawn: Drawn | undefined, rows: readonly Row[], shown: string, all: ReadonlyMap<string, Held>, time: number, before: Before = nothingBefore(), date?: string): readonly Observation[] => {
  const at = new Date(time * 1000).toISOString(), alarms = alarmed(all), stands = standsIn(shown, all) !== undefined
  const read = (ref: string): Data => { const dot = ref.lastIndexOf('.'); return all.get(`${shown}/${ref.slice(0, dot)}`)?.variables?.[ref.slice(dot + 1)] ?? null }
  /** The order that the part does not follow, in the words of its drawing. */
  const unfollowed = ({ ref, states, ordered, 'should be on after': lists }: Pick<Binding, 'ref' | 'states'> & ReadAs, now: Observation['value']): string | undefined => {
    if (now === null) return undefined
    if (lists !== undefined) return now === 'off' && lists.some(list => list.every(one => read(one.ref) === one.is)) ? 'CMD trip' : undefined
    if (ordered === undefined) return undefined
    const order = read(ordered.ref), wanted = turned(order, ordered.turns)
    if (wanted === null || wanted === now) { before.unfollowed.delete(ref); return undefined }
    const has = before.unfollowed.get(ref), since = has?.wanted === String(order) && has.since <= time ? has.since : time
    before.unfollowed.set(ref, { wanted: String(order), since })
    if (time - since <= ordered.within[wanted === 'off' ? 'off' : 'on']) return undefined
    return `CMD ${wanted === 'between' ? `${Math.round(100 * Number(order))} %` : states?.find(state => state.value === wanted)?.label ?? wanted}`
  }
  return bindingsOf(drawn, rows).map(binding => {
    const { ref } = binding, source = sourceOf(binding), value = drawnAs(read(source), binding, date, time), { more } = binding, says = more === undefined || value === null || more['not beside'].includes(String(value)) ? null : read(more.ref)
    const why = unfollowed(binding, value) ?? (typeof says === 'string' ? says : undefined)
    if (typeof value === 'number' && !stands) {
      const had = before.ran.get(ref) ?? [], last = had.at(-1)
      // Of time that went back nothing is held: it ran another way.
      if (last === undefined || time > last.t) before.ran.set(ref, [...had.filter(point => point.t >= time - WINDOW), { t: time, v: value }])
      else if (time < last.t) before.ran.set(ref, [{ t: time, v: value }])
    }
    return { ref, at, clock: 'simulation', value, quality: value === null ? 'bad' : 'good', priority: alarms.get(`${shown}/${source.slice(0, source.lastIndexOf('.'))}`) ?? 'none', ...(why === undefined ? {} : { why }) }
  })
}
