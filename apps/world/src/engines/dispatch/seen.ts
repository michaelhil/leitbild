// What the panels of the dispatch read of the components a role sees. No page and no session in it.
import type { Data, Named } from '@leitbild/scenario'
import type { PanelGiven } from '../../views/panel.ts'
import { inMinutes, inWords, specOf, visualOf } from '../../views/visuals.ts'

export { inMinutes }

type Seen = Pick<PanelGiven, 'all' | 'definitions'>
export type Found = { readonly name: string; readonly label: string; readonly is: Named<Data> }
export type Unit = Found & { readonly moves: boolean
  /** What it can bring, in words, as its definition names it: "payload 1500 kg". Empty: its definition names nothing. */
  readonly brings: string }
export type Call = Found & { readonly rank: number; readonly priority: string
  /** So many seconds after it came in a unit is to be there. Not set: neither the call nor its priority says it. */
  readonly target?: number
  /** The call says that itself, and not its priority. */
  readonly ownTarget: boolean }

export const listIn = <T>(data: unknown): readonly T[] => (data as { readonly list?: readonly T[] } | null | undefined)?.list ?? []
export const lastOf = (name: string): string => name.slice(name.lastIndexOf('/') + 1)
const isNamed = (x: unknown): x is Named<Data> => typeof x === 'object' && x !== null && !Array.isArray(x)

/** The components that offer an action, with what they say: a unit offers "recall", a call "suggest". */
const offering = ({ all, definitions }: Seen, action: string): readonly Found[] => [...all.values()].flatMap(held => {
  if (definitions.get(held.of ?? '')?.actions?.[action] === undefined) return []
  const is: Named<Data> = { ...held.parameters, ...held.variables }
  return [{ name: held.name, label: String(is.label ?? lastOf(held.name)), is }]
})
export const labelOf = ({ all }: Seen, name: unknown): string => String(all.get(String(name))?.parameters?.label ?? lastOf(String(name)))

/** What the dispatch says for all: its priorities, its words, the kinds of load and of incident. */
export const saidByDispatch = ({ all }: Seen) => {
  const own = [...all.values()].find(held => held.parameters?.priorities !== undefined)?.parameters ?? {}, words = isNamed(own.words) ? own.words : {}, loads = isNamed(own.loads) ? own.loads : {}
  return {
    priorities: listIn<{ readonly id: string; readonly label: string; readonly code: string; readonly responseTargetS?: number }>(own.priorities), kinds: listIn<{ readonly id: string; readonly label: string }>(own['incident-types']), suggests: own['needs-hidden'] !== true && own['scripted-advice'] !== true,
    word: (one: string, other: string): string => String(words[one] ?? other),
    /** "2 acute, 1 urgent". */
    carried: (many: unknown): string => (isNamed(many) ? Object.entries(many).filter(([, count]) => Number(count) > 0).map(([kind, count]) => { const load = loads[kind]; return `${String(count)} ${(isNamed(load) ? String(load.label) : kind).toLowerCase()}` }).join(', ') : ''),
  }
}
export type Said = ReturnType<typeof saidByDispatch>
/** The visual `panel` of a unit's definition may name, under `carries`, those of its parameters that say what it can bring: "carries": ["payload"]. */
const bringsOf = ({ all, definitions }: Seen, { name, is }: Found): string => {
  const definition = definitions.get(all.get(name)?.of ?? ''), carries = visualOf(definition, 'panel')?.carries
  return (Array.isArray(carries) ? carries.map(String) : []).flatMap(one => (is[one] === undefined ? [] : [`${one} ${inWords(is[one], specOf(definition, one)?.unit)}`])).join(', ')
}
export const unitsIn = (seen: Seen): readonly Unit[] => offering(seen, 'recall').map(one => ({ ...one, moves: one.is['mobility-mode'] !== undefined, brings: bringsOf(seen, one) })).sort((a, b) => (a.label < b.label ? -1 : 1))
/** The calls, the most urgent first and of those the one that came first. */
export const callsIn = (seen: Seen, { priorities }: Said): readonly Call[] => offering(seen, 'suggest').map(one => {
  const at = priorities.findIndex(({ id }) => id === one.is.priority), rank = at < 0 ? Math.max(0, priorities.length - 1) : at
  const { code = '', responseTargetS } = priorities[rank] ?? {}, ownTarget = typeof one.is.target === 'number', target = ownTarget ? Number(one.is.target) : responseTargetS
  return { ...one, rank, priority: code, ownTarget, ...(target === undefined ? {} : { target }) }
}).sort((a, b) => a.rank - b.rank || Number(a.is['came in']) - Number(b.is['came in']) || (a.name < b.name ? -1 : 1))

/** What a side found of others, as the engine tells it: `side` and `side colour` are there once it is known whose it is. */
export type Contact = { readonly number: number; readonly label: string; readonly is: string; readonly what?: string; readonly side?: string | null; readonly 'side colour'?: string; readonly 'seen at': number; readonly 'aimed at'?: boolean }
/** The contacts that are told, each list once; with `unit`, only those of the side the unit is of. Undefined: the role sees no such list. */
export const contactsIn = ({ all }: Pick<Seen, 'all'>, unit?: string): readonly Contact[] | undefined => {
  const lists = [...all.values()].filter(({ name, of, variables }) => of?.split('#')[0] === 'dispatch/contacts' && variables?.contacts !== undefined && (unit === undefined || unit.startsWith(name.slice(0, name.lastIndexOf('/') + 1))))
  return lists.length === 0 ? undefined : lists.flatMap(({ variables }) => listIn<Contact>(variables!.contacts))
}
/** "not known what it is, last seen 2 min ago", "red tank, identified, seen now": how a contact stands, but for its side. */
export const contactInWords = (contact: Contact, { word }: Said, time: number): string => {
  const ago = time - contact['seen at'], is = contact.is === 'contact' ? 'not known what it is' : `${contact.what === undefined ? '' : `${contact.what}, `}${word(contact.is, contact.is).toLowerCase()}`
  return `${is}, ${ago < 10 ? 'seen now' : `last seen ${inMinutes(ago)} ago`}${contact['aimed at'] === true ? ', aimed at' : ''}`
}

/** Units that are listed under one heading. */
export type Group = { readonly label: string; readonly units: readonly Unit[] }
/** The units under the headings the scenario lists them by, in its order: the group that contains a unit, or, where none does, the first service it brings. */
export const groupsIn = ({ all, definitions }: Seen, units: readonly Unit[]): readonly Group[] => {
  const under = new Map<string, Unit[]>(), places = [...all.keys()]
  const headingOf = ({ name, is }: Unit): string => {
    const group = all.get(name.slice(0, name.lastIndexOf('/'))), [service] = Array.isArray(is.provides) ? is.provides.map(String) : []
    if (group !== undefined && definitions.get(group.of ?? '')?.takes?.includes('dispatch/unit')) return String(group.parameters?.label ?? lastOf(group.name))
    return service === undefined ? 'Others' : `${service.charAt(0).toUpperCase()}${service.slice(1)}`.replaceAll('-', ' ')
  }
  for (const unit of [...units].sort((a, b) => places.indexOf(a.name) - places.indexOf(b.name))) { const label = headingOf(unit); under.set(label, [...under.get(label) ?? [], unit]) }
  return [...under].map(([label, those]) => ({ label, units: units.filter(unit => those.includes(unit)) }))
}

const DOES: Named<string> = { available: 'free', mobilizing: 'turns out', 'en-route': 'on its way', 'on-task': 'at the call', transporting: 'brings its load', 'at-site': 'hands over', returning: 'returns', holding: 'waits', destroyed: 'lost' }
/** What a unit does, in the words of the scenario, or of the unit itself. */
export const doesOf = ({ is }: Unit, { word }: Said): string => {
  const does = String(is.does ?? 'available'), own = isNamed(is.lexicon) ? is.lexicon[does] : undefined
  return is['by hand'] === true ? 'driven by its crew' : is.stopped === true ? 'told to stand' : typeof own === 'string' ? own : word(does, DOES[does] ?? does)
}
/** Busy: an order to it says when. */
export const isBusy = ({ is }: Unit): boolean => typeof is.call === 'string' || listIn(is.plan).length > 0
/** Free, as its row says it and the sign on the map: it does nothing, and nobody holds it. */
export const isFree = ({ is }: Unit): boolean => (is.does ?? 'available') === 'available' && is.stopped !== true && is['by hand'] !== true
/** Whether it can be sent to a call at once, as the engine counts it when it suggests: at no call, with no load, and not lost. One that only goes to a
 *  place, or back, is not free and leaves that at once. */
export const goesAtOnce = ({ is }: Unit): boolean => typeof is.call !== 'string' && is.does !== 'destroyed' && !(isNamed(is.load) && Object.values(is.load).some(count => Number(count) > 0))
/** 252 as "4:12", and from an hour on "1:04:12". */
export const inClock = (seconds: number): string => {
  const all = Math.max(0, Math.floor(seconds)), two = (x: number): string => String(x).padStart(2, '0'), minutes = Math.floor(all / 60) % 60, hours = Math.floor(all / 3600)
  return hours > 0 ? `${hours}:${two(minutes)}:${two(all % 60)}` : `${minutes}:${two(all % 60)}`
}
/** How long a call has waited: the clock runs until the first unit is there, or until it is closed. `late`: longer than its priority allows. */
export const waitOf = ({ is, target }: Call, time: number): { readonly seconds: number; readonly runs: boolean; readonly late: boolean; readonly says: string } => {
  const reached = is['reached at'], closed = is['closed at'], runs = typeof reached !== 'number' && typeof closed !== 'number'
  const seconds = Math.max(0, (typeof reached === 'number' ? reached : typeof closed === 'number' ? closed : time) - Number(is['came in'] ?? 0)), late = target !== undefined && seconds > target
  const waited = runs ? `waits ${inClock(seconds)}` : typeof reached === 'number' ? `first unit there after ${inClock(seconds)}` : `closed after ${inClock(seconds)} with no unit there`
  const limit = target === undefined ? '' : late ? `, ${runs ? 'overdue' : 'late'} by ${inClock(seconds - target)}` : runs ? `, overdue in ${inClock(target - seconds)}` : ''
  return { seconds, runs, late, says: `${waited}${limit}` }
}
/** How far a call has come, where the clock beside it does not say that already: one that waits "waits 4:12", and says it once. */
/** The units that come to a call behind what they do now, in words: each by its label, and when it is there where that is known. */
export const comeAfter = (call: string, units: readonly Unit[], time: number): string => units.flatMap(({ label, is }) => {
  const list = is.call === call ? undefined : (is.plan as { readonly list?: readonly { readonly call?: Data; readonly 'arrives at'?: Data }[] } | null | undefined)?.list, stop = list?.find(one => one.call === call), at = stop?.['arrives at']
  return stop === undefined ? [] : [`${label}${typeof at === 'number' ? `, there in ${inMinutes(at - time)}` : ''}`]
}).join('; ')
export const besideTheClock = ({ is }: Call, says: string): string => { const does = String(is.does ?? ''); return says.startsWith(`${does} `) ? '' : does }
/** New: nobody was sent to it, and it was not opened here yet. */
export const isNew = ({ name, is }: Call, isOpened: (name: string) => boolean): boolean => is.does === 'waits' && !isOpened(name)
/** How things stand, in one line: the calls that are open by how far they have come, the longest wait, the units that are free and the
 *  sites that take in. It counts what the role sees. */
export const countsOf = (calls: readonly Call[], units: readonly Unit[], { word }: Said, time: number): string => {
  const open = calls.filter(({ is }) => is.does !== 'closed'), waits = open.filter(({ is }) => is.does === 'waits'), way = open.filter(({ is }) => is.does === 'units on the way').length, there = open.filter(({ is }) => is.does === 'units there').length
  const codes = [...new Set(waits.map(({ priority }) => priority))].map(code => `${code} ${waits.filter(({ priority }) => priority === code).length}`.trim()), longest = Math.max(...open.map(call => waitOf(call, time)).flatMap(({ runs, seconds }) => (runs ? [seconds] : [])), -1)
  const move = units.filter(({ moves }) => moves), sites = units.filter(({ moves, is }) => !moves && Array.isArray(is.accepts) && is.accepts.length > 0)
  return [
    ...(open.length === 0 ? [word('noCalls', 'No calls waiting')] : [`${waits.length} waiting${waits.length === 0 ? '' : ` (${codes.join(', ')})`}`, ...(way === 0 ? [] : [`${way} with units on the way`]), ...(there === 0 ? [] : [`${there} with units there`])]),
    ...(longest < 0 ? [] : [`longest wait ${inClock(longest)}`]), ...(move.length === 0 ? [] : [`${move.filter(isFree).length} of ${move.length} ${word('units', 'Units').toLowerCase()} free`]),
    ...(sites.length === 0 ? [] : [`${sites.filter(({ is }) => is['takes in'] !== false).length} of ${sites.length} sites take in`]),
  ].join(' · ')
}
/** What it can bring and what it has on it: "payload 1500 kg", "1 acute on board, carries up to 2". */
export const carriesOf = ({ is, brings }: Unit, { carried }: Said): string => {
  const has = carried(is.load), most = is['carry-capacity']
  return [...(brings === '' ? [] : [brings]), ...(has === '' ? [] : [`${has} on board`]), ...(typeof most === 'number' ? [`carries up to ${most}`] : [])].join(', ')
}
