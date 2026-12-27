// A request is carried out, whole or not at all, and written down with its answer as a line (59, 62, 94 to 106).

import { type Changed, change, engineName, isRefused } from './change.ts'
import type { InCopy } from './copy.ts'
import { type Data, type Named, same, saidOf, tidy } from './data.ts'
import { type Requested, isRefusal } from './engine.ts'
import { byName, call, carriesAll, carryLater, end, give, gone, readFor, round, running, started } from './engines.ts'
import { type Answer, type At, type Done, type Line, type Refused, type Use, checkAtSent } from './form.ts'
import type { RequestSent } from './given.ts'
import { type Inside, comes } from './inside.ts'
import { kept } from './keep.ts'
import { no, sizeOf, tooMany, tooManyLines } from './limits.ts'
import { cutLogs, lastLine, next } from './lines.ts'
import { TELL, notSeen, roleFor } from './look.ts'
import type { Keep, Leave, TakeIn } from './messages.ts'
import { isIn, scenarioOf } from './names.ts'
import { nearIn, through } from './near.ts'
import { endRequest, endRequests, keyOf } from './open.ts'
import { type Rights, fullNames } from './rights.ts'
import { type Did, type Doing, fitting, namesWrong, setOne } from './set.ts'
import { inWords } from './told.ts'
import { goneTo, leave, take, takeIn, takeOut } from './take.ts'
import { pointFrom } from './where.ts'
import type { Who } from './whole.ts'

/** What is needed of a request to carry it out. An engine's comes from no message. */
export type Request = Omit<RequestSent, 'open'>

export const addLine = (on: Inside, line: Omit<Line, 'n' | 'time'>, time = on.time): Line => {
  const whole = tidy<Line>({ n: next(on), time, ...line } as Line)
  on.lines.push(whole)
  cutLogs(on)
  return whole
}
/** What engines read of a line, with full names in what was sent. A request that a link passed on they read of both components. */
export const heardOf = (on: Inside, line: Line, more: { readonly carriedBy?: string; readonly request?: Requested }): void => {
  if (line.tried || line.action === undefined || line.answer === undefined) return
  const here = on.copy.get(line.component), answer = line.answer, tells = answer.done ? answer.tells : undefined
  const one = {
    n: line.n, action: line.action, done: answer.done, component: line.component,
    with: more.request?.component === line.component ? more.request.with : fullNames(saidOf(here?.definition.actions, line.action)?.with,
      line.with ?? {}, scenarioOf(line.component) ?? '/'),
    ...(line.from === undefined ? {} : { from: line.from }), ...(tells === undefined ? {} : { tells }),
      ...(more.carriedBy === undefined ? {} : { carriedBy: more.carriedBy }),
  }
  on.heard.push(one)
  const { request } = more
  if (request !== undefined && request.component !== line.component)
    on.heard.push({ ...one, component: request.component, action: request.action, with: request.with })
  if (request !== undefined && answer.done && (answer.time ?? 0) > line.time)
    on.carriedOut.push({ n: line.n, action: request.action, with: request.with })
}

/** What carrying out gives beside the answer: where a link passed it on to, and which engine did it. */
type Carried = { readonly answer: Answer; readonly through?: string; readonly carriedBy?: string; readonly request?: Requested;
  readonly notWritten?: true }
const isSame = (line: Line, sent: Request): boolean => line.from === sent.from && line.component === sent.component && line.action === sent.action
  && same(line.with ?? {}, sent.with ?? {}) && line.tried === sent.tried

/** Carries out one request, and writes it down with its answer. A request with a name is carried out once (104). */
export const carry = async (on: Inside, who: Who, sent: Request, isEngine = false): Promise<Answer> => {
  comes(on, sent.from, who.agent)
  if (sent.once !== undefined) {
    const line = lastLine(on.lines, line => line.once === sent.once && line.by === who.agent)
    if (line !== undefined || on.openRequests.has(keyOf(who.agent, sent.once)))
      return line !== undefined && isSame(line, sent) ? { ...line.answer!, n: line.n, time: line.answer!.time ?? line.time }
      : no('message', `The name "${sent.once}" belongs to another request of yours.`, 'Give this request a name of its own.')
  }
  const over = sent.action === 'end' ? undefined : (isEngine ? undefined : tooMany(on, who.agent)) ?? tooManyLines(on)
  if (over !== undefined) return over
  const time = on.time, done = await carried(on, who, sent)
  if (done.notWritten) return done.answer
  const line = addLine(on, tidy<Omit<Line, 'n' | 'time'>>({
    component: sent.component, by: who.agent, from: sent.from, action: sent.action, with: sent.with ?? {}, answer: done.answer,
      once: sent.once, tried: sent.tried, through: done.through,
  }), time)
  heardOf(on, line, done)
  await requestsOfEngines(on)
  return shorter(on, { ...done.answer, n: line.n, time: done.answer.time ?? on.time })
}
// MODEL: forms 11 says how a look is cut. The answer to a request that is above the limit leaves out what was, and says so.
const shorter = (on: Inside, answer: Answer): Answer => {
  if (!answer.done || sizeOf(answer) <= (on.limits.answer ?? Infinity)) return answer
  const { was: _was, now: _now, ...rest } = answer
  return { ...rest, told: 'It was done. What was and what is now are more than one answer holds: look at the component. Its line has both.' }
}
/** What the engines requested is carried out once what they computed is written (61). */
export const requestsOfEngines = async (on: Inside): Promise<void> => {
  // An engine that requests again because of each answer would never let the session go on: it stands.
  for (let count = 0; on.waiting.length > 0; count += 1) {
    const [engine, request] = on.waiting.shift()!
    if (count < 1000) { await carry(on, { agent: `engine ${engine}` }, request, true); continue }
    on.waiting.length = 0
    const here = on.copy.get(engine)
    if (here?.engine) on.copy.put({ ...here, engine: { ...here.engine, stands: { time: on.time, why: 'it requests without end' } } })
  }
}

const carried = async (on: Inside, who: Who, sent: Request): Promise<Carried> => {
  const { component: name, action } = sent, tried = sent.tried === true, only = (answer: Answer): Carried => ({ answer })
  const found = sent.from === undefined ? undefined : roleFor(on, who.agent, sent.from)
  if (found !== undefined && 'done' in found) return only(found)
  if (action === 'take') return only(found === undefined ? take(on, who.agent, name, tried) : notSeen(on, found.rights, name)
    ?? take(on, who.agent, name, tried))
  if (action === 'leave') {
    const { who: other } = (sent.with ?? {}) as Leave
    return only((found && notSeen(on, found.rights, name)) ?? leave(on, who.agent, name, tried, other, found?.rights.changes(name)))
  }
  // End is requested from a role that may change "/", or with no role by whoever started the session (81).
  if (action === 'end') return only(name === '/' && (found === undefined ? who.agent === on.startedBy : found.rights.changes('/'))
    ? { done: true, told: `The session ${on.name} can be ended.` }
    : no('role', 'A session is ended by the request end of "/", from a role that may change "/", or with no role by whoever started it.', TELL))
  if (found === undefined) return only(no('message', `"${action}" is requested from a role.`, 'Say "from" too.'))
  const { rights, role } = found, not = notSeen(on, rights, name)
  if (not !== undefined) return only(not)
  const here = on.copy.get(name)!, doing: Doing = { on, who, rights }
  if (action !== 'set' && action !== 'keep' && action !== 'take in' && action !== 'take out')
    return rights.requests(name) ? ownAction(on, here, sent, rights)
      : only(no('role', `The role ${rights.role} may not request ${action} of ${name}.`, TELL))
  if (!rights.changes(name)) return only(no('role', `The role ${rights.role} may not change ${name}.`, TELL))
  if (action === 'keep') return only(await keep(on, who, { rights, role }, name, sent.with as unknown as Keep, tried))
  if (action === 'set') return only(await changed(on, name, tried, rights, () => setOne(doing, on.copy.get(name)!, sent.with as Use)))
  if (action === 'take out') return only(await changed(on, name, tried, rights, () => takeOut(doing, on.copy.get(name)!)))
  const what = sent.with as unknown as TakeIn, full = name === '/' ? `/${what.name}` : `${name}/${what.name}`
  return only(await changed(on, full, tried, rights, () => takeIn(doing, on.copy.get(name)!, what), what.component === undefined ? undefined
    : () => goneTo(on, what.component!, full)))
}

/** Makes a change and says what is now so and what was (97), and what else it changed (99). */
const changed = async (on: Inside, name: string, tried: boolean, rights: Rights, does: () => Promise<Refused | Did>,
  settled?: () => void): Promise<Answer> => {
  let did: Did | undefined
  const logs = nearIn(on.copy).engines
  const made: Refused | Changed = await change(on, async () => { const x = await does(); if (isRefused(x)) return x; did = x; return undefined }, {
    tried, sees: rights.sees,
    // A log that went takes its lines along.
    settled: () => { settled?.(); for (const log of logs) if (on.copy.get(log)?.engine === undefined) on.logs.drop(log) },
  })
  if (isRefused(made)) return made
  const { now, was, told } = did!, moved = new Map<string, string[]>()
  for (const [component, engine] of made.moved)
    moved.set(engine !== undefined && rights.sees(engine) ? engine : '', [...moved.get(engine ?? '') ?? [], component])
  const by = [...moved].map(([engine, all]) =>
    ` Moved now by ${engine === '' ? 'no engine this role sees' : engine}: ${all.slice(0, 20).join(', ')}${all.length > 20 ? ` and ${all.length - 20} more` : ''}.`).join('')
  const is = tried ? 'It would be' : 'Now', it = tried ? 'can be' : 'is'
  const what = now === null ? `${name} ${it} taken out.` : was === null ? `${name} ${it} taken in.` : inWords(is, now, was)
  const text = `${what}${told === undefined ? '' : ` ${told}`}${by}`
  return { done: true, told: text, now, was, ...(made.faults.length > 0 ? { faults: made.faults } : {}) }
}
const keep = async (on: Inside, who: Who, from: { readonly rights: Rights; readonly role: InCopy }, name: string, sent: Keep,
  tried: boolean): Promise<Answer> => {
  if (!tried) {
    if (name === '/') endRequests(on, 'all')
    await round(on, on.time, 'once more')
  }
  // What engines carry beside their variables is written into what is kept, and not left in the session.
  const journal = on.copy.begin(), waits = on.later.length, engines = nearIn(on.copy).engines.filter(engine => isIn(engine, name))
  const not = (await carriesAll(on, engines))[0], made = not === undefined ? await kept(on, who, from, name, sent) : undefined
  journal.back(), on.later.length = waits
  if (made === undefined) return no('engine', `${engineName(from.rights.sees, not!.engine)} cannot give what it carries: ${not!.why}`,
    'Try again, or take the engine out.')
  if ('done' in made) return made
  const root = on.copy.get(name)!, lost = name !== '/' && (root.link !== undefined || root.connected.length > 0)
    ? ' Its own link and connections are not kept: a definition has none.' : ''
  if (tried) return { done: true, told: `It would be kept as ${sent.as}.${lost}` }
  const full = await on.given.definitions.write(made)
  return { done: true, told: `Kept as ${full}.${lost}`, seen: [{ name: full, means: sent.means }] }
}

const isWhere = (x: Data | undefined): x is Data & At => checkAtSent(x).faults === undefined
/** A component's own action: carried out by the engine that moves it, an engine's by itself, or through its link (95). */
export const ownAction = async (on: Inside, here: InCopy, sent: Request, rights: Rights | undefined): Promise<Carried> => {
  const { copy } = on, sees = rights?.sees ?? (() => true), name = here.name, action = sent.action,
    spec = saidOf(here.definition.actions, action), sentWith = sent.with ?? {}
  const refuse = (because: Refused['because'], why: string, instead: string): Carried => ({ answer: no(because, why, instead) })
  if (spec === undefined) return refuse('name', `${name} offers no action "${action}".`,
    `It offers: ${Object.keys(here.definition.actions ?? {}).join(', ') || 'none of its own'}.`)
  const last = through(copy, here, 'actions', action)
  if (last === undefined) return refuse('engine', `Its link leads "${action}" nowhere.`, 'Set its link anew.')
  const at = last.at, passed = at === here ? {} : { through: at.name }, engine = at.engine ? at.name : nearIn(copy).movedBy.get(at.name),
    scenario = scenarioOf(name) ?? '/'
  if (engine === undefined) return { ...refuse('engine',
    `No engine moves ${sees(at.name) ? at.name : 'it'}, so nothing carries out its actions.`,
    'Take it in inside an engine that moves its definition or beside one, or link it.'), ...passed }
  const stands = copy.get(engine)!.engine!.stands, runs = running(on, engine)
  // A refusal because of an engine that stands says what to do (38).
  if (stands !== undefined || runs?.engine.carryOut === undefined) return { ...refuse('engine',
    stands === undefined ? `${engineName(sees, engine)} carries out no action.`
      : `${engineName(sees, engine)} stands since ${stands.time}: ${stands.why}`,
    'Take the engine out, set its "of" to begin that part anew, or tell whoever gave you the task.'), ...passed }
  const not = fitting(spec.with, sentWith, `sent with ${action}:`) ?? (rights && namesWrong({ on, rights }, spec.with, sentWith, scenario))
    ?? (at === here ? undefined : fitting(saidOf(at.definition.actions, last.name)?.with, sentWith, `sent with ${action}:`))
  if (not !== undefined) return { answer: not, ...passed }
  // What is sent to say where is counted from the component it names, or from this one, and told counted from "/" (102).
  const where: { [name: string]: At } = {}
  for (const [under, x] of Object.entries(sentWith)) if (saidOf(spec.with, under)?.sort === 'data' && isWhere(x)) {
    const from = x.from === undefined ? name : fullNames({ from: { means: '', sort: 'name' } }, { from: x.from }, scenario).from as string
    if (!sees(from)) return refuse('role', `The role ${rights!.role} may not see ${from}.`, TELL)
    if (!copy.has(from)) return refuse('name', `There is no component ${from} to count from.`, 'Name one that is there, or leave "from" out.')
    where[under] = pointFrom(copy, from, x)
  }
  const request: Requested = {
    component: at.name, action: last.name, with: fullNames(spec.with, sentWith, scenario),
      ...(sent.from === undefined ? {} : { from: sent.from }), ...(sent.tried ? { tried: true } : {}),
    ...(Object.keys(where).length > 0 ? { where } : {}),
  }
  const journal = copy.begin(), waits = on.later.length, gave = await call(on, () => runs.engine.carryOut!(request, readFor(on, engine))),
    before = at.variables
  const why = isRefusal(gave) ? gave.why : await give(on, engine, gave)
  const isSo = copy.get(at.name)?.variables ?? {}, now = Object.keys(isSo).filter(variable =>
    !same(isSo[variable], saidOf(before, variable))), fresh = started(on, journal.before)
  if (why !== undefined || sent.tried) journal.back(), on.later.length = waits, await end(on, fresh)
  else journal.stay(), await end(on, gone(on, journal.before)), carryLater(on)
  if (isRefusal(gave) || why !== undefined)
    return { ...refuse('engine', `${engineName(sees, engine)} refuses: ${why}`, (isRefusal(gave) ? gave.instead : undefined)
      ?? 'Look at the component: it says what may be requested of it.'), ...passed }
  const own = (variable: string): string => (at === here ? variable
    : Object.entries(here.link!.as ?? {}).find(([mine]) => through(copy, here, 'variables', mine)?.name === variable)?.[0] ?? variable)
  const isNow = Object.fromEntries(now.map(variable => [own(variable), isSo[variable]!])),
    was = Object.fromEntries(now.map(variable => [own(variable), saidOf(before, variable) ?? null]))
  const says = gave.told ?? (now.length > 0 ? inWords(sent.tried ? 'It would be' : 'Now', { variables: isNow }, { variables: was })
    : `${sent.tried ? 'It would be done' : 'Done'}: ${action}.`)
  const points = Object.entries(where).map(([under, point]) => ` "${under}" is ${JSON.stringify(point)}, counted from "/".`).join('')
  const answer = tidy<Answer>({
    done: true, told: `${at === here ? '' : `Passed on as ${last.name}. `}${says}${points}`, now: now.length > 0 ? { variables: isNow } : undefined,
    was: now.length > 0 ? { variables: was } : undefined, tells: gave.tells, time: gave.time,
  } as Done)
  return { answer, ...passed, carriedBy: engine, request }
}
/** A request that stays open (105): sent the first time, sent again with other data, or, with no `open`, sent to end it. */
export const carryOpen = async (on: Inside, who: Who, sent: RequestSent, until: AbortSignal | undefined): Promise<Answer> => {
  const key = keyOf(who.agent, sent.once!), open = on.openRequests.get(key), { open: _open, ...request } = sent
  if (open !== undefined && (open.from !== sent.from || open.component !== sent.component || open.action !== sent.action))
    return no('message', `The name "${sent.once}" belongs to another request of yours.`, 'Give this request a name of its own.')
  if (open === undefined && (sent.tried || on.lines.some(line => line.once === sent.once && line.by === who.agent))) return carry(on, who, request)
  comes(on, sent.from, who.agent)
  const over = open === undefined ? tooMany(on, who.agent) ?? tooManyLines(on) : undefined
  if (over !== undefined) return over
  const last = !sent.open && open !== undefined && same(open.with, sent.with ?? {})
  if (!last) {
    const done = await carried(on, who, request)
    if (open === undefined && (!done.answer.done || until?.aborted)) {
      const line = addLine(on, tidy<Omit<Line, 'n' | 'time'>>({
        component: sent.component, by: who.agent, from: sent.from, action: sent.action, with: sent.with ?? {},
        answer: done.answer, once: sent.once, through: done.through }))
      heardOf(on, line, done)
      return { ...done.answer, n: line.n, time: done.answer.time ?? line.time }
    }
    on.openRequests.set(key, tidy({
      who, from: sent.from!, component: sent.component, action: sent.action, once: sent.once!, with: sent.with ?? {}, answer: done.answer,
        through: done.through, carriedBy: done.carriedBy,
    }) as never)
    await requestsOfEngines(on)
    if (sent.open) return { ...done.answer, n: on.count, time: done.answer.time ?? on.time }
  }
  const answer = endRequest(on, key)!
  await requestsOfEngines(on)
  return answer
}
/** The definitions the agent kept from this session, which stay when it ends (80): its lines of `keep` say them. */
export const staysOf = async (on: Inside, who: Who): Promise<string[]> => {
  const names = on.lines.flatMap(line => (line.action === 'keep' && line.answer?.done && Array.isArray(line.answer.seen)
    ? line.answer.seen.map(one => (one as Named<Data>).name as string) : []))
  const mine = [...new Set(names)].filter(name => who.keeps !== undefined && name.startsWith(`agent/${who.keeps}/`)).sort(byName),
    there: string[] = []
  for (const name of mine) if (await on.given.definitions.find(name) !== undefined) there.push(name)
  return there
}
