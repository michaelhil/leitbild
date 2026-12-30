// The monitor: the engine that follows the day outside. It reads each feed by the day and hour outside, and what a feed gave are
// reports, components it takes into itself and out again. A reading is waited for by nobody: it is begun in one computing, and what
// it gave is written in the first one after it came. So a kept monitor has lost nothing but a reading under way, and reads again.
// The time of the session and the day outside are two: every hour in the variables here is a day and hour outside, and the time of the
// session says only when the engine may look. So the same session run twice differs where the day outside does, and whoever goes on from
// what was kept has the reports of then until each feed is read again.

import type { Computed, Data, EngineCode, Named, Read, Refusal, Use } from '@leitbild/scenario'
import { type Gave, type Outside, overTheNet } from './outside.ts'
import { boundsOf, type Bounds, earlierIn, type Feed, feedOf, type Report, reportsIn } from './reports.ts'
import { searched } from './search.ts'

/** How many feeds one monitor reads, how many areas it looks for reports in, and how many reports it holds, at most. */
export const FEEDS = 40, AREAS = 40, REPORTS = 10_000

/** What a computing makes, put together feed by feed. */
type Made = { readonly variables: { [name: string]: Named<Data> }; readonly takesIn: { [name: string]: Use }; readonly takesOut: string[] }
/** `source`: what is read, as the variable of the feed says it. */
type Reading = { readonly source: string; gave?: Gave }
/** What lies in the monitor's care now. `reports`: the full names of the reports in it, by the full name of their feed. */
type Now = { readonly feeds: ReadonlyMap<string, Feed>; readonly areas: readonly Bounds[]; readonly reports: ReadonlyMap<string, readonly string[]> }

const iso = (time: number): string => new Date(time).toISOString()
const msOf = (time: Data | undefined): number => (typeof time === 'string' ? Date.parse(time) : 0)

/** What the reports of a feed are read from, and what of it is held: where any of it is set otherwise, they are read anew. */
const markOf = ({ reads, most }: Feed, areas: readonly Bounds[]): string => `${reads}, at most ${most}${areas.length === 0 ? '' : `, in ${JSON.stringify(areas)}`}`

const nowIn = (read: Read): Now | Refusal => {
  const feeds = new Map<string, Feed>(), areas: Bounds[] = [], reports = new Map<string, string[]>(), wrong: string[] = []
  const inside = new Set(read.component(read.engine)!.contains)
  for (const name of read.moves) {
    const here = read.component(name)!, { feed } = here.parameters
    if (here.ofs.includes('monitor/report')) {
      if (inside.has(name) && typeof feed === 'string') reports.set(feed, [...reports.get(feed) ?? [], name])
      continue
    }
    const is = here.ofs.includes('monitor/feed') ? feedOf(here) : boundsOf(here)
    if (typeof is === 'string') wrong.push(`${name}: ${is}`)
    else if ('source' in is) feeds.set(name, is)
    else areas.push(is)
  }
  if (feeds.size > FEEDS) wrong.push(`a monitor reads at most ${FEEDS} feeds, and here are ${feeds.size}`)
  if (areas.length > AREAS) wrong.push(`a monitor looks in at most ${AREAS} areas, and here are ${areas.length}`)
  return wrong.length > 0 ? { done: false, why: wrong.join('; '), instead: 'Look at the definition of the component: it says what each sort of source needs. Send it whole.' } : { feeds, areas, reports }
}

export type { Outside }
export const monitorOver = (outside: Outside): EngineCode => started => {
  /** What is being read now, by the full name of the feed. It is no part of the session: whoever goes on from what was kept reads anew. */
  const readings = new Map<string, Reading>()
  /** Worked out from what the components say, and again when the session has changed them. */
  let known: { readonly names: readonly string[]; readonly now: Now } | undefined
  const now = (read: Read, anew: boolean): Now | Refusal => {
    if (!anew && known?.names === read.moves) return known.now
    const found = nowIn(read)
    if (!('done' in found)) known = { names: read.moves, now: found }
    return found
  }
  const first = now(started, true)
  if ('done' in first) return first
  /** The reports that came from a feed, and those that were there when the engine began: only a reading adds to them. */
  const isReport = (read: Read, name: string): boolean => read.component(name)!.ofs.includes('monitor/report')
  let came = new Set(started.moves.filter(name => isReport(started, name)))

  const begin = (name: string, { source: { adapter }, address, least }: Feed, source: string): void => {
    const reading: Reading = { source }, gives = (gave: Gave): void => { reading.gave = gave }
    readings.set(name, reading)
    // One picture, film or sound is named and not read: a view fetches it when somebody looks at it.
    if (adapter === 'media') gives({ at: outside.now(), 'not before': outside.now(), text: '' })
    else void outside.read(address, least).then(gives)
  }

  return {
    compute: (to, read) => {
      const passes = to > read.computedTo, found = now(read, !passes)
      if ('done' in found) return found
      const byHand = passes ? undefined : read.moves.find(name => isReport(read, name) && !came.has(name))
      if (byHand !== undefined) return { done: false, why: `${byHand} came from no feed: a report is what a source said`, instead: 'Take in a feed that gives it, or a component of another definition.' }
      const { feeds, areas, reports } = found, time = outside.now(), made: Made = { variables: {}, takesIn: {}, takesOut: [] }
      const holds = new Map([...reports].map(([feed, names]) => [feed, names.length]))

      /** A report that is there already is told anew: what its source no longer says is not set any more, but for what was measured before, from `since` on. */
      const put = (feed: string, part: string, full: string | undefined, { of, variables }: Report, since: number): void => {
        const here = full === undefined ? undefined : read.component(full)
        if (here?.ofs[0] === of) {
          const unset = Object.fromEntries(Object.keys(here.variables).map(variable => [variable, null]))
          // A session kept before there was such a variable goes on without it.
          const earlier = here.sorts.earlier === undefined ? undefined : earlierIn(here.variables, variables, since)
          made.variables[full!] = { ...unset, ...variables, ...(earlier === undefined ? {} : { earlier }) }
          return
        }
        if (full !== undefined) made.takesOut.push(full)
        made.takesIn[part] = { of, parameters: { feed }, variables }
      }
      /** What a reading gave: the variables of the feed, and its reports, of which `has` are there already. */
      const cameFrom = (name: string, feed: Feed, gave: Gave, has: readonly string[]): Named<Data> => {
        const when = { 'next at': iso(Math.max(gave['not before'], gave.at + feed.every * 1000)), 'not before': iso(gave['not before']) }
        const others = [...holds].reduce((sum, [each, count]) => sum + (each === name ? 0 : count), 0)
        try {
          if ('why' in gave) throw new Error(gave.why)
          const { gave: count, reports: all } = reportsIn(name, feed, gave.text, gave.at, areas, Math.min(feed.most, REPORTS - others))
          const old = new Map(has.map(full => [full.slice(read.engine.length + 1), full]))
          for (const [part, full] of old) if (!all.has(part)) made.takesOut.push(full)
          for (const [part, report] of all) put(name, part, old.get(part), report, gave.at - feed.source.retentionHours * 3_600_000)
          holds.set(name, all.size)
          return { ...when, does: 'has read', why: null, 'read at': iso(gave.at), gave: count }
        } catch (failure) { return { ...when, does: 'cannot read', why: failure instanceof Error ? failure.message : String(failure) } }
      }

      // The reports of a feed that was taken out go with it.
      for (const [feed, names] of reports) if (!feeds.has(feed)) made.takesOut.push(...names), holds.delete(feed)
      for (const name of readings.keys()) if (!feeds.has(name)) readings.delete(name)

      for (const [name, feed] of feeds) {
        const { variables } = read.component(name)!, { on, source: { retentionHours } } = feed, source = markOf(feed, areas)
        const other = typeof variables.source === 'string' && variables.source !== source, old = passes && time > msOf(variables['read at']) + retentionHours * 3_600_000
        let own: Named<Data> = other ? { why: null, 'read at': null, 'next at': null, 'not before': null, gave: null } : {}, has = reports.get(name) ?? []
        if (other || old) made.takesOut.push(...has), has = [], holds.set(name, 0)
        if (!on || readings.get(name)?.source !== source) readings.delete(name)
        const gave = readings.get(name)?.gave
        if (!on) own = { ...own, does: 'is off' }
        else if (!passes) own = { ...own, ...(other || variables.does === 'is off' ? { does: 'waits' } : {}) }
        else if (gave !== undefined) readings.delete(name), own = { ...own, ...cameFrom(name, feed, gave, has) }
        else {
          if (!readings.has(name) && time >= (other ? 0 : msOf(variables['next at']))) begin(name, feed, source)
          if (readings.has(name)) own = { ...own, does: 'reads' }
          else if (variables.does === 'is off') own = { ...own, does: 'waits' }
        }
        made.variables[name] = { ...own, source, holds: holds.get(name) ?? 0 }
      }
      // A report that went is pointed at no more.
      const pointed = read.component(read.engine)!.variables['points at']
      if (typeof pointed === 'string' && made.takesOut.includes(pointed)) made.variables[read.engine] = { 'points at': null }
      came = new Set([...[...came].filter(name => read.component(name) !== undefined), ...Object.keys(made.takesIn).map(part => `${read.engine}/${part}`)])
      return made satisfies Computed
    },
    carryOut: (request, read) => {
      const found = now(read, false)
      if ('done' in found) return found
      const reports = [...found.reports.values()].flat()
      if (request.action === 'search') return searched(request, read, reports)
      if (request.action === 'point at') {
        const { report } = request.with
        if (report === undefined || report === null) return { done: true, variables: { [read.engine]: { 'points at': null } } }
        if (!reports.includes(report as string)) return { done: false, why: `${String(report)} is no report of this monitor`, instead: 'Request "search": it tells the names of the reports.' }
        const { at, shape } = read.component(report as string)!.variables
        if ((at ?? shape ?? undefined) === undefined) return { done: false, why: 'its source says no place for that report', instead: 'Read what it says: a place may stand there in words.' }
        return { done: true, variables: { [read.engine]: { 'points at': report } } }
      }
      const { does, 'not before': earliest } = read.component(request.component)!.variables, time = outside.now()
      if (does === 'is off') return { done: false, why: 'the feed is off', instead: 'Set its "on" to true: then it is read by itself.' }
      if (does === 'reads') return { done: true, told: 'It is being read now.' }
      if (msOf(earliest) > time) return {
        done: false, why: `its source does not let it be read again before ${String(earliest)}, and it is ${iso(time)} outside`,
        instead: 'Look at the reports it gave: "read at" of the feed says how old they are. Or request it again after that hour.',
      }
      return { done: true, told: 'It is read as soon as the time of the session runs on.', variables: { [request.component]: { 'next at': iso(time) } } }
    },
  }
}

export const engine: EngineCode = monitorOver(overTheNet())
