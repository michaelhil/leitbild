// Start a session in memory: what a test of an engine, of a view and of a server is written against.
// A first, plain body. What it does not carry out yet it refuses, and says so: it never answers as if it had. The README lists both.
// The session has no time of its own making: real seconds pass when `pass` says so, and its name is given.

import { type Data, type Fault, type Named, same, saidOf, tidy } from './data.ts'
import { type InCopy, copyOf } from './copy.ts'
import { type Computed, type Engine, type EngineCode, type EngineRequest, type Later, type Read, type Refusal, type Requested, isRefusal } from './engine.ts'
import type { Answer, AnswerFault, Because, Definition, Line, Listed, Refused, RoleForm, Seen, SessionForm, Use } from './form.ts'
import type { Agent, Given, RequestSent, Session, Started } from './given.ts'
import { type LookMessage, checkMessage } from './messages.ts'
import { fullName, isIn, isPart, readAgent, readDefinitionName, scenarioOf } from './names.ts'
import { type Spec, fits, sortOf } from './spec.ts'

type Sent = RequestSent
type List = 'sees' | 'requests' | 'changes'
const no = (because: Because, why: string, instead: string): Refused => ({ done: false, why, instead, because })
const notYet = (what: string): Refused => no('message', `Not carried out yet: ${what}.`, 'Do without it for now, or tell whoever gave you the task.')
const TELL = 'Request it from a role that may, or tell whoever gave you the task.'
const TAKE = 'Look at the session with no "from" to see its roles, and request "take" of one.'
const AROUND = 'Look at the scenario around it, and take the name from that look.'
const words = (faults: readonly Fault[]): string => faults.map(fault => `${fault.in}: ${fault.why}`).join('; ')
const shown = (x: unknown): string => JSON.stringify(x)

const agentOf = (agent: Agent): string => (typeof agent === 'string' ? agent : agent.agent)
/** The full names a text of the sort `name` leads to, for an engine, which reads no name from somewhere. */
const full = (specs: Named<Spec> | undefined, said: Named<Data>, from: string): Named<Data> => {
  const one = (x: Data): Data => (typeof x === 'string' ? fullName(from, x) ?? x : x)
  return Object.fromEntries(Object.entries(said).map(([name, x]) => {
    const spec = saidOf(specs, name), sort = spec && sortOf(spec)
    return [name, sort === 'name' ? one(x) : Array.isArray(sort) && sort[0] === 'name' ? (x as Data[]).map(one) : x]
  }))
}
/** How a look with no session tells a session that rests to an agent, from the definition it was written as (87): undefined where
 *  the agent neither started it nor has a role in it. Nothing goes on for it. */
export const listedFrom = (written: Definition, agent: Agent): Listed | undefined => {
  const who = agentOf(agent), roles: string[] = []
  const walk = (name: string, use: { readonly role?: RoleForm; readonly contains?: Named<Use | null> }): void => {
    if (use.role?.['taken by']?.includes(who)) roles.push(name === '' ? '/' : name)
    for (const [inner, one] of Object.entries(use.contains ?? {})) if (one !== null) walk(`${name}/${inner}`, one)
  }
  walk('', written)
  return roles.length === 0 && written.session?.['started by'] !== who ? undefined
    : { name: written.name.split('#')[0]!.split('/')[1]!, scenario: written.of ?? '', is: 'resting', roles }
}

export const startSession = async (given: Given): Promise<Started> => {
  const name = given.name, by = agentOf(given.by), code = given.code ?? {}, step = given.step !== undefined && given.step > 0 ? given.step : 1
  if (!isPart(name) || !['person', 'ai'].includes(readAgent(by)?.is ?? '') || readDefinitionName(given.scenario) === undefined)
    return { answer: no('name', 'A session is started by a person or an AI, under a name of one part, from the name of a definition.', 'Say all three as the forms write them.') }
  const { copy, refused, told } = await copyOf(given.definitions, given.scenario), top = copy.get('/'), says = top?.definition.session ?? {}
  if (says.limits !== undefined) refused.push({ component: '/', why: 'not carried out yet: the limits of a session' })
  if (top?.definition.written !== undefined) refused.push({ component: '/', why: 'not carried out yet: a scenario that brings lines' })
  if (top === undefined || refused.length > 0) {
    const why = `The scenario ${given.scenario} does not start: ${refused.map(fault => `${fault.component}: ${fault.why}`).join('; ')}.`
    return { answer: { ...no(top === undefined ? 'name' : 'data', why, 'Mend what "faults" names, and start it again.'), faults: refused } }
  }

  let time = says.time ?? 0, speed = says.speed ?? 1, is: Session['is'] = 'running', left = 0, real = 0
  /** The real seconds at which each agent last looked or requested from each role. */
  const lastFrom = new Map<string, number>()
  const comes = (role: string | undefined, agent: string): void => { if (role !== undefined) lastFrom.set(`${role}\n${agent}`, real) }
  // MODEL: forms 6 does not say after how long a session is left where "after" is not said; here after 30 seconds.
  const whenLeft = { it: says['when left']?.it ?? 'rests', after: says['when left']?.after ?? 30 }
  const lines: Line[] = [], once = new Map<string, { readonly sent: string; readonly answer: Answer }>()
  /** The engines that run, each with the number of the last line it was told of. */
  const engines = new Map<string, { readonly engine: Engine; told: number }>()
  const waiting: (readonly [engine: string, request: EngineRequest])[] = []
  const sessionNow = (): SessionForm =>
    tidy<SessionForm>({ time, speed, date: says.date, 'when left': whenLeft, 'keep writes': says['keep writes'] ?? 'none', 'started by': by })

  // Connected is said at either of two components, and holds for both (13).
  const connected = new Map<string, Set<string>>()
  for (const here of copy.values()) for (const written of here.connected) {
    const there = fullName(scenarioOf(here.name) ?? '/', written)
    if (there !== undefined) for (const [a, b] of [[here.name, there], [there, here.name]] as const) connected.set(a, (connected.get(a) ?? new Set()).add(b))
  }
  /** The places of one list of a role as full names: they are read from where the role is (44). */
  const places = (role: InCopy, list: List): string[] => (role.role?.[list] ?? []).flatMap(place => fullName(scenarioOf(role.name) ?? '/', place) ?? [])
  const may = (role: InCopy | undefined, list: List, component: string): boolean => role !== undefined && places(role, list).some(place => isIn(component, place))
  const hasTaken = (agent: string, role: InCopy | undefined): boolean => role?.role?.['taken by'].includes(agent) === true
  /** Data against what a definition says of it, where it enters with a request (6). */
  const fitting = (specs: Named<Spec> | undefined, sent: Named<Data>, what: string): string | undefined => {
    for (const [word, data] of Object.entries(sent)) {
      const spec = specs?.[word], faults: Fault[] = []
      if (spec === undefined) return `${what} "${word}" is not known; known: ${Object.keys(specs ?? {}).join(', ') || 'none'}`
      if (data !== null) fits(spec, data, word, faults)
      if (faults.length > 0) return words(faults)
    }
    return undefined
  }

  // ───────── the engines ─────────

  /** Which engine carried out the request of a line: it does not read it again. */
  const carriedBy = new Map<number, string>()
  const withFull = (component: string, action: string, sent: Named<Data>): Named<Data> =>
    full(saidOf(copy.get(component)?.definition.actions, action)?.with, sent, scenarioOf(component) ?? '/')
  let count = 0
  const next = (): number => (count += 1)
  /** What an engine may read (29): itself, the scenario it is in, what is connected to what it moves, what a role it has taken sees. */
  const readFor = (engine: string): Read => {
    const around = scenarioOf(engine) ?? '/', from = engines.get(engine)?.told ?? 0
    const moves = [...copy.values()].filter(here => here.movedBy === engine).map(here => here.name)
    const roles = [...copy.values()].filter(here => hasTaken(`engine ${engine}`, here))
    const mayRead = (full: string): boolean =>
      full === engine || isIn(full, around) || moves.some(moved => connected.get(moved)?.has(full)) || roles.some(role => may(role, 'sees', full))
    return {
      engine, moves, computedTo: copy.get(engine)?.engine?.['computed to'] ?? time,
      component: at1 => {
        const here = mayRead(at1) ? copy.get(at1) : undefined
        return here && {
          of: here.of, ofs: here.ofs, properties: Object.fromEntries(Object.entries(here.definition.properties ?? {}).flatMap(([n, spec]) => (spec.is === undefined ? [] : [[n, spec.is]]))),
          parameters: full(here.definition.parameters, here.parameters, scenarioOf(at1) ?? '/'), variables: here.variables, connected: [...(connected.get(at1) ?? [])], contains: here.contains,
          ...(here.at ? { at: here.at } : {}), ...(here.role ? { taken: here.role['taken by'].length > 0 } : {}),
        }
      },
      file: async file => {
        const named = copy.get(engine)?.engine?.files.find(one => one.file === file)
        if (named === undefined) throw new Error(`its definition names no file "${file}"`)
        if (given.files === undefined) throw new Error(`no way was given to read its file "${file}"`)
        return given.files(named)
      },
      roles: roles.map(role => role.name), written: copy.get(engine)?.written ?? [],
      requested: lines.filter(line => line.n > from && line.action !== undefined && line.tried === undefined && carriedBy.get(line.n) !== engine && mayRead(line.component)).map(line => ({
        component: line.component, action: line.action!, with: withFull(line.component, line.action!, line.with ?? {}), done: line.answer!.done,
        ...(line.from ? { from: line.from } : {}), ...(line.answer!.done && line.answer!.tells !== undefined ? { tells: line.answer!.tells } : {}),
      })),
    }
  }
  /** Calls an engine's code and waits for it. Code that fails has refused (36).
   *  Not carried out yet: the real seconds an engine is waited for at most (37). That needs a port for real time, which nobody has named. */
  const call = async <T extends object>(does: () => Later<T | Refusal>): Promise<T | Refusal> => {
    try { return await does() }
    catch (failure) { return { done: false, why: `its code failed: ${failure instanceof Error ? failure.message : String(failure)}` } }
  }
  /** Writes what an engine gave into the copy: variables of itself and of the components it moves (27).
   *  Or says why it cannot be written; then nothing is. */
  const write = (engine: string, gave: Computed): string | undefined => {
    if (gave.takesIn !== undefined || gave.takesOut !== undefined) return 'not carried out yet: an engine that takes components in and out of itself'
    const all = Object.entries(gave.variables ?? {})
    for (const [component, variables] of all) {
      const here = copy.get(component), not = Object.keys(variables).find(variable => variable !== 'at' && here?.definition.variables?.[variable] === undefined)
      if (here === undefined || (component !== engine && here.movedBy !== engine)) return `it gave variables of ${component}, which it does not move`
      if (not !== undefined) return `it gave "${not}" of ${component}, and the definition ${here.of} has no such variable`
    }
    for (const [component, variables] of all) { const here = copy.get(component)!; here.variables = { ...here.variables, ...variables } }
    const own = copy.get(engine)!, wrote = Object.entries(gave.writes ?? {}).map(([component, variables]): Line => ({ n: next(), time: own.engine?.['computed to'] ?? time, component, variables }))
    if (wrote.length > 0 || gave.cuts !== undefined) own.written = [...(own.written ?? []).filter(line => gave.cuts === undefined || line.time >= gave.cuts), ...wrote]
    for (const { component, action, with: sent, from, why, instead } of gave.refuses ?? []) {
      const line = [...lines].reverse().find(line => line.component === component && line.action === action && line.from === from && same(withFull(component, action, line.with ?? {}), sent)
        && line.answer?.done === true && (line.answer.time ?? 0) > line.time && !lines.some(later => later.refuses === line.n))
      if (line !== undefined) lines.push({ n: next(), time, component, action, refuses: line.n, answer: no('engine', why, instead ?? 'Look at the component, and request it again.') })
    }
    waiting.push(...(gave.requests ?? []).map(request => [engine, request] as const))
    return undefined
  }
  /** Every engine that does not stand computes up to `to`, each on the variables as they were before (34). What they gave is
   *  written in the order of their names (61). An engine that refuses or fails stands, and everything else goes on (37).
   *  `once more`: only an engine that has not yet read everything requested computes (35). */
  const round = async (to: number, onceMore = false): Promise<void> => {
    const names = [...engines.keys()].filter(engine => copy.get(engine)!.engine!.stands === undefined && (!onceMore || readFor(engine).requested.length > 0)).sort(), upTo = count
    const all = await Promise.all(names.map(engine => call(() => engines.get(engine)!.engine.compute(to, readFor(engine)))))
    names.forEach((engine, i) => {
      const here = copy.get(engine)!.engine!, gave = all[i]!, why = isRefusal(gave) ? gave.why : write(engine, gave)
      engines.get(engine)!.told = upTo
      if (why === undefined) here['computed to'] = to
      else here.stands = { time, why }
    })
    time = to
    await requestsOfEngines()
  }
  /** What the engines requested is carried out after what they computed is written, in the order of the engines' names (61). */
  const requestsOfEngines = async (): Promise<void> => {
    for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) await carry(`engine ${next[0]}`, next[1])
  }
  /** An engine computes with no time passed, since the session has changed its components (35).
   *  A refusal is given back, and nothing of what it gave is written (36). An engine that stands is left out (38). */
  const atOnce = async (engine: string | undefined): Promise<Refusal | undefined> => {
    const here = engine === undefined ? undefined : copy.get(engine)?.engine, runs = engine === undefined ? undefined : engines.get(engine)
    if (engine === undefined || here === undefined || runs === undefined || here.stands !== undefined) return undefined
    const gave = await call(() => runs.engine.compute(here['computed to'] ?? time, readFor(engine))), why = isRefusal(gave) ? gave.why : write(engine, gave)
    runs.told = count
    return why === undefined ? undefined : { done: false, why, ...(isRefusal(gave) && gave.instead !== undefined ? { instead: gave.instead } : {}) }
  }
  /** Before a session ends, an engine that has not yet read everything requested computes once more (35). Each is told that it ends. */
  const ends = async (): Promise<void> => {
    await round(time, true)
    for (const { engine } of engines.values()) await call(async () => { await engine.end?.(); return {} })
    is = 'ended'
  }

  // ───────── a look ─────────

  const seenOf = (here: InCopy, role: InCopy): Seen => tidy<Seen>({
    name: here.name, of: here.of, at: here.at, link: here.link, connected: here.connected.length > 0 ? here.connected : undefined,
    parameters: here.parameters, variables: here.variables, role: here.role, session: here.name === '/' ? sessionNow() : undefined,
    engine: here.engine && tidy({ 'computed to': here.engine['computed to'], stands: here.engine.stands }),
    contains: here.contains.length === 0 ? undefined : Object.fromEntries(here.contains.map(inner => [inner.slice(inner.lastIndexOf('/') + 1), { of: copy.get(inner)!.of }])),
    'moved by': here.movedBy,
    'may be requested': may(role, 'requests', here.name) && (here.engine !== undefined || here.movedBy !== undefined) ? Object.keys(here.definition.actions ?? {}) : [],
    'may be changed': !may(role, 'changes', here.name) ? [] : here.name === '/' ? ['set', 'keep', 'take in', 'end']
      : ['set', 'keep', ...(here.definition.contains === undefined ? [] : ['take in']), 'take out'],
  })
  const look = (by: string, sent: LookMessage): Answer => {
    const not = (['word', 'as', 'open', 'after'] as const).find(word => sent[word] !== undefined), role = sent.from === undefined ? undefined : copy.get(sent.from)
    if (not !== undefined) return notYet(`a look with "${not}"`)
    // With no role: the roles of the session, and who may take each (86).
    if (sent.from === undefined) {
      const roles = [...copy.values()].filter(here => here.role !== undefined)
      return { done: true, n: count, time, seen: roles.map(here => ({ name: here.name, of: here.of, role: { for: here.role!.for.length > 0 ? here.role!.for : ['whoever started'] } })) }
    }
    if (role === undefined || !hasTaken(by, role)) return no('role', `You have not taken the role ${sent.from}.`, TAKE)
    const sees = (full: string): boolean => may(role, 'sees', full), at = sent.component, here = at === undefined ? undefined : copy.get(at)
    // MODEL: 91 gives a look at one component "its last lines" and no number of them; here all of them, or those after "since".
    // What is written down is told as far as the role may see: the component a line is of, and the role the request came from (63, 48).
    const written = lines.filter(line => sees(line.component) && (line.from === undefined || line.from === sent.from || sees(line.from))
      && (at === undefined || isIn(line.component, at)) && (sent.since === undefined ? at !== undefined : line.n > sent.since))
    if (at === undefined) {
      const seen = places(role, 'sees').filter(place => copy.has(place)).map(place => ({ name: place, of: copy.get(place)!.of }))
      return { done: true, n: count, time, seen, ...(sent.since === undefined ? {} : { written }) }
    }
    // Outside what the role may see, the words are the same whether or not a component is there (48).
    if (!sees(at)) return no('role', `The role ${sent.from} may not see ${at}.`, TELL)
    if (here === undefined) return no('name', `There is no component ${at}.`, AROUND)
    // MODEL: 38 says a look at "/" names an engine that stands, and the forms give it no name of its own: it is told among `faults`.
    const standing: AnswerFault[] = [...copy.values()].flatMap(c => (c.engine?.stands === undefined ? [] : [{ component: c.name, why: `this engine stands since ${c.engine.stands.time}: ${c.engine.stands.why}` }]))
    const faults = at === '/' ? [...told, ...standing].filter(fault => sees(fault.component)) : []
    return { done: true, seen: seenOf(here, role), written, n: count, time, ...(faults.length > 0 ? { faults } : {}) }
  }

  // ───────── a request ─────────

  /** Carries out one request, and writes it down with its answer as a line (62). A request with a name is carried out once (104). */
  const carry = async (by: string, sent: Sent): Promise<Answer> => {
    comes(sent.from, by)
    const named = `${by}: ${sent.once}`, again = sent.once === undefined ? undefined : once.get(named), as = shown([sent.from, sent.component, sent.action, sent.with])
    if (again !== undefined) return again.sent === as ? again.answer : no('message', `The name "${sent.once}" belongs to another request of yours.`, 'Give this request a name of its own.')
    const answer = await carried(by, sent)
    if (is === 'ended') return answer
    lines.push(tidy<Line>({ n: next(), time, component: sent.component, by, from: sent.from, action: sent.action, with: sent.with ?? {}, answer, once: sent.once }))
    const whole: Answer = { ...answer, n: count, time: answer.time ?? time }
    if (sent.once !== undefined) once.set(named, { sent: as, answer: whole })
    await requestsOfEngines()
    return whole
  }
  const carried = async (by: string, sent: Sent): Promise<Answer> => {
    const at = sent.component, here = copy.get(at), role = sent.from === undefined ? undefined : copy.get(sent.from), action = sent.action
    if (sent.tried !== undefined || sent.open !== undefined) return notYet(sent.tried ? 'a request that is tried' : 'a request that stays open')
    if (sent.from !== undefined && !hasTaken(by, role)) return no('role', `You have not taken the role ${sent.from}.`, TAKE)
    if (role !== undefined && !may(role, 'sees', at)) return no('role', `The role ${sent.from} may not see ${at}.`, TELL)
    if (here === undefined) return no('name', `There is no component ${at}.`, AROUND)
    if (action === 'take' || action === 'leave') return takeOrLeave(by, here, action, sent.with ?? {})
    if (action === 'end') {
      // End is requested from a role that may change "/", or with no role by whoever started the session (81). The answer names what stays (80).
      if (at === '/' && (role === undefined ? by === given.by : may(role, 'changes', '/'))) {
        await ends()
        return { done: true, told: `The session ${name} has ended: its copy and its lines are gone, and nothing of it runs. Nothing of it was kept under another name.` }
      }
      return no('role', 'A session is ended by the request end of "/", from a role that may change "/", or with no role by whoever started it.', TELL)
    }
    if (action === 'keep' || action === 'take in' || action === 'take out') return notYet(`the action "${action}"`)
    if (action === 'set') return may(role, 'changes', at) ? set(here, sent.with as Use) : no('role', `The role ${sent.from} may not change ${at}.`, TELL)
    return may(role, 'requests', at) ? ownAction(here, sent) : no('role', `The role ${sent.from} may not request ${action} of ${at}.`, TELL)
  }
  // MODEL: forms 11 and 12 do not say what "take" and "leave" answer beside "told"; here nothing, so that no answer tells who else
  // has a role (48). 84 does not say how a session knows for whom an AI comes: here a role is for a sort of agent, for one agent
  // by its written name, or for whoever started.
  const takeOrLeave = (by: string, here: InCopy, action: 'take' | 'leave', sent: Named<Data>): Answer => {
    const role = here.role, forWhom = role?.for.length ? role.for : ['whoever started'], who = readAgent(by)!
    if (role === undefined) return no('name', `${here.name} is no role.`, 'Look at the session with no "from" to see its roles.')
    if (action === 'leave') {
      if (sent.who !== undefined) return notYet('to let another agent go from a role')
      if (!role['taken by'].includes(by)) return no('role', `You have not taken the role ${here.name}.`, 'Nothing is to be done: you do not have it.')
      role['taken by'] = role['taken by'].filter(agent => agent !== by)
      return { done: true, told: `You have left ${here.name}.` }
    }
    if (!(forWhom.includes(who.is) || forWhom.includes(by) || (forWhom.includes('whoever started') && by === given.by)))
      return no('role', `The role ${here.name} is not for you: it is for ${forWhom.join(', ')}.`, 'Take a role that is for you, or tell whoever gave you the task.')
    // An engine takes a role only in the scenario it is in (31).
    if (who.is === 'engine' && scenarioOf(who.name) !== scenarioOf(here.name)) return no('role', `The engine ${who.name} takes a role only in the scenario it is in.`, 'Put the role beside the engine.')
    if (!role['taken by'].includes(by)) role['taken by'].push(by)
    comes(here.name, by)
    // What is written down of what is requested from the role, and who may read it (64).
    return { done: true, told: `You have taken ${here.name}. Every request from it is written down as a line, with your name and this role. Whoever has a role that sees the component a line is of, and this role, may read it.` }
  }
  /** Set, as far as it is carried out yet: parameters, and of "/" the speed of the time. Together, or not at all. */
  const set = async (here: InCopy, sent: Use): Promise<Answer> => {
    const session = sent.session ?? {}, before = here.parameters, after = { ...before }
    const more = [...Object.keys(sent).filter(word => word !== 'parameters' && word !== 'session'), ...Object.keys(session).filter(word => word !== 'speed').map(word => `session.${word}`)]
    if (more.length > 0) return notYet(`set with ${more.join(', ')}`)
    if (sent.session !== undefined && here.name !== '/') return no('data', '"session" is set of "/" only.', 'Request it of "/".')
    const why = fitting(here.definition.parameters, sent.parameters ?? {}, 'the parameter')
    if (why !== undefined) return no('data', why, 'Send data that fits: a look at the definition says what each parameter may be.')
    for (const [parameter, data] of Object.entries(sent.parameters ?? {})) if (data === null) delete after[parameter]; else after[parameter] = data
    here.parameters = after
    const refusal = sent.parameters === undefined ? undefined : await atOnce(here.engine ? here.name : here.movedBy)
    if (refusal !== undefined) {
      here.parameters = before
      return no('engine', `The engine that moves ${here.name} cannot go on with it: ${refusal.why}`, refusal.instead ?? 'Send other data, or leave it as it is.')
    }
    const was = tidy<Use>({ parameters: sent.parameters && Object.fromEntries(Object.keys(sent.parameters).map(parameter => [parameter, before[parameter] ?? null])), session: sent.session && { speed } })
    if (session.speed !== undefined) speed = session.speed
    return { done: true, told: `Now: ${shown(sent)}. It was: ${shown(was)}.`, now: sent, was }
  }
  /** A component's own action: carried out by the engine that moves it (95). */
  const ownAction = async (here: InCopy, sent: Sent): Promise<Answer> => {
    // MODEL: 26 says no engine moves an engine, and 101 lets an engine offer an action that only tells: here an engine's own
    // actions are carried out by its own code.
    const at = here.name, action = sent.action, spec = here.definition.actions?.[action], sentWith = sent.with ?? {}, engine = here.engine ? at : here.movedBy
    const runs = engine === undefined ? undefined : engines.get(engine), stands = engine === undefined ? undefined : copy.get(engine)?.engine?.stands
    if (spec === undefined) return no('name', `${at} offers no action "${action}".`, `It offers: ${Object.keys(here.definition.actions ?? {}).join(', ') || 'none of its own'}.`)
    if (here.link !== undefined) return notYet('a request that a link passes on')
    if (engine === undefined) return no('engine', `No engine moves ${at}, so nothing carries out its actions.`, 'Take it in inside an engine that moves its definition or beside one, or link it.')
    // A refusal because of an engine that stands says what to do (38).
    if (stands !== undefined || runs?.engine.carryOut === undefined)
      return no('engine', stands === undefined ? `The code of the engine ${engine} carries out no action.` : `The engine ${engine} stands since ${stands.time}: ${stands.why}`,
        'Take the engine out, set its "of" to begin that part anew, or tell whoever gave you the task.')
    const why = fitting(spec.with, sentWith, `sent with ${action}:`)
    if (why !== undefined) return no('data', why, 'Send data that fits: a look at the definition says what the action is sent.')
    const before = here.variables, request: Requested = { component: at, action, with: withFull(at, action, sentWith), ...(sent.from === undefined ? {} : { from: sent.from }) }
    const gave = await call(() => runs.engine.carryOut!(request, readFor(engine))), failed = isRefusal(gave) ? gave.why : write(engine, gave)
    if (isRefusal(gave) || failed !== undefined)
      return no('engine', `The engine ${engine} refuses: ${failed}`, (isRefusal(gave) ? gave.instead : undefined) ?? 'Look at the component: it says what may be requested of it.')
    carriedBy.set(count + 1, engine)
    const changed = Object.keys(gave.variables?.[at] ?? {}), now = Object.fromEntries(changed.map(variable => [variable, here.variables[variable]!]))
    const was = Object.fromEntries(changed.filter(variable => before[variable] !== undefined).map(variable => [variable, before[variable]!]))
    const says = gave.told ?? (changed.length > 0 ? `Now: ${shown(now)}. It was: ${shown(was)}.` : `Done: ${action}.`)
    return tidy<Answer>({ done: true, told: says, now: changed.length > 0 ? { variables: now } : undefined, was: changed.length > 0 ? { variables: was } : undefined, tells: gave.tells, time: gave.time })
  }

  // ───────── start ─────────

  // Each engine starts on what its definition and the scenario say (40). One whose code the server has not got, or that refuses, stands (37).
  for (const here of [...copy.values()].filter(c => c.engine !== undefined).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const names = here.engine!.code, has = names !== undefined && Object.hasOwn(code, names) ? code[names] : undefined
    const none: Refusal = { done: false, why: names === undefined ? 'its definition names no code' : `the server has not got its code "${names}"` }
    const started = has === undefined ? none : await call(() => has(readFor(here.name)))
    if (isRefusal(started)) here.engine!.stands = { time, why: started.why }
    else engines.set(here.name, { engine: started, told: 0 })
  }
  // The session has made its components: each engine computes once, with no time passed (35). None is started on variables it left yet.
  await round(time)

  let last: Promise<unknown> = Promise.resolve()
  const inTurn = <T>(does: () => Promise<T>): Promise<T> => { const next = last.then(does); last = next.catch(() => undefined); return next }
  const send: Session['send'] = async (who, x) => {
    const agent = agentOf(who)
    const read = checkMessage(x), sent = read.data
    if (sent === undefined) return no('message', `The message is not understood: ${words(read.faults)}.`, 'Send one of the four messages, as the guide writes them.')
    if (readAgent(agent) === undefined) return no('server', `"${agent}" does not say an agent.`, 'Whoever lets an agent in says its sort and its name.')
    if ((sent.do !== 'look' && sent.do !== 'request') || !('session' in sent) || sent.session !== name)
      return no('name', `This is the session ${name}: it takes a look and a request that name it.`, 'Send what names no session, or another, to whoever holds the sessions.')
    return inTurn(async () => {
      if (is === 'ended') return no('name', `There is no session ${name}: it has ended.`, 'Look with no "session" to find your sessions.')
      left = 0, is = 'running'
      if (sent.do === 'look') comes(sent.from, agent)
      return sent.do === 'look' ? look(agent, sent) : carry(agent, sent)
    })
  }
  const session: Session = {
    name, get is() { return is }, send,
    look: (agent, sent = {}, told, until) => send(agent, { do: 'look', session: name, ...sent }, told, until),
    request: (agent, sent, until) => send(agent, { do: 'request', session: name, ...sent }, undefined, until),
    listed: agent => {
      const who = agentOf(agent), roles = [...copy.values()].filter(here => hasTaken(who, here)).map(here => here.name)
      return is === 'ended' || (roles.length === 0 && who !== by) ? undefined : { name, scenario: top.of, is, roles }
    },
    pass: seconds => inTurn(async () => {
      if (is === 'ended' || !(seconds > 0)) return
      real += seconds
      // MODEL: whether it is written down as a line that an agent was let go is not said; here it is not.
      for (const { name: role, role: has } of copy.values()) if (has?.['when left'] !== undefined)
        has['taken by'] = has['taken by'].filter(agent => real - (lastFrom.get(`${role}\n${agent}`) ?? 0) < has['when left']!.after)
      if (is !== 'running') return
      const runs = whenLeft.it === 'runs on' ? seconds : Math.max(0, Math.min(seconds, whenLeft.after - left))
      for (const until = time + runs * speed; time < until - 1e-9;) await round(Math.min(until, Math.round((time + step) * 1e6) / 1e6))
      left += seconds
      if (whenLeft.it === 'runs on' || left < whenLeft.after) return
      // A session that rests is not written away yet: it is held here, and nothing of it runs.
      if (whenLeft.it === 'ends') await ends()
      else { await round(time, true); is = 'resting' }
    }),
  }
  return { session, answer: { done: true, session: name, seen: { name: '/', of: top.of, session: sessionNow() }, n: 0, time, ...(told.length > 0 ? { faults: told } : {}) } }
}
