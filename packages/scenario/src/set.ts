// The action `set` (75, 76, 98): what is named changes, together or not at all. Everything here works on the copy inside one change.

import { tooMuch } from './check.ts'
import { refusedFor } from './change.ts'
import { type InCopy, type RoleInCopy, dropFrom, putIn } from './copy.ts'
import { type Data, type Fault, type Named, same, saidOf, tidy } from './data.ts'
import type { Refused, RoleForm, SessionForm, Use } from './form.ts'
import { type Growing, grow, variableFaults } from './grow.ts'
import type { Inside } from './inside.ts'
import { useNow } from './keep.ts'
import { limitsOf, no, tooFast } from './limits.ts'
import { inScenario, nameFrom, plainName, scenarioOf } from './names.ts'
import { from, nearIn, through } from './near.ts'
import { type Rights, namesIn } from './rights.ts'
import { type Spec, fits } from './spec.ts'
import { takeIn, takeOut } from './take.ts'
import type { Who } from './whole.ts'

/** Who requests a change, from a role with these rights. */
export type Doing = { readonly on: Inside; readonly who: Who; readonly rights: Rights }
export type Did = { readonly now: Use | null; readonly was: (Use & { readonly name?: string }) | null; readonly told?: string }
type Mutable = { -readonly [name in keyof Use]: Use[name] }
export const NO_PLACE = { pos: [0, 0, 0], turn: 0 } as const
export const growing = ({ on, who }: Pick<Doing, 'on' | 'who'>): Growing =>
  ({ reader: on.reader, who, time: on.time, limits: on.limits, already: on.copy.size })

const FIT = 'Send data that fits: a look at the definition says what each may be.'
/** Data against what a definition says of it, where it enters with a request (6). Null is "not set". */
export const fitting = (specs: Named<Spec> | undefined, sent: Named<Data>, what: string): Refused | undefined => {
  for (const [name, x] of Object.entries(sent)) {
    const spec = saidOf(specs, name), faults: Fault[] = []
    if (spec === undefined) return no('data', `${what} "${name}" is not known; known: ${Object.keys(specs ?? {}).join(', ') || 'none'}`, FIT)
    if (x !== null) fits(spec, x, name, faults)
    if (faults.length > 0) return no('data', faults.map(fault => `${fault.in}: ${fault.why}`).join('; '), FIT)
  }
  return undefined
}
/** A name in data that was sent is seen from the role, and leads somewhere: in this order, so that nobody learns what is not theirs (50, 11). */
export const namesWrong = ({ on, rights }: Pick<Doing, 'on' | 'rights'>, specs: Named<Spec> | undefined, sent: Named<Data>,
  scenario: string): Refused | undefined => {
  for (const { under, to } of namesIn(specs, sent, scenario)) {
    const [component, variable] = to.split('.') as [string, string | undefined], there = on.copy.get(component)
    if (!rights.sees(component)) return no('role',
      `The role ${rights.role} may not see ${component}: no request gives more than the role has.`, 'Send a name the role sees.')
    if (there === undefined) return no('data', `"${under}" names ${component}, and no component is there.`,
      'Look at the scenario around it, and take the name from that look.')
    if (variable !== undefined && variable !== 'at' && saidOf(there.definition.variables, variable) === undefined)
      return no('data', `"${under}" names ${to}, and ${there.of} has no variable "${variable}".`,
        `It has: ${Object.keys(there.definition.variables ?? {}).join(', ') || 'none'}.`)
  }
  return undefined
}

const setData = (here: InCopy, what: 'parameters' | 'variables', sent: Named<Data>): { readonly now: Named<Data>; readonly was: Named<Data> } => {
  const now: { [name: string]: Data } = { ...here[what] }
  for (const [name, x] of Object.entries(sent)) if (x === null && what === 'parameters') delete now[name]; else now[name] = x
  return { now, was: Object.fromEntries(Object.keys(sent).map(name => [name, saidOf(here[what], name) ?? null])) }
}
/** Connected is said at one of the two: the one whose full name comes first, where a component is there. */
const connect = ({ on }: Doing, here: InCopy, sent: readonly string[]): Refused | undefined => {
  const { copy } = on, all = new Set<string>()
  for (const name of sent) { const to = from(here, name); if (to === undefined) return no('data', `"${name}" leads above "/".`, FIT); all.add(to) }
  for (const other of nearIn(copy).connected.get(here.name) ?? []) {
    const there = copy.get(other), stays = there?.connected.filter(name => from(there, name) !== here.name)
    if (!all.has(other) && there !== undefined && stays!.length < there.connected.length) copy.put({ ...there, connected: stays! })
  }
  const own: string[] = []
  for (const name of sent) {
    const to = from(here, name)!, there = copy.get(to)
    if (there?.connected.some(name => from(there, name) === here.name)) continue
    if (there !== undefined && to < here.name) copy.put({ ...there, connected: [...there.connected, nameFrom(scenarioOf(to) ?? '/', here.name)] })
    else own.push(name)
  }
  copy.put({ ...copy.get(here.name)!, connected: own })
  return undefined
}
const setRole = (role: RoleInCopy, sent: RoleForm): { readonly now: RoleInCopy; readonly was: RoleForm } => {
  const was = Object.fromEntries(Object.keys(sent).map(name => [name, role[name as keyof RoleInCopy] ?? null])) as RoleForm
  const { 'when left': letGo, 'at most': most, ...lists } = { ...role, ...sent }
  return { was, now: tidy<RoleInCopy>({
    for: lists.for ?? [], sees: lists.sees ?? [], requests: lists.requests ?? [], changes: lists.changes ?? [], 'taken by': role['taken by'],
    'when left': letGo ?? undefined, 'at most': most ?? undefined,
  }) }
}
const setSession = ({ on }: Doing, sent: SessionForm, anew: boolean): Refused | { readonly was: SessionForm } => {
  const { time, speed, ...says } = sent, was = { ...on.says, speed: on.speed, time: on.time }
  if (time !== undefined && !anew) return no('data',
    '"session.time" is set only together with "of" of "/": the time runs, and is not set alone.', 'Set "of" of "/" to start again.')
  const limits = limitsOf(on.given.limits ?? {}, { ...on.says, ...says, speed: 0 }),
    fast = tooFast(typeof limits === 'string' ? {} : limits, speed ?? 0)
  if (typeof limits === 'string') return no('limit', `"session" is refused: ${limits}.`, 'Say less than whoever runs the server.')
  if (fast !== undefined) return fast
  on.says = { ...on.says, ...says }, on.limits = limits
  if (speed !== undefined) on.speed = speed, on.runsAt = speed
  if (time !== undefined) on.time = time
  return { was: Object.fromEntries(Object.keys(sent).flatMap(name => { const x = was[name as keyof SessionForm]; return x === undefined ? []
    : [[name, x]] })) as SessionForm }
}

/** Sets what a use names, of one component. */
export const setOne = async (doing: Doing, here: InCopy, use: Use): Promise<Refused | Did> => {
  const { on, rights } = doing, { copy } = on, name = here.name, scenario = scenarioOf(name) ?? '/'
  if (use.session !== undefined && name !== '/') return no('data', '"session" is set of "/" only.', 'Request it of "/".')
  if (use.written !== undefined) return no('data', 'Lines are written by the session only.', 'Send it with no "written".')
  if (use.of !== undefined) return setOf(doing, here, use)
  const was: Mutable = {}
  let now = here
  if (use.at !== undefined) was.at = here.at ?? NO_PLACE, now = { ...now, at: use.at }
  if (use.parameters !== undefined) {
    const not = fitting(here.definition.parameters, use.parameters, 'the parameter')
      ?? namesWrong(doing, here.definition.parameters, use.parameters, scenario)
    if (not !== undefined) return not
    const set = setData(here, 'parameters', use.parameters)
    was.parameters = set.was, now = { ...now, parameters: set.now }
  }
  if (use.variables !== undefined) {
    for (const [variable, x] of Object.entries(use.variables)) {
      const faults = variableFaults(here.definition.variables, variable, x), end = through(copy, here, 'variables', variable)
      if (faults === undefined) return no('data',
        `the variable "${variable}" is not known; known: ${Object.keys(here.definition.variables ?? {}).join(', ') || 'none'}`, FIT)
      if (faults.length > 0) return no('data', faults.map(fault => `${fault.in}: ${fault.why}`).join('; '), FIT)
      if (here.link !== undefined && end !== undefined)
        return no('data', `"${variable}" is shown through a link, and is no variable of its own.`, 'Set it of the component the link leads to.')
    }
    const set = setData(here, 'variables', use.variables)
    was.variables = set.was, now = { ...now, variables: set.now }
  }
  if (use.role !== undefined) {
    if (here.role === undefined) return no('data', `${name} is no role: a role is a component whose definition says so.`,
      'Take in a role, or set another component.')
    const set = setRole(here.role, use.role)
    was.role = set.was, now = { ...now, role: set.now }
  }
  if (use.link !== undefined) {
    const { link: _link, ...rest } = now
    was.link = here.link ?? null, now = use.link === null ? rest : { ...rest, link: use.link }
  }
  copy.put(now)
  if (use.connected !== undefined) {
    const more = use.connected.find(name => { const to = from(here, name); return to !== undefined && !rights.sees(to)
      && !nearIn(copy).connected.get(here.name)?.includes(to) })
    if (more !== undefined) return no('role',
      `The role ${rights.role} may not see ${from(here, more)}: no request gives more than the role has.`, 'Send a name the role sees.')
    was.connected = (nearIn(copy).connected.get(name) ?? []).map(other => nameFrom(scenario, other))
    const not = connect(doing, copy.get(name)!, use.connected)
    if (not !== undefined) return not
  }
  if (use.session !== undefined) { const set = setSession(doing, use.session, false); if ('done' in set) return set; was.session = set.was }
  const over = tooMuch(copy, rights, now, here)
  if (over !== undefined) return refusedFor(() => true, [over], 'Send what the role has itself, or tell whoever gave you the task.')
  if (use.contains === undefined) return { now: use, was }
  const inside: { [name: string]: Use | null } = {}
  for (const [inner, one] of Object.entries(use.contains)) {
    const there = copy.get(inScenario(name, inner))
    if (there === undefined && one === null) continue
    const did = there === undefined ? await takeIn(doing, copy.get(name)!, { name: inner, ...one! }) : one === null
      ? await takeOut(doing, there) : await setOne(doing, there, one)
    if ('done' in did) return did
    const { name: _name, ...before } = did.was ?? {}
    inside[inner] = did.was === null ? null : before
  }
  return { now: use, was: { ...was, contains: inside } }
}

/** A new copy of a definition stands where the component was (75). Of "/", the session starts again (76). */
const setOf = async (doing: Doing, here: InCopy, use: Use): Promise<Refused | Did> => {
  const { on, rights } = doing, { copy } = on, name = here.name, top = name === '/', { session, ...sent } = use
  const before = await useNow(on, name), around = copy.get(scenarioOf(name) ?? '')
  const beforeSession: SessionForm = { ...on.says, time: on.time, speed: on.speed }
  if (top) {
    const said = await on.reader.whole(use.of!, doing.who)
    if (typeof said === 'string') return no('name', `${said}.`, 'Look at the definitions you may see.')
    const says = said.definition.session ?? {}, { time: _time, speed: _speed, ...rest } = says, limits = limitsOf(on.given.limits ?? {}, says)
    if (typeof limits === 'string') return no('limit', `${said.definition.name}: ${limits}.`, 'Mend the definition.')
    on.says = rest, on.limits = limits, on.time = says.time ?? 0, on.speed = says.speed ?? 1, on.runsAt = on.speed
    const set = session === undefined ? undefined : setSession(doing, session, true)
    if (set !== undefined && 'done' in set) return set
  }
  const gone = dropFrom(copy, name), at = top ? sent.at : sent.at ?? here.at
  const grown = await grow(growing(doing), name, { ...sent, ...(at === undefined ? {} : { at }) })
  if (grown.refused.length > 0) return refusedFor(rights.sees, grown.refused)
  putIn(copy, grown.here)
  const takes = around?.definition.takes
  if (takes !== undefined && !takes.some(taken => grown.here[0]!.ofs.includes(plainName(taken))))
    return no('data', `${around!.name} takes only ${takes.join(', ')}.`, 'Set "of" to one of these.')
  const left: string[] = []
  for (const old of gone) {
    const now = copy.get(old.name), agents = old.role?.['taken by'] ?? []
    if (agents.length === 0) continue
    // Whoever has a role still has it if the role is there again. Else, of "/", it is gone; of a component, a role that is taken is not
    // taken out (52).
    if (now?.role !== undefined) copy.put({ ...now, role: { ...now.role, 'taken by': agents } })
    else if (top) left.push(old.name)
    else return no('role', `The role ${old.name} is taken, and would not be there any more.`, 'Let whoever has it leave first.')
  }
  const olds = new Map(gone.map(one => [one.name, one]))
  for (const one of grown.here) {
    const old = olds.get(one.name), over = tooMuch(copy, rights, one, old?.role && one.role && same(old.role.for, one.role.for)
      ? { ...one, role: { ...old.role, for: one.role.for } } : undefined)
    if (over !== undefined) return refusedFor(() => true, [over], 'Set it from a role that has as much.')
  }
  const told = [...grown.told.map(one => `${one.component}: ${one.why}.`),
    ...left.map(role => `The role ${role} is not there any more: whoever had it has it no longer.`)].join(' ')
  const now: Use = { ...use, of: grown.here[0]!.of }
  return { now: top ? { ...now, session: { ...use.session, time: on.time, speed: on.speed } } : now, was: top
    ? { ...before, session: beforeSession } : before, ...(told === '' ? {} : { told }) }
}
