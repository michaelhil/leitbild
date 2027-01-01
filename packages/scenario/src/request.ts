// A request is carried out, whole or not at all, and written down with its answer as a line (59, 62, 94 to 106).

import { type Changed, type Did, type Doing, change, engineName, isRefused } from './change.ts'
import type { InCopy } from './copy.ts'
import { type Data, type Fault, type Named, asHeld, inOneText, isData, same, saidOf, tidy } from './data.ts'
import { type Requested, isRefusal } from './engine.ts'
import { byName, carriesAll, letStand, round, running } from './engines.ts'
import { type Answer, type At, type Done, type Line, type Refused, type Use, checkAtSent } from './form.ts'
import type { RequestSent } from './given.ts'
import { carryOutBy, heldNow, leversOf, ordered, standing } from './hold.ts'
import { type CarriedOut, type Heard, type Hold, type Inside, comes, letsOthers, whenLeft } from './inside.ts'
import { kept, newerStands, shownNow } from './keep.ts'
import { TELL, mayNot, no, sizeOf, tooMany, tooManyLines } from './limits.ts'
import { addLine, cutLogs, holdLine, keptOfRefused, lastLine, next } from './lines.ts'
import { notSeen, roleFor } from './look.ts'
import { type Keep, type Leave, type TakeIn, checkMessage } from './messages.ts'
import { isIn, readAgent, scenarioOf } from './names.ts'
import { forEngine, nearIn, through } from './near.ts'
import { endRequest, keyOf } from './open.ts'
import { type Rights, fullNames, seenNames } from './rights.ts'
import { fitting, namesWrong, setOne, startedAgain } from './set.ts'
import { setSince } from './since.ts'
import { inWords } from './told.ts'
import { goneTo, isInCharge, leave, letGoByRights, notByRight, take, takeIn, takeOut } from './take.ts'
import { timeInWords } from './text.ts'
import { pointFrom } from './where.ts'
import { sortOf, withIs } from './spec.ts'
import { type Over, wentOver } from './undone.ts'
import type { Who } from './whole.ts'

/** What is needed of a request to carry it out. An engine's comes from no message. */
export type Request = Omit<RequestSent, 'open'>

/** `over`: what a `set` of "/" went back over, and up to which line. `hold`: the levers it holds from now on, where it stays open. */
type Carried = CarriedOut & { readonly over?: Over & { readonly till: number }; readonly hold?: Hold }
/** Whose hand a request is that stays open: its key, and the levers it held until now. */
type Hand = { readonly key: string; readonly before: Hold | undefined }
const isSame = (on: Inside, line: Line, sent: Request): boolean => line.from === sent.from && line.component === sent.component && line.action === sent.action
  && (same(line.with ?? {}, sent.with ?? {}) || line.answer?.done === false && same(line.with, keptOfRefused(on, sent.with))) && line.tried === sent.tried

/** A request of an engine that no message could say. Nothing of it is carried out. Its line is of the engine itself, with what it requested as data, so that it can be
 *  read again; the engine hears of it under what it requested, as of any other: a moment then says that it was not done. */
const notUnderstood = (on: Inside, by: string, sent: Request, faults: readonly Fault[]): Answer => {
  const answer = no('message', `What ${by} requested is not understood: ${inOneText(faults)}.`, 'Mend the component that says what is to be requested.'), said = asHeld(sent)
  if (tooManyLines(on) !== undefined) return answer
  const line = tidy<Line>({ n: next(on), time: on.time, component: by.slice('engine '.length), by, from: undefined, action: 'request',
    with: isData(said) ? keptOfRefused(on, said as Named<Data>) : {}, answer, 'written at': on.given.stamps?.now() })
  holdLine(on, line), cutLogs(on)
  if (sent.tried !== true) on.heard.push(tidy<Heard>({ n: line.n, action: sent.action, done: false, component: sent.component, from: sent.from, refused: { by, why: answer.why }, with: sent.with ?? {} }))
  return answer
}
/** Carries out one request, and writes it down with its answer. A request with a name is carried out once (104). */
export const carry = async (on: Inside, who: Who, sent: Request, isEngine = false): Promise<Answer> => {
  comes(on, sent.from, who.agent)
  if (sent.once !== undefined) {
    const line = lastLine(on.lines, line => line.once === sent.once && line.by === who.agent)
    if (line !== undefined || on.openRequests.has(keyOf(who.agent, sent.once)))
      return line !== undefined && isSame(on, line, sent) ? { ...line.answer!, n: line.n, time: line.answer!.time ?? line.time }
      : no('message', `The name "${sent.once}" belongs to another request of yours.`, 'Give this request a name of its own.')
  }
  const isEnd = sent.action === 'end' && isInCharge(on, who.agent), over = isEnd ? undefined : (isEngine ? undefined : tooMany(on, who.agent)) ?? tooManyLines(on, sent.action)
  if (over !== undefined) return over
  // What an engine requests came by no message, and is held to the same: else its line would be one that nobody can read again.
  const faults = isEngine ? checkMessage(asHeld({ do: 'request', session: on.name, ...sent })).faults : undefined
  if (faults !== undefined) return notUnderstood(on, who.agent, sent, faults)
  const time = on.time, isFull = tooManyLines(on) !== undefined, done = await carried(on, who, sent)
  // Past the limit only what was done is written down: else somebody with no role fills with refusals what is left for keeping and leaving.
  if (isFull && (!done.answer.done || sent.tried === true)) return done.answer
  const line = addLine(on, who.agent, sent, done, time)
  if (done.over !== undefined) on.undone = wentOver(done.over, on.lines, done.over.till, line.n)
  // What engines requested because of an engine's request waits its turn with the rest: whoever carries those out counts them all, also in a
  // chain of engines that request of each other.
  if (isEngine) return done.answer
  const asked = await requestsOfEngines(on)
  // An engine that requested something as it carried out a request hears at once what came of it, also while the time stands: it alone
  // computes once more. What it requests then it hears of when it next computes.
  if (done.carriedBy !== undefined && asked.size > 0) {
    await round(on, on.time, 'once more', asked)
    await requestsOfEngines(on)
  }
  return shorter(on, { ...done.answer, n: line.n, time: done.answer.time ?? on.time })
}
/** The answer to a request that is above the limit leaves out what was and what is now, and says so. */
const shorter = (on: Inside, answer: Answer): Answer => {
  if (!answer.done || sizeOf(answer) <= (on.limits.answer ?? Infinity)) return answer
  const { was: _was, now: _now, ...rest } = answer
  return { ...rest, told: 'It was done. What was and what is now are more than one answer holds: look at the component. Its line has both.' }
}
/** What the engines requested is carried out once what they computed is written (61). It gives the engines that requested any. */
export const requestsOfEngines = async (on: Inside): Promise<ReadonlySet<string>> => {
  const asked = new Set<string>(), most = on.given['engines request'] ?? 100
  // An engine that requests again because of each answer, or engines that request of each other: one of them stands.
  for (let count = 0; on.waiting.length > 0; count += 1) {
    await letsOthers(on)
    const [engine, request] = on.waiting.shift()!
    asked.add(engine)
    if (count < most) { await carry(on, { agent: `engine ${engine}` }, request, true); continue }
    // What waited is not carried out, and whoever looks is told so: nothing is left out in silence.
    const left = on.waiting.length
    on.waiting.length = 0
    letStand(on, engine, `engines request at most ${most} times at a stretch here, and its request was one more${left === 0 ? '' : `; ${left} that waited behind it ${left === 1 ? 'was' : 'were'} not carried out either`}`)
  }
  return asked
}

const carried = async (on: Inside, who: Who, sent: Request, hand?: Hand): Promise<Carried> => {
  const { component: name, action } = sent, tried = sent.tried === true, only = (answer: Answer): Carried => ({ answer })
  const found = sent.from === undefined ? undefined : roleFor(on, who.agent, sent.from)
  if (found !== undefined && 'done' in found) return only(found)
  if (action === 'take') return only(found === undefined ? take(on, who.agent, name, tried) : notSeen(on, found.rights, name)
    ?? take(on, who.agent, name, tried))
  if (action === 'leave') {
    const { who: other } = (sent.with ?? {}) as Leave
    return only((found && notSeen(on, found.rights, name)) ?? leave(on, who.agent, name, tried, other, sent.from, found?.rights.changes(name)))
  }
  // A person who is in charge ends it (81), from whatever role or none. No AI does: it cannot be undone.
  if (action === 'end' && name !== '/') return only(no('role', 'A session is ended by the request end of "/", and nothing else is ended.', 'Send it with "/" as the component.'))
  if (action === 'end') return only(isInCharge(on, who.agent) ? { done: true, told: `The session ${on.name} can be ended.` }
    : no('role', 'Only a person who is in charge can end this session.', 'Tell them.'))
  if (found === undefined) return only(no('message', `"${action}" is requested from a role.`, 'Say "from" too.'))
  const { rights, role } = found, not = notSeen(on, rights, name)
  if (not !== undefined) return only(not)
  const here = on.copy.get(name)!, doing: Doing = { on, who, rights, sets: action === 'set', out: [] }
  if (action !== 'set' && action !== 'keep' && action !== 'take in' && action !== 'take out')
    return rights.requests(name, action) ? ownAction(on, here, sent, rights, hand)
      : only(mayNot(rights.role, `request ${action} of`, name))
  // A role that may set one parameter sends that one, and nothing beside it.
  const { parameters: set = {}, ...beside } = (action === 'set' ? sent.with : {}) as Use, sets = Object.keys(set)
  if (!rights.changes(name) && (sets.length === 0 || Object.keys(beside).length > 0 || !sets.every(one => rights.changes(name, one)))) {
    const may = Object.keys(here.definition.parameters ?? {}).filter(one => rights.changes(name, one))
    return only(may.length === 0 ? mayNot(rights.role, 'change', name) : no('role', `The role ${rights.role} may not change this of ${name}.`, `It may set: ${may.join(', ')}.`))
  }
  const since = setSince(on, who.agent, role, rights.sees, sent)
  if (since !== undefined) return only(since)
  if (action === 'keep' && (sent.with as unknown as Keep).for !== undefined && readAgent(who.agent)?.is === 'ai') return only(no('role', 'An AI opens nothing to others.',
    'Keep it with no "for": the person you come for opens it.'))
  if (action === 'keep') return only(await keep(on, who, { rights, role }, name, sent.with as unknown as Keep, tried))
  if (action === 'set') {
    const { of } = sent.with as Use, till = on.time
    // It would begin again with the engine that requested it, and that one would request it again.
    if (name === '/' && of !== undefined && readAgent(who.agent)?.is === 'engine') return only(no('engine', 'No engine starts the session it is in again.',
      'Leave that to whoever leads: an agent with a role that may change "/" requests it.'))
    let over: Carried['over']
    const answer = await changed(doing, name, tried, () => setOne(doing, on.copy.get(name)!, sent.with as Use),
      name === '/' && of !== undefined ? () => { startedAgain(on, of, till); letGoByRights(on); over = { ...doing.over!, till: on.count } } : undefined)
    return tidy<Carried>({ answer, over })
  }
  if (action === 'take out') return only(await changed(doing, name, tried, () => takeOut(doing, on.copy.get(name)!)))
  const what = sent.with as unknown as TakeIn, full = name === '/' ? `/${what.name}` : `${name}/${what.name}`
  return only(await changed(doing, full, tried, () => takeIn(doing, on.copy.get(name)!, what), what.component === undefined ? undefined
    : () => goneTo(on, what.component!, full)))
}

/** What is taken out is written before it is gone: where it cannot be, nothing is taken out. */
const keepsOut = async ({ on, out }: Doing): Promise<Refused | undefined> => {
  try { for (const one of out) await on.given.definitions.write(one) } catch { return no('server', 'What is taken out could not be kept, and so it stays.', 'Send it again in a while.') }
  return undefined
}
/** The roles each person has and how soon they are let go of one, for a change that an AI requests: it puts nobody out but the person it comes for. */
const rolesOfOthers = ({ on, who }: Doing): ReadonlyMap<string, { readonly many: number; readonly after: number }> => {
  const all = new Map<string, { readonly many: number; readonly after: number }>()
  if (readAgent(who.agent)?.is === 'ai') for (const name of nearIn(on.copy).roles) {
    const here = on.copy.get(name)!, role = here.role!
    // In another scenario a right to a role counts no more: whoever has it by that alone would lose it.
    for (const agent of role['taken by']) if (readAgent(agent)?.is === 'person' && agent !== `person ${who.keeps}` && notByRight(on, here, agent) === undefined) {
      const { many, after } = all.get(agent) ?? { many: 0, after: Infinity }
      all.set(agent, { many: many + 1, after: Math.min(after, role['when left']?.after ?? Infinity) })
    }
  }
  return all
}
/** Why a change is not this agent's to make: it would put another person out, or have the session end by itself, which only whoever is in charge may. */
const putsOut = (doing: Doing, had: ReturnType<typeof rolesOfOthers>, was: ReturnType<typeof whenLeft>): Refused | undefined => {
  const { on, who } = doing, has = rolesOfOthers(doing), now = whenLeft(on)
  const out = [...had].find(([agent, { many, after }]) => { const its = has.get(agent); return its === undefined || its.many < many || its.after < after })
  if (out !== undefined) return no('role', `${out[0]} would lose a role or be let go sooner, and an AI lets nobody else go.`, TELL)
  return now.it === 'ends' && (was.it !== 'ends' || now.after < was.after) && readAgent(who.agent)?.is !== 'engine' && !isInCharge(on, who.agent)
    ? no('role', 'The session would end by itself when it is left, and only a person who is in charge of it ends it.', TELL) : undefined
}
/** Makes a change and says what is now so and what was (97), and what else it changed (99). */
const changed = async (doing: Doing, name: string, tried: boolean, does: () => Promise<Refused | Did>,
  settled?: () => void): Promise<Answer> => {
  const { on, rights } = doing
  let did: Did | undefined, date: string | undefined
  const had = rolesOfOthers(doing), left = whenLeft(on)
  const logs = nearIn(on.copy).engines
  const made: Refused | Changed = await change(doing, tried, async () => { const x = await does(); if (isRefused(x)) return x; const not = putsOut(doing, had, left); if (not !== undefined) return not; did = x, date = on.says.date; return tried ? undefined : keepsOut(doing) },
    // A log that went takes its lines along.
    () => { settled?.(); for (const log of logs) if (on.copy.get(log)?.engine === undefined) on.logs.drop(log) })
  if (isRefused(made)) { if (!tried) for (const { name } of doing.out) await on.given.definitions.takeAway(name); return made }
  const { now, was, told, says } = did!, moved = new Map<string, string[]>()
  for (const [component, engine] of made.moved)
    moved.set(engine !== undefined && rights.sees(engine) ? engine : '', [...moved.get(engine ?? '') ?? [], component])
  const by = [...moved].map(([engine, all]) =>
    ` Moved now by ${engine === '' ? 'no engine this role sees' : engine}: ${all.slice(0, 20).join(', ')}${all.length > 20 ? ` and ${all.length - 20} more` : ''}.`).join('')
  const is = tried ? 'It would be' : 'Now', it = tried ? 'can be' : 'is'
  const what = says !== undefined ? says[tried ? 1 : 0] : now === null ? `${name} ${it} taken out.` : was === null ? `${name} ${it} taken in.` : inWords(is, now, was, date)
  const text = `${what}${told === undefined ? '' : ` ${told}`}${doing.leftOut ? ' What this role may not see is left out of what was.' : ''}${by}`
  return { done: true, told: text, now, was, ...(made.faults.length > 0 ? { faults: made.faults } : {}) }
}
const keep = async (on: Inside, who: Who, from: { readonly rights: Rights; readonly role: InCopy }, name: string, sent: Keep,
  tried: boolean): Promise<Answer> => {
  if (!tried) await round(on, on.time, 'once more')
  // What engines carry beside their variables is written into what is kept, and not left in the session.
  const journal = on.copy.begin(), waits = on.later.length, engines = nearIn(on.copy).engines.filter(engine => isIn(engine, name))
  const not = (await carriesAll(on, engines))[0], made = not === undefined ? await kept(on, who, from, name, sent) : undefined
  journal.back(), on.later.length = waits
  if (made === undefined) return no('engine', `${engineName(from.rights.sees, not!.engine)} cannot give what it carries: ${not!.why}`,
    'Try again, or take the engine out.')
  if ('done' in made) return made
  const root = on.copy.get(name)!, lost = name !== '/' && (root.link !== undefined || root.connected.length > 0)
    ? ' Its own link and connections are not kept: a definition has none.' : '', shown = await shownNow(on, name, sent),
    more = `${lost}${shown.length === 0 ? '' : ` Whoever it is for sees what is in it of ${shown.join(', ')}, too, which was kept for fewer.`}`
  if (tried) return { done: true, told: `It would be kept as ${sent.as}.${more}` }
  // Another may have kept under this name while this was made: it is looked at once more where the number is given.
  const full = await on.given.definitions.writeAfter(made, sent['begun from'])
  if (typeof full !== 'string') return newerStands(sent, full)
  return { done: true, told: `Kept as ${full}.${more}`, seen: [{ name: full, means: sent.means }] }
}

const isWhere = (x: Data | undefined): x is Data & At => checkAtSent(x).faults === undefined
/** A component's own action: carried out by the engine that moves it, an engine's by itself, or through its link (95). */
const ownAction = async (on: Inside, here: InCopy, sent: Request, rights: Rights | undefined, hand: Hand | undefined): Promise<Carried> => {
  const { copy } = on, sees = rights?.sees ?? (() => true), name = here.name, action = sent.action,
    spec = saidOf(here.definition.actions, action)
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
      : `${engineName(sees, engine)} stands since ${timeInWords(stands.time, on.says.date, on.time)}: ${stands.why}`,
    'Take the engine out, set its "of" to begin that part anew, or tell whoever gave you the task.'), ...passed }
  // What is not sent is as this component says, and then as the one that a link leads to says (5).
  const own = withIs(spec.with, sent.with), ends = at === here ? {} : saidOf(at.definition.actions, last.name)?.with ?? {}
  const not = fitting(spec.with, own, `sent with ${action}:`) ?? (rights && namesWrong({ on, rights }, spec.with, own, scenario))
    ?? (at === here ? undefined : fitting(ends, withIs(ends, own), `sent with ${action}:`))
  if (not !== undefined) return { answer: not, ...passed }
  // What is sent to say where is counted from the component it names, or from this one, and told counted from "/" (102).
  const where: { [name: string]: At } = {}
  for (const [under, x] of Object.entries(own)) if (sortOf(saidOf(spec.with, under)!) === 'data' && isWhere(x)) {
    const from = x.from === undefined ? name : fullNames({ from: { means: '', sort: 'name' } }, { from: x.from }, scenario).from as string
    if (!sees(from)) return { answer: mayNot(rights!.role, 'see', from) }
    if (!copy.has(from)) return refuse('name', `There is no component ${from} to count from.`, 'Name one that is there, or leave "from" out.')
    where[under] = pointFrom(copy, from, x)
  }
  const all = { ...fullNames(ends, withIs(ends), scenarioOf(at.name) ?? '/'), ...fullNames(spec.with, own, scenario) }
  // Of a hand, a lever it does not say is one it does not hold; the others stand where all hands together have them (105).
  const springs = hand === undefined ? {} : { ...leversOf(ends), ...leversOf(spec.with) }, ofHand = { component: at.name, action: last.name, springs }
  const before = hand?.before?.component === at.name && hand.before.action === last.name ? hand.before.levers : undefined
  const levers = heldNow(on, springs, Object.fromEntries(Object.entries(all).filter(([name]) => saidOf(sent.with ?? {}, name) !== undefined)), before)
  const stand = hand === undefined ? { with: {} } : standing(on, ofHand, [...Object.keys(before ?? {}), ...Object.keys(levers)], { key: hand.key, levers })
  const request: Requested = {
    component: at.name, action: last.name, ...stand, with: { ...Object.fromEntries(Object.entries(all).filter(([name]) => saidOf(springs, name) === undefined)), ...stand.with },
      ...(sent.from === undefined ? {} : { from: sent.from }), ...(sent.tried ? { tried: true } : {}),
    ...(Object.keys(where).length > 0 ? { where } : {}),
  }
  const were = at.variables, hidden = forEngine(at.definition)
  let isSo: Named<Data> = {}
  const gave = await carryOutBy(on, engine, request, () => { isSo = copy.get(at.name)?.variables ?? {} })
  if (isRefusal(gave)) return { ...refuse('engine', `${engineName(sees, engine)} refuses: ${gave.why}`, gave.instead ?? 'Look at the component: it says what may be requested of it.'), ...passed }
  if (hand === undefined && !sent.tried) ordered(on, at.name, last.name, sent.with ?? {})
  const now = Object.keys(isSo).filter(variable => !hidden.includes(variable) && !same(isSo[variable], saidOf(were, variable)))
  const mine = (variable: string): string => (at === here ? variable
    : Object.entries(here.link!.as ?? {}).find(([name]) => through(copy, here, 'variables', name)?.name === variable)?.[0] ?? variable)
  // As in a look, a name that the role may not see is left out.
  const seen = (all: Named<Data>): Named<Data> => Object.fromEntries(Object.entries(
    seenNames(at.definition.variables, all, scenarioOf(at.name) ?? '/', sees)).map(([variable, x]) => [mine(variable), x]))
  const isNow = seen(Object.fromEntries(now.map(variable => [variable, isSo[variable]!]))),
    was = seen(Object.fromEntries(now.map(variable => [variable, saidOf(were, variable) ?? null]))), tells = Object.keys(isNow).length > 0
  const says = gave.told ?? (tells ? inWords(sent.tried ? 'It would be' : 'Now', { variables: isNow }, { variables: was })
    : `${sent.tried ? 'It would be done' : 'Done'}: ${action}.`)
  const points = Object.entries(where).map(([under, point]) => ` "${under}" is ${JSON.stringify(point)}, counted from "/".`).join('')
  const answer = tidy<Answer>({
    done: true, told: `${at === here ? '' : `Passed on as ${last.name}. `}${says}${points}`, now: tells ? { variables: isNow } : undefined,
    was: tells ? { variables: was } : undefined, tells: gave.tells, time: gave.time,
  } as Done)
  return { answer, ...passed, carriedBy: engine, request, ...(Object.keys(springs).length > 0 ? { hold: { ...ofHand, levers } } : {}) }
}
/** A request that stays open (105): sent the first time; sent again, with other data or to hold it on; or, with no `open`, sent to end it. */
export const carryOpen = async (on: Inside, who: Who, sent: RequestSent, until: AbortSignal | undefined): Promise<Answer> => {
  const key = keyOf(who.agent, sent.once!), open = on.openRequests.get(key), { open: holds, tried: _tried, ...latest } = sent, request = sent.tried ? { ...latest, tried: sent.tried } : latest
  if (open !== undefined && (open.sent.from !== sent.from || open.sent.component !== sent.component || open.sent.action !== sent.action))
    return no('message', `The name "${sent.once}" belongs to another request of yours.`, 'Give this request a name of its own.')
  if (open === undefined && sent.tried) return carry(on, who, request)
  // What was held does not come back by being sent again: meanwhile somebody else may have taken it in hand.
  const ended = open === undefined ? lastLine(on.lines, line => line.once === sent.once && line.by === who.agent) : undefined
  if (ended !== undefined) {
    const after = on.ranOut.get(ended)
    return no('message', `The request "${sent.once}" has ended${after === undefined ? '' : `, since for ${after} seconds nothing came from you`}: it is not held any more.`,
      `Look at what is so now, and request it again under another name.${after === undefined ? '' : ' To hold it on, send it again sooner than that, or say with "open" for how many seconds it is held.'}`)
  }
  comes(on, sent.from, who.agent)
  const seconds = typeof holds === 'number' ? holds : on.given['held for'] ?? Infinity, heldFor = holds === undefined || seconds === Infinity ? {} : { 'held for': seconds }
  if (open !== undefined && sent.tried) return { ...(await carried(on, who, request, { key, before: open.hold })).answer, n: on.count, time: on.time }
  // Sent again as it was, it is held on, and the engine is asked nothing.
  if (open !== undefined && holds !== undefined && same(open.sent.with ?? {}, sent.with ?? {})) {
    const found = roleFor(on, who.agent, open.sent.from)
    if ('done' in found) return found
    // The role may less than when it was requested: it is held no longer.
    if (!found.rights.sees(open.sent.component) || !found.rights.requests(open.sent.component, open.sent.action)) {
      endRequest(on, key, true)
      await requestsOfEngines(on)
      return mayNot(found.rights.role, `request ${open.sent.action} of`, open.sent.component)
    }
    open.until = on.real + seconds, open.seconds = seconds
    return { ...open.done.answer, ...heldFor, n: on.count, time: on.time } as Answer
  }
  const over = open === undefined ? tooMany(on, who.agent) ?? tooManyLines(on, sent.action) : undefined
  if (over !== undefined) return over
  const last = holds === undefined && open !== undefined && same(open.sent.with ?? {}, sent.with ?? {})
  if (!last) {
    const { hold, ...done } = await carried(on, who, request, { key, before: open?.hold })
    if (open === undefined && (!done.answer.done || until?.aborted)) {
      if (!done.answer.done && tooManyLines(on) !== undefined) return done.answer
      const { carriedBy: _by, ...how } = done, line = addLine(on, who.agent, latest, how)
      // Whoever sent it is gone already: nobody holds what it moved.
      if (hold !== undefined) on.loose.push({ hold, from: sent.from!, isGone: true })
      return { ...done.answer, n: line.n, time: done.answer.time ?? line.time }
    }
    // What is refused while it is open is only answered: what was carried out before holds, and is what the line has.
    if (!done.answer.done) {
      // Whoever holds it was heard all the same.
      if (holds === undefined) endRequest(on, key, false); else open!.until = on.real + seconds, open!.seconds = seconds
      await requestsOfEngines(on)
      return { ...done.answer, n: on.count, time: on.time }
    }
    // Its link leads elsewhere now: where it led before, nobody holds anything.
    if (open?.hold !== undefined && (hold?.component !== open.hold.component || hold.action !== open.hold.action)) on.loose.push({ hold: open.hold, from: open.sent.from, isGone: true })
    on.openRequests.set(key, { who, sent: { ...latest, from: sent.from! }, done, hold, until: on.real + seconds, seconds, off: open?.off })
    await requestsOfEngines(on)
    if (holds !== undefined) return { ...done.answer, ...heldFor, n: on.count, time: done.answer.time ?? on.time } as Answer
  }
  const answer = endRequest(on, key, false)!
  await requestsOfEngines(on)
  return answer
}
/** The definitions the agent kept from this session, which stay when it ends (80): its lines of `keep` say them. */
export const staysOf = async (on: Inside, who: Who): Promise<string[]> => {
  const names = on.lines.flatMap(line => (line.action === 'keep' && line.answer?.done && Array.isArray(line.answer.seen)
    ? line.answer.seen.map(one => (one as Named<Data>).name as string) : []))
  const mine = [...new Set(names)].filter(name => who.keeps !== undefined && name.startsWith(`agent/${who.keeps}/`)).sort(byName)
  return (await Promise.all(mine.map(async name => (await on.given.definitions.find(name) === undefined ? [] : [name])))).flat()
}
