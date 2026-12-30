// What a role that sees a line reads of it, for the diagram and for the list of its trains: the dispatcher's desk and the diagram that is
// open for everybody draw the same. No page and no session in it.
import { type Data, type Named, timeInWords } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import type { DispatcherView, LineView } from '../../plugins/railway/run/views.ts'

type Listed<T> = { readonly list?: readonly T[] } | null | undefined
export type Route = { readonly from: string; readonly to: string; readonly is: string; readonly until?: number }
export type Stop = { readonly station: string; readonly expected: number; readonly due: number | null }
export type Message = { readonly time: number; readonly from: string; readonly to: string; readonly text: string }
export type Section = { readonly state: DispatcherView['sections'][string]['state']; readonly trains: readonly string[]; readonly who: unknown; readonly why: unknown }
export type Train = {
  readonly id: string; readonly label: string; readonly direction: unknown; readonly driven: string; readonly waits: boolean; readonly trouble: unknown
  /** The section it is in. Null: it is not on the line yet. */
  readonly section: string | null
  readonly expected: readonly Stop[]; readonly messages: readonly Message[]
}
export type LineSeen = {
  readonly layout: LineView; readonly view: DispatcherView; readonly sections: Readonly<Record<string, Section>>; readonly trains: readonly Train[]
  readonly routes: readonly Route[]; readonly alarms: readonly { readonly text: string; readonly severity: string }[]
}
const lastOf = (name: unknown): string => String(name).slice(String(name).lastIndexOf('/') + 1)
const list = <T,>(data: unknown): readonly T[] => (data as Listed<T>)?.list ?? []

/** Undefined: the line has not told all of itself yet, or this role does not see it. */
export const lineSeen = (line: string, all: ReadonlyMap<string, Held>): LineSeen | undefined => {
  const own = all.get(line)?.variables ?? {}, layout = own.layout as unknown as LineView | null | undefined
  /** Each component of one sort on the line, by the last part of its name. */
  const each = (sort: string): (readonly [string, Named<Data>])[] => (all.get(`${line}/${sort}`)?.contains ?? []).map(name => [lastOf(name), { ...all.get(name)?.parameters, ...all.get(name)?.variables }] as const)
  const by = <T,>(sort: string, tell: (is: Named<Data>) => T): Readonly<Record<string, T>> => Object.fromEntries(each(sort).map(([id, is]) => [id, tell(is)]))
  const sections = by('sections', (is): Section => ({ state: is.use as Section['state'], trains: is.trains as string[], who: is['held by'], why: is.why }))
  if (layout == null || !layout.sections.every(({ id }) => sections[id] !== undefined)) return undefined
  const trains = each('trains').map(([id, is]): Train => ({
    id, label: String(is.label), direction: is.direction, driven: String(is.driven), waits: is.waits === true, trouble: is.trouble,
    section: is.section ? lastOf(is.section) : null, expected: list<Stop>(is.expected), messages: list<Message>(is.messages),
  }))
  return {
    layout, sections, trains, routes: list<Route>(own.routes), alarms: list(own.alarms),
    // What the diagram of the railway draws.
    view: {
      sections, points: by('points', is => is.lies), signals: by('signals', is => is.shows), crossings: by('crossings', is => is.barriers),
      trains: trains.map(({ id, label, section }) => ({ id, label, section, here: section !== null })),
    } as unknown as DispatcherView,
  }
}
export const sectionIn = ({ layout }: LineSeen, id: string): string => layout.sections.find(one => one.id === id)?.label ?? id
export const signalIn = ({ layout }: LineSeen, id: string): string => layout.signals.find(one => one.id === id)?.label ?? id
export const useInWords = ({ state: use, trains, who, why }: Section): string =>
  use === 'taken' ? `taken by ${trains.join(', ')}` : use === 'closed' ? `closed by ${who}${why ? `: ${why}` : ''}` : use === 'set' ? `held for a route, set by ${who}` : use === 'safety' ? `safety stretch, held by ${who}` : 'free'
/** Undefined: no time was planned for it. */
export const lateInWords = ({ due, expected }: Stop): string | undefined => {
  if (due === null) return undefined
  const minutes = Math.round((expected - due) / 60)
  return minutes === 0 ? 'on time' : minutes > 0 ? `${minutes} min late` : `${-minutes} min early`
}
export const clockAt = (time: number, date: string | undefined, now: number): string => timeInWords(time, date, now).slice(0, -3)
/** The line for a picture on which a route is begun at a signal: where a track ends, a route can end too, so an end that a route from there leads to is
 *  given as a signal at stop is, which the picture draws with a ring and lets be pressed. */
export const withEndsFor = (seen: LineSeen, begin: string): LineSeen => {
  const leads = new Set(seen.layout.routes.filter(({ from }) => from === begin).map(({ to }) => to)), ends = seen.layout.signals.filter(({ id, kind }) => kind === 'end' && leads.has(id))
  return {
    ...seen, layout: { ...seen.layout, signals: seen.layout.signals.map(one => (ends.includes(one) ? { ...one, kind: 'exit' as const } : one)) },
    view: { ...seen.view, signals: { ...seen.view.signals, ...Object.fromEntries(ends.map(({ id }) => [id, 'stop' as const])) } },
  }
}
