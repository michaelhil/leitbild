// A look (86, 90, 91): what a role sees of a component, in the one form, and what is written of it.

import { leadsNowhere } from './check.ts'
import { type InCopy, type Wrong } from './copy.ts'
import { type Data, type Named, tidy, wordsIn } from './data.ts'
import { type Answer, type AnswerFault, type Done, type Seen, type SessionForm, type Use } from './form.ts'
import type { LookSent } from './given.ts'
import { type Inside, whenLeft } from './inside.ts'
import { AROUND, mayNot, no, sizeOf } from './limits.ts'
import { linesTold } from './lines.ts'
import { inScenario, lastPart, nameFrom, plainName, readAgent, scenarioOf } from './names.ts'
import { from, nearIn, through, variablesOf } from './near.ts'
import { type Rights, hasTaken, places, rightsOf, seenNames, seenRole, toldTo } from './rights.ts'
import { hasRoom, isInCharge, isScenario, notFor } from './take.ts'
import { wordsOfAction } from './spec.ts'
import { asText, timeInWords } from './text.ts'
import { saysWhere, whereOf } from './where.ts'

const TAKE = 'Look at the session with no "from" to see its roles, and request "take" of one.'
const timesOf = (on: Inside, left: boolean): readonly number[] | undefined => {
  const all = on.goesBackTo.filter(one => one.left === left).map(({ time }) => time)
  return all.length > 0 ? all : undefined
}
/** Whether every engine of it began from what was kept. Where one would not, the session cannot go on from there. */
export const goesOn = (on: Inside): boolean => !nearIn(on.copy).engines.some(name => on.copy.get(name)!.engine!.stands?.kept)
export const sessionNow = (on: Inside): SessionForm => tidy<SessionForm>({
  'goes on': goesOn(on) ? undefined : false,
  time: on.time, speed: on.speed, date: on.says.date, 'when left': whenLeft(on), 'keep writes': on.says['keep writes'] ?? 'none',
  limits: Object.keys(on.limits).length > 0 ? on.limits : undefined, 'started by': on.startedBy, 'runs at': on.runsAt, 'first line': on.firstLine,
  'goes back to': timesOf(on, false), 'goes forward to': timesOf(on, true)?.at(-1), releases: on.releases.length > 0 ? on.releases : undefined,
})
/** Those who have a role, persons and AIs, and from whom nothing came from it for so many real seconds; an open look comes all the time. */
const awayFrom = (on: Inside, { name, role }: InCopy): readonly string[] | undefined => {
  const away = role!['taken by'].filter(agent => readAgent(agent)?.is !== 'engine' && on.real - (on.lastFrom.get(`${name}\n${agent}`) ?? 0) >= AWAY - 1e-9)
  return away.length > 0 ? away : undefined
}
const AWAY = 30
/** The actions of its own that may be requested of a component from a role: those that something carries out. One that would not begin from
 *  what was kept carries out nothing any more, and what would be refused is not offered. */
const offered = (on: Inside, here: InCopy, rights: Rights): string[] => {
  const { copy } = on, { movedBy } = nearIn(copy)
  return Object.keys(here.definition.actions ?? {}).filter(action => {
    if (!rights.requests(here.name, action)) return false
    const end = through(copy, here, 'actions', action), engine = end && (end.at.engine ? end.at.name : movedBy.get(end.at.name))
    return engine !== undefined && !copy.get(engine)!.engine!.stands?.kept
  })
}
/** A component as a role sees it, without what it contains: no name of what the role may not see (48). `isLookedAt`: it is not one inside
 *  the component looked at, of which `where` is not told. */
const seenOf = (on: Inside, here: InCopy, rights: Rights, isLookedAt: boolean, agent: string): Seen => {
  const { copy } = on, near = nearIn(copy), scenario = scenarioOf(here.name) ?? '/', { sees } = rights, movedBy = near.movedBy.get(here.name)
  const to = here.link && from(here, here.link.to), connected = (near.connected.get(here.name) ?? []).filter(sees).map(name =>
    nameFrom(scenario, name))
  // Of what may not be changed as a whole: the parameters that are named one by one.
  const set = rights.changes(here.name) ? [] : Object.keys(here.definition.parameters ?? {}).filter(name => rights.changes(here.name, name))
  return tidy<Seen>({
    name: here.name, of: here.of, at: here.at, link: to !== undefined && sees(to) ? here.link : undefined, connected: connected.length > 0
      ? connected : undefined,
    parameters: seenNames(here.definition.parameters, here.parameters, scenario, sees),
      variables: seenNames(here.definition.variables, variablesOf(copy, here), scenario, sees),
    role: here.role && seenRole(tidy({ ...here.role, away: awayFrom(on, here) }), scenario, sees), session: here.name === '/' ? sessionNow(on) : undefined,
    engine: here.engine && tidy({ 'computed to': here.engine['computed to'], stands: here.engine.stands }),
    'moved by': movedBy !== undefined && sees(movedBy) ? movedBy : undefined, where: !isLookedAt || saysWhere(here) ? undefined : whereOf(copy, here.name),
    'may be requested': offered(on, here, rights),
    'may be set': set.length > 0 ? set : undefined,
    'may be changed': !rights.changes(here.name) ? set.length > 0 ? ['set'] : [] : ['set', 'keep', ...(isScenario(here) ? ['take in'] : []),
      ...(here.role ? ['leave'] : []), ...(here.name !== '/' ? ['take out'] : isInCharge(on, agent) ? ['end'] : [])],
  })
}
const inside = (on: Inside, here: InCopy, sees: Rights['sees']): NonNullable<Seen['contains']> => Object.fromEntries(here.contains.map(name => {
  const one = on.copy.get(inScenario(here.name, name))!, variables = seenNames(one.definition.variables, variablesOf(on.copy, one), here.name, sees)
  return [name, tidy<Use>({ of: one.of, at: one.at, variables: Object.keys(variables).length > 0 ? variables : undefined })]
}))
/** The same, from every role: one that does not see "/" is told its name and its time, and not who started the session or what it goes back to (58). */
export const seenFrom = (on: Inside, here: InCopy, rights: Rights, isLookedAt: boolean, agent: string): Seen => {
  if (here.name !== '/' || rights.sees('/')) return seenOf(on, here, rights, isLookedAt, agent)
  const { 'started by': _by, 'goes back to': _to, 'goes forward to': _on, ...session } = sessionNow(on)
  return { name: '/', session }
}
/** What is wrong in the session, as a look at "/" and a start tell it (38, 89). */
export const faultsNow = (on: Inside, sees: Rights['sees']): AnswerFault[] => {
  const standing = nearIn(on.copy).engines.flatMap((name): Wrong[] => {
    const stands = on.copy.get(name)!.engine!.stands
    return stands === undefined ? [] : [{ component: name, why: `this engine stands since ${timeInWords(stands.time, on.says.date, on.time)}: ${stands.why}` }]
  })
  return toldTo(sees, [...leadsNowhere(on.copy), ...standing])
}
/** The role an agent looks or requests from, and what it may; or a refusal. */
export const roleFor = (on: Inside, agent: string, name: string): { readonly role: InCopy; readonly rights: Rights } | Answer => {
  const role = on.copy.get(name)
  return role !== undefined && hasTaken(agent, role) ? { role, rights: rightsOf(role) } : no('role', `You have not taken the role ${name}.`, TAKE)
}
/** "/" is seen from every role (58). Outside what the role may see, the words are the same whether or not a component is there (48). */
export const notSeen = (on: Inside, rights: Rights, name: string): Answer | undefined =>
  (name === '/' ? undefined : !rights.sees(name) ? mayNot(rights.role, 'see', name)
  : !on.copy.has(name) ? no('name', `There is no component ${name}.`, AROUND)
    : undefined)

const hasAll = (text: string, words: readonly string[]): boolean => words.every(word => text.includes(word))
/** A component that has the words, or that offers this role an action that has them: some of the words may be the component's, as in
 *  "loader dig". Then the actions are told that have one of them. */
const foundIn = (on: Inside, here: InCopy, rights: Rights, words: readonly string[]): Named<Data>[] => {
  const its = `${lastPart(here.name)}\n${plainName(here.of)}\n${here.definition.means}`.toLowerCase(), one = { name: here.name, of: here.of }
  if (words.length === 0) return [one]
  const actions = offered(on, here, rights).filter(name => {
    const text = wordsOfAction(name, here.definition.actions![name]!)
    return words.some(word => text.includes(word)) && hasAll(`${its}\n${text}`, words)
  })
  return actions.length > 0 ? [{ ...one, 'may be requested': actions }] : hasAll(its, words) ? [one] : []
}

export const look = (on: Inside, agent: string, sent: LookSent): Answer => {
  const base = { done: true as const, n: on.count, time: on.time }
  const list = (seen: readonly Named<Data>[], more: Partial<Done> = {}): Answer => cutList(on, sent, { ...base, ...more }, seen)
  if (sent.from === undefined) return list(nearIn(on.copy).roles.map(name => {
    const here = on.copy.get(name)!, forWhom = here.role!.for
    return { name, of: here.of, role: tidy<Named<Data>>({ for: forWhom.length > 0 ? forWhom : ['whoever started'],
      'at most': here.role!['at most'], 'when left': here.role!['when left'] }),
      ...(notFor(on, here, agent) === undefined && hasRoom(here.role!, agent) ? { 'may be changed': ['take'] } : {}) }
  }))
  const found = roleFor(on, agent, sent.from)
  if ('done' in found) return found
  const { role, rights } = found, told = (here: InCopy): Named<Data> => ({ name: here.name, of: here.of })
  if (sent.component === undefined) {
    const words = sent.word === undefined ? undefined : wordsIn(sent.word)
    const seen = words === undefined ? places(role, 'sees').flatMap(place => { const here = on.copy.get(place); return here ? [told(here)] : [] })
      : [...on.copy.all()].flatMap(here => (rights.sees(here.name) ? foundIn(on, here, rights, words) : []))
    return list(seen, words !== undefined && seen.length === 0 ? { told: 'No component that this role sees has the word, and none offers it an action that has it.' }
      : sent.since === undefined ? {} : { written: linesTold(on, role, rights.sees, '/', sent.since) })
  }
  const not = notSeen(on, rights, sent.component)
  if (not !== undefined) return not
  const here = on.copy.get(sent.component)!
  const faults = here.name === '/' ? faultsNow(on, rights.sees) : [], seen = seenFrom(on, here, rights, true, agent),
    all = { ...base, seen, ...(faults.length > 0 ? { faults } : {}) }
  return !rights.sees(here.name) ? asSent(sent, all) : cutOne(on, sent, { ...all, written: linesTold(on, role, rights.sees, here.name, sent.since, sent.undone),
    seen: here.contains.length > 0 ? { ...seen, contains: inside(on, here, rights.sees) } : seen })
}

const asSent = (sent: LookSent, answer: Done): Answer => (sent.as === 'text' && answer.seen !== undefined
  ? { ...answer, seen: asText(answer.seen) } : answer)
/** As many as go into so many signs, from the first. */
const asMany = <T>(all: readonly T[], room: number): number => { let used = 0, i = 0;
for (; i < all.length && used <= room; i += 1) used += sizeOf(all[i]) + 1; return used > room ? i - 1 : i }
/** An answer above the limit is cut, and says so; the same look with `after` gives what was cut. A list is cut by its names. */
const cutList = (on: Inside, sent: LookSent, answer: Done, seen: readonly Named<Data>[]): Answer => {
  const all = seen.slice(sent.after === undefined ? 0 : seen.findIndex(one => one.name === sent.after) + 1), whole: Done = { ...answer, seen: all }
  if (sizeOf(whole) <= (on.limits.answer ?? Infinity)) return asSent(sent, whole)
  return cutTo(on, sent, answer, undefined, all, some => some, one => one.name as string)
}
/** The first of all, as many as go in, and at least one; then the lines: of them the oldest are given, and `after` is the number of the last
 *  one, to be sent as `since`. `empty`: what is seen with none of all. */
const cutTo = <T>(on: Inside, sent: LookSent, { written = [], ...answer }: Done, empty: Seen | undefined, all: readonly T[],
  seenWith: (some: readonly T[]) => NonNullable<Done['seen']>, nameOf: (one: T) => string): Answer => {
  const room = (on.limits.answer ?? Infinity) - sizeOf({ ...answer, seen: empty }) - 100, some = all.slice(0, Math.max(1, asMany(all, room))), cut = { ...answer, seen: seenWith(some) }
  if (some.length < all.length) return asSent(sent, { ...cut, cut: { after: nameOf(some.at(-1)!) } })
  const lines = written.slice(0, Math.max(1, asMany(written, room - sizeOf(all))))
  return asSent(sent, { ...cut, written: lines, ...(lines.length < written.length ? { cut: { after: String(lines.at(-1)!.n) } } : {}) })
}
/** One component above the limit is cut in what it contains, as a list is: `after` is a name in it, and the lines come last. */
const cutOne = (on: Inside, sent: LookSent, answer: Done & { readonly seen: Seen }): Answer => {
  const { after } = sent, seen: Seen = answer.seen, all = Object.entries(seen.contains ?? {})
  if (after === undefined && sizeOf(answer) <= (on.limits.answer ?? Infinity)) return asSent(sent, answer)
  return cutTo(on, sent, answer, { ...seen, contains: {} }, all.slice(after === undefined ? 0 : all.findIndex(([name]) => name === after) + 1),
    some => (some.length === 0 ? seen : { ...seen, contains: Object.fromEntries(some) }), ([name]) => name)
}
