// A look (86, 90, 91): what a role sees of a component, in the one form, and what is written of it.

import { leadsNowhere } from './check.ts'
import { type InCopy, type Wrong } from './copy.ts'
import { type Data, type Named, tidy } from './data.ts'
import { type Answer, type AnswerFault, type Done, type Line, type Seen, type SessionForm, type Use } from './form.ts'
import type { LookSent } from './given.ts'
import { type Inside, whenLeft } from './inside.ts'
import { no, sizeOf } from './limits.ts'
import { linesTold } from './lines.ts'
import { inScenario, lastPart, nameFrom, plainName, readAgent, scenarioOf } from './names.ts'
import { from, nearIn, through, variablesOf } from './near.ts'
import { type Rights, hasTaken, places, rightsOf, seenNames, seenRole, toldTo } from './rights.ts'
import { hasRoom, isScenario, notFor } from './take.ts'
import { asText, timeInWords } from './text.ts'
import { saysWhere, whereOf } from './where.ts'

export const TELL = 'Request it from a role that may, or tell whoever gave you the task.'
const TAKE = 'Look at the session with no "from" to see its roles, and request "take" of one.'
const timesOf = (on: Inside, left: boolean): readonly number[] | undefined => {
  const all = on.goesBackTo.filter(one => one.left === left).map(({ time }) => time)
  return all.length > 0 ? all : undefined
}
export const sessionNow = (on: Inside): SessionForm => tidy<SessionForm>({
  time: on.time, speed: on.speed, date: on.says.date, 'when left': whenLeft(on), 'keep writes': on.says['keep writes'] ?? 'none',
  limits: Object.keys(on.limits).length > 0 ? on.limits : undefined, 'started by': on.startedBy, 'runs at': on.runsAt, 'first line': on.firstLine,
  'goes back to': timesOf(on, false), 'goes forward to': timesOf(on, true)?.at(-1),
})
/** Those who have a role, persons and AIs, and from whom nothing came from it for so many real seconds; an open look comes all the time. */
const awayFrom = (on: Inside, { name, role }: InCopy): readonly string[] | undefined => {
  const away = role!['taken by'].filter(agent => readAgent(agent)?.is !== 'engine' && on.real - (on.lastFrom.get(`${name}\n${agent}`) ?? 0) >= AWAY - 1e-9)
  return away.length > 0 ? away : undefined
}
const AWAY = 30
/** A component as a role sees it, without what it contains: no name of what the role may not see (48). `isLookedAt`: it is not one inside
 *  the component looked at, of which `where` is not told. */
const seenOf = (on: Inside, here: InCopy, rights: Rights, isLookedAt: boolean): Seen => {
  const { copy } = on, near = nearIn(copy), scenario = scenarioOf(here.name) ?? '/', { sees } = rights, movedBy = near.movedBy.get(here.name)
  const to = here.link && from(here, here.link.to), connected = (near.connected.get(here.name) ?? []).filter(sees).map(name =>
    nameFrom(scenario, name))
  const carries = (action: string): boolean => {
    const end = through(copy, here, 'actions', action)
    return end !== undefined && (end.at.engine !== undefined || near.movedBy.get(end.at.name) !== undefined)
  }
  const isRole = here.role !== undefined
  return tidy<Seen>({
    name: here.name, of: here.of, at: here.at, link: to !== undefined && sees(to) ? here.link : undefined, connected: connected.length > 0
      ? connected : undefined,
    parameters: seenNames(here.definition.parameters, here.parameters, scenario, sees),
      variables: seenNames(here.definition.variables, variablesOf(copy, here), scenario, sees),
    role: here.role && seenRole(tidy({ ...here.role, away: awayFrom(on, here) }), scenario, sees), session: here.name === '/' ? sessionNow(on) : undefined,
    engine: here.engine && tidy({ 'computed to': here.engine['computed to'], stands: here.engine.stands }),
    'moved by': movedBy !== undefined && sees(movedBy) ? movedBy : undefined, where: !isLookedAt || saysWhere(here) ? undefined : whereOf(copy, here.name),
    'may be requested': rights.requests(here.name) ? Object.keys(here.definition.actions ?? {}).filter(carries) : [],
    'may be changed': !rights.changes(here.name) ? [] : ['set', 'keep', ...(isScenario(here) ? ['take in'] : []),
      ...(isRole ? ['leave'] : []), here.name === '/' ? 'end' : 'take out'],
  })
}
const inside = (on: Inside, here: InCopy, sees: Rights['sees']): Named<Use> => Object.fromEntries(here.contains.map(name => {
  const one = on.copy.get(inScenario(here.name, name))!, variables = seenNames(one.definition.variables, variablesOf(on.copy, one), here.name, sees)
  return [name, tidy<Use>({ of: one.of, at: one.at, variables: Object.keys(variables).length > 0 ? variables : undefined })]
}))
/** The same, from every role: one that does not see "/" is told its name and its time, and not who started the session or what it goes back to (58). */
export const seenFrom = (on: Inside, here: InCopy, rights: Rights, isLookedAt: boolean): Seen => {
  if (here.name !== '/' || rights.sees('/')) return seenOf(on, here, rights, isLookedAt)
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
  (name === '/' ? undefined : !rights.sees(name) ? no('role', `The role ${rights.role} may not see ${name}.`, TELL)
  : !on.copy.has(name) ? no('name', `There is no component ${name}.`, 'Look at the scenario around it, and take the name from that look.')
    : undefined)

const hasAll = (text: string, words: readonly string[]): boolean => words.every(word => text.includes(word))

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
    const words = sent.word?.toLowerCase().split(/\s+/).filter(word => word !== '')
    const seen = words === undefined ? places(role, 'sees').flatMap(place => { const here = on.copy.get(place); return here ? [told(here)] : [] })
      : [...on.copy.all()].filter(here => rights.sees(here.name)
        && hasAll(`${lastPart(here.name)}\n${plainName(here.of)}\n${here.definition.means}`.toLowerCase(), words)).map(told)
    return list(seen, words !== undefined && seen.length === 0 ? { told: 'No component that this role sees has the word.' }
      : sent.since === undefined ? {} : { written: linesTold(on, role, rights.sees, '/', sent.since) })
  }
  const not = notSeen(on, rights, sent.component)
  if (not !== undefined) return not
  const here = on.copy.get(sent.component)!
  if (!rights.sees(here.name)) { const faults = faultsNow(on, rights.sees);
  return asSent(sent, { ...base, seen: seenFrom(on, here, rights, true), ...(faults.length > 0 ? { faults } : {}) }) }
  const faults = here.name === '/' ? faultsNow(on, rights.sees) : []
  const seen = tidy<Seen>({ ...seenOf(on, here, rights, true), contains: here.contains.length > 0
    ? inside(on, here, rights.sees) as Seen['contains'] : undefined })
  return cutOne(on, sent, { ...base, seen, written: linesTold(on, role, rights.sees, here.name, sent.since, sent.undone),
    ...(faults.length > 0 ? { faults } : {}) })
}

const asSent = (sent: LookSent, answer: Done): Answer => (sent.as === 'text' && answer.seen !== undefined
  ? { ...answer, seen: asText(answer.seen) } : answer)
/** As many as go into so many signs, from the first. */
const asMany = <T>(all: readonly T[], room: number): number => { let used = 0, i = 0;
for (; i < all.length && used <= room; i += 1) used += sizeOf(all[i]) + 1; return used > room ? i - 1 : i }
/** An answer above the limit is cut, and says so; the same look with `after` gives what was cut. A list is cut by its names. */
const cutList = (on: Inside, sent: LookSent, answer: Done, seen: readonly Named<Data>[]): Answer => {
  const from = sent.after === undefined ? 0 : seen.findIndex(one => one.name === sent.after) + 1, all = seen.slice(from),
    whole: Done = { ...answer, seen: all }
  const most = on.limits.answer ?? Infinity
  if (sizeOf(whole) <= most) return asSent(sent, whole)
  const { written, ...bare } = answer, room = most - sizeOf(bare) - 100, some = all.slice(0, Math.max(1, asMany(all, room)))
  if (some.length < all.length) return asSent(sent, { ...bare, seen: some, cut: { after: some.at(-1)!.name as string } })
  return asSent(sent, cutLines({ ...bare, seen: all }, written ?? [], room - sizeOf(all)))
}
/** Of lines the oldest are given, and `after` is the number of the last one, to be sent as `since`. */
const cutLines = (answer: Done, lines: readonly Line[], room: number): Done => {
  const some = lines.slice(0, Math.max(1, asMany(lines, room)))
  return some.length === lines.length ? { ...answer, written: lines } : { ...answer, written: some, cut: { after: String(some.at(-1)!.n) } }
}
/** One component above the limit is cut in what it contains, as a list is: `after` is a name in it, and the lines come last. */
const cutOne = (on: Inside, sent: LookSent, answer: Done & { readonly seen: Seen }): Answer => {
  const most = on.limits.answer ?? Infinity, { after } = sent
  if (after === undefined && sizeOf(answer) <= most) return asSent(sent, answer)
  const { written, ...bare } = answer, seen: Seen = answer.seen, all = Object.entries(seen.contains ?? {}), first = after === undefined ? 0
    : all.findIndex(([name]) => name === after) + 1
  const rest = all.slice(first), room = most - sizeOf({ ...bare, seen: { ...seen, contains: {} } }) - 100,
    some = rest.slice(0, Math.max(1, asMany(rest, room)))
  const cut: Done = { ...bare, seen: rest.length === 0 ? seen : { ...seen, contains: Object.fromEntries(some) } }
  return asSent(sent, some.length < rest.length ? { ...cut, cut: { after: some.at(-1)![0] } } : cutLines(cut, written ?? [], room - sizeOf(some)))
}
