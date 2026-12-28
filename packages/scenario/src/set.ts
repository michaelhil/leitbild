// The action `set` (75, 76, 98): what is named changes, together or not at all. Everything here works on the copy inside one change.

import { tooMuch } from './check.ts'
import { type Did, type Doing, growing, refusedFor, wasTold } from './change.ts'
import { type InCopy, type RoleInCopy, dropFrom, putIn, takesNot } from './copy.ts'
import { type Data, type Fault, type Named, same, saidOf, tidy } from './data.ts'
import type { Definition, Line, Refused, RoleForm, SessionForm, Use } from './form.ts'
import { asUse, grow, variableFaults } from './grow.ts'
import type { Inside } from './inside.ts'
import { useNow } from './keep.ts'
import { limitsOf, no, tooFast } from './limits.ts'
import { inScenario, keptTime, nameFrom, plainName, scenarioOf, withNoVariable } from './names.ts'
import { from, nearIn, through } from './near.ts'
import { endRequests } from './open.ts'
import { namesIn } from './rights.ts'
import { type Spec, fits } from './spec.ts'
import { takeIn, takeOut, withCarried } from './take.ts'
import { timeInWords } from './text.ts'
import { type Undone, wentOver } from './undone.ts'
import { useOver } from './whole.ts'

type Mutable = { -readonly [name in keyof Use]: Use[name] }
const NO_PLACE = { pos: [0, 0, 0], turn: 0 } as const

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
/** A name in data that was sent is seen from the role (50). */
const namesNotSeen = ({ rights }: Pick<Doing, 'rights'>, specs: Named<Spec> | undefined, sent: Named<Data>, scenario: string): Refused | undefined => {
  const hidden = namesIn(specs, sent, scenario).map(({ to }) => withNoVariable(to)).find(name => !rights.sees(name))
  return hidden === undefined ? undefined
    : no('role', `The role ${rights.role} may not see ${hidden}: no request gives more than the role has.`, 'Send a name the role sees.')
}
/** And it leads somewhere (11): looked at after that, so that nobody learns what is not theirs. */
export const namesWrong = ({ on, rights }: Pick<Doing, 'on' | 'rights'>, specs: Named<Spec> | undefined, sent: Named<Data>,
  scenario: string): Refused | undefined => {
  const not = namesNotSeen({ rights }, specs, sent, scenario)
  if (not !== undefined) return not
  for (const { under, to } of namesIn(specs, sent, scenario)) {
    const [component, variable] = to.split('.') as [string, string | undefined], there = on.copy.get(component)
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

const atSpeed = (speed: number, stands: string, other = ''): string => (speed === 0 ? stands : `${other}× ${speed}`)
/** Of a use that sets the speed and nothing else: what is said of it, done and tried. */
const speedInWords = (use: Use, was = 1): Pick<Did, 'says'> => {
  const speed = use.session?.speed
  return speed === undefined || Object.keys(use).length > 1 || Object.keys(use.session!).length > 1 ? {} : { says: [
    `${atSpeed(speed, 'Stands')} now. ${atSpeed(was, 'It stood', 'It was ')}.`,
    `${atSpeed(speed, 'It would stand', 'It would be ')}. ${atSpeed(was, 'It stands', 'It is ')} now.`] }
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
      ?? namesNotSeen(doing, here.definition.parameters, use.parameters, scenario)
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
  const told = wasTold(doing, here, was)
  if (use.contains === undefined) return { now: use, was: told, ...speedInWords(use, was.session?.speed) }
  const inside: { [name: string]: Use | null } = {}, more: string[] = []
  for (const [inner, one] of Object.entries(use.contains)) {
    const there = copy.get(inScenario(name, inner))
    if (there === undefined && one === null) continue
    const did = there === undefined ? await takeIn(doing, copy.get(name)!, { name: inner, ...one! }) : one === null
      ? await takeOut(doing, there) : await setOne(doing, there, one)
    if ('done' in did) return did
    if (did.told !== undefined) more.push(did.told)
    const { name: _name, ...before } = did.was ?? {}
    inside[inner] = did.was === null ? null : before
  }
  return { now: use, was: { ...told, contains: inside }, ...(more.length > 0 ? { told: more.join(' ') } : {}) }
}

/** Once the session has started again (76): every request that stayed open ends, at the time it was till then. The engines are others now,
 *  and hear nothing of what was requested before. What one said it carries out later is as it was then. */
export const startedAgain = (on: Inside, of: string, till: number): void => {
  const back = on.goesBackTo.find(one => plainName(one.name) === plainName(of))
  endRequests(on, 'all', till)
  on.heard = [], on.keptAt = on.time, on.goesBackTo = on.goesBackTo.map(one => ({ ...one, left: one.time > on.time }))
  if (back !== undefined) on.carriedOut = [...back.carriedOut]
}
/** Whether the lines that came with the scenario this session was started from are those of the scenario it is set to: then it is that one
 *  again, and they count (73). */
const cameWith = (on: Inside, scenario: Definition): boolean => {
  const all = ({ written = [], contains = {} }: Use): readonly Line[] => [...written, ...Object.values(contains).flatMap(use => (use === null ? [] : all(use)))]
  const brings = new Map(all(scenario as Use).map(line => [line.n, line])), came = on.lines.filter(line => line.n < on.firstLine)
  for (const log of nearIn(on.copy).engines) for (const line of on.logs.read(log)) { if (line.n >= on.firstLine) break; came.push(line) }
  return came.every(({ n, time, component, action }) => { const is = brings.get(n); return is?.time === time && is.component === component && is.action === action })
}
/** A new copy of a definition stands where the component was (75). Of "/", the session starts again (76), or is set back to what it kept
 *  of itself: then it is of the scenario it was of, and not of what it kept, which is let go in time. */
const setOf = async (doing: Doing, here: InCopy, use: Use): Promise<Refused | Did> => {
  const { on, rights } = doing, { copy } = on, name = here.name, top = name === '/', { session, ...sent } = use
  const itself = top && keptTime(use.of!)?.session === on.name ? await on.reader.read(use.of!) : undefined
  // Of "/", the answer and the line hold what it was set to and the times, and not all that was: that may be many thousand signs.
  const carried = top ? '' : await withCarried(on, name), before = top ? {} : await useNow(on, name, (one, use) => wasTold(doing, one, use)), around = copy.get(scenarioOf(name) ?? '')
  let own: Definition | undefined
  const beforeSession: SessionForm = { ...on.says, time: on.time, speed: on.speed }
  if (top) {
    const said = await on.reader.whole(itself ?? use.of!, itself ? undefined : doing.who)
    if (typeof said === 'string') return no('name', `${said}.`, 'Look at the definitions you may see.')
    own = said.definition
    const says = own.session ?? {}, { time: _time, speed: _speed, 'last line': _lastLine, ...rest } = says, limits = limitsOf(on.given.limits ?? {}, says)
    if (typeof limits === 'string') return no('limit', `${said.definition.name}: ${limits}.`, 'Mend the definition.')
    on.says = rest, on.limits = limits, on.time = says.time ?? 0
    // Set back, everything is as it was then but the speed: whoever goes back may have slowed down to act, and it stays so.
    on.speed = itself ? Math.min(on.speed, limits.speed ?? Infinity) : says.speed ?? 1, on.runsAt = on.speed
    const set = session === undefined ? undefined : setSession(doing, session, true)
    if (set !== undefined && 'done' in set) return set
  }
  const gone = dropFrom(copy, name), at = top ? sent.at : sent.at ?? here.at
  const { who, ...growsBy } = growing(doing), { of: _of, ...more } = sent, says: Use = { ...sent, ...(at === undefined ? {} : { at }) }
  if (itself !== undefined) doing.wasSo = true
  const grown = itself === undefined ? await grow({ ...growsBy, ...(who === undefined ? {} : { who }) }, name, says)
    : await grow({ ...growsBy, goesOn: true }, name, useOver(asUse(itself), more)!)
  if (grown.refused.length > 0) return refusedFor(rights.sees, grown.refused)
  putIn(copy, grown.here)
  if (own !== undefined) {
    // Kept under the session's name it says its last line. Another scenario's lines say nothing of this session's.
    const isOwn = plainName(use.of!).startsWith(`session/${on.name}/`), was: Undone = on.undone
    doing.over = { was, kept: (isOwn ? own.session?.['last line'] : undefined) ?? (cameWith(on, own) ? on.firstLine - 1 : -1) }
    // An engine that starts now reads the lines that count from here on.
    on.undone = wentOver(doing.over, on.lines, on.count, on.count + 1)
  }
  const takenNot = around && takesNot(around, grown.here[0]!.ofs)
  if (takenNot !== undefined) return no('data', `${takenNot}.`, 'Set "of" to one of these.')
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
  const told = [...(carried === '' ? [] : [carried]), ...grown.told.map(one => `${one.component}: ${one.why}.`),
    ...left.map(role => `The role ${role} is not there any more: whoever had it has it no longer.`)].join(' ')
  const till = beforeSession.time!, to = timeInWords(on.time, on.says.date)
  if (itself !== undefined) {
    const at = (time: number): Use => ({ session: { time } }), from = timeInWords(till, beforeSession.date, on.time)
    const says = (tried: boolean): string => `${tried ? 'It would go' : 'Went'} ${on.time > till ? 'forward again' : 'back'} to ${to}. It ${tried ? 'is' : 'was'} ${from}.`
    return { now: at(on.time), was: at(till), says: [says(false), says(true)], ...(told === '' ? {} : { told }) }
  }
  const { of } = grown.here[0]!, also = told === '' ? {} : { told }
  if (!top) return { now: { ...use, of }, was: before, ...also }
  const from = timeInWords(till, beforeSession.date, on.says.date === beforeSession.date ? on.time : undefined)
  return { now: { of, session: { time: on.time, speed: on.speed } }, was: { of: here.of, session: { time: till, speed: beforeSession.speed! } }, ...also, says: [
    `Set to ${of}, at ${to}. It was ${from}.`, `It would be set to ${of}, at ${to}. It is ${from}.`] }
}
