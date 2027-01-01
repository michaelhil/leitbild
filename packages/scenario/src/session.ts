// A session (54 to 81): it lets messages in one after the other, lets the time run, and rests, goes on and ends.
// It has no time of its own making: real seconds pass when `pass` says so, and its name is given.

import { type NotGiven, carriesAll, end, letStand, round } from './engines.ts'
import { type Named, copyOf, inOneText } from './data.ts'
import type { Answer, Definition, Listed, Refused, RoleForm, Use } from './form.ts'
import type { Agent, Given, LookSent, RequestSent, Session, Started, Told } from './given.ts'
import { endLate, nextEnd, springBack } from './hold.ts'
import { type Inside, comes, whenLeft } from './inside.ts'
import { atRest, ofItself } from './keep.ts'
import { no, tooLarge } from './limits.ts'
import { faultsNow, goesOn, look, sessionNow } from './look.ts'
import { checkMessage } from './messages.ts'
import { isPart, plainName, readAgent, readDefinitionName } from './names.ts'
import { nearIn } from './near.ts'
import { endLooks, endRequest, endRequests, keyOf, openLook, tellOpen } from './open.ts'
import { carry, carryOpen, requestsOfEngines, staysOf } from './request.ts'
import { insideOf, startEngines } from './start.ts'
import { letGoByRights, needs } from './take.ts'
import { type Who, whoOf } from './whole.ts'

/** The roles that somebody has in a session that rests, from the definition it was written as. */
export const rolesWritten = (written: Definition): ReadonlyMap<string, { readonly 'taken by': readonly string[] }> => {
  const roles = new Map<string, { readonly 'taken by': readonly string[] }>()
  const walk = (name: string, use: { readonly role?: RoleForm; readonly contains?: Named<Use | null> }): void => {
    const has = use.role?.['taken by'] ?? []
    if (has.length > 0) roles.set(name === '' ? '/' : name, { 'taken by': has })
    for (const [inner, one] of Object.entries(use.contains ?? {})) if (one !== null) walk(`${name}/${inner}`, one)
  }
  walk('', written)
  return roles
}
/** How a look with no session tells a session that rests to an agent, from the definition it was written as (87): undefined where
 *  the agent neither started it nor has a role in it. Nothing goes on for it. */
export const listedFrom = (written: Definition, agent: Agent): Listed | undefined => {
  const who = whoOf(agent).agent, roles = [...rolesWritten(written)].flatMap(([role, { 'taken by': has }]) => (has.includes(who) ? [role] : []))
  return roles.length === 0 && written.session?.['started by'] !== who ? undefined
    : { name: plainName(written.name).split('/')[1]!, scenario: written.of ?? '', is: 'resting', roles }
}
const right = (agent: Agent): string | undefined => {
  const { agent: written, for: comesFor } = typeof agent === 'string' ? { agent } : agent
  if (readAgent(written) === undefined) return `"${written}" does not say an agent.`
  return comesFor !== undefined && !isPart(comesFor) ? `"${comesFor}" is no name of a person.` : undefined
}
const ENDED = (name: string): Refused => no('name', `There is no session ${name}: it has ended.`, 'Look with no "session" to find your sessions.')

export const startSession = async (given: Given): Promise<Started> => {
  const { name } = given, by = whoOf(given.by), step = given.step !== undefined && given.step > 0 ? given.step : 1
  if (!isPart(name) || right(given.by) !== undefined || readAgent(by.agent)?.is === 'engine' || readDefinitionName(given.scenario) === undefined)
    return { answer: no('name', 'A session is started by a person or an AI, under a name of one part, from the name of a definition.',
      'Say all three as the forms write them.') }
  const first = await insideOf(given, by)
  if ('done' in first) return { answer: first }
  const not = await startEngines(first)
  if (not !== undefined) return { answer: not }
  // Where it goes on from what was written, a right may have ended while it rested.
  letGoByRights(first)

  /** What the session holds while it runs. At rest it holds nothing, and is what was written (78). */
  let on: Inside | undefined = first, is: Session['is'] = 'running', written: Definition | undefined, last: Promise<unknown> = Promise.resolve()
  /** The levers that nobody holds any more go back, and what engines request because of it is carried out. */
  const letsLoose = async (now: Inside): Promise<void> => { if (now.loose.length > 0) { await springBack(now); await requestsOfEngines(now) } }
  /** One after the other, in the order they arrive (61). Then every open look is told what changed. What it gives is a copy. */
  const inTurn = <T>(does: () => Promise<T>): Promise<T> => {
    const now = last.then(async () => {
      if (on !== undefined) on.since = given['real time']?.now() ?? 0
      const made = copyOf(await does())
      if (on !== undefined) { endRequests(on, 'gone'); await letsLoose(on); tellOpen(on) }
      return made
    })
    last = now.catch(() => undefined)
    return now
  }
  /** What rests or has ended is left as it is. */
  const whileItRuns = <T>(does: (now: Inside) => Promise<T>, other: T): Promise<T> => inTurn(async () => (on === undefined ? other : does(on)))
  /** Looks that are not held open wait for the requests their agent sent before them, and for no engine that computes (92). */
  const looks = new Set<() => void>(), requests = new Set<Who & { readonly key?: string | undefined }>()
  /** Whether a request that is held was sent again and waits its turn: the session may be slow, and nobody lets go because of that. */
  const isComing = (key: string): boolean => [...requests].some(one => one.key === key)
  const withLooks = (now: Inside): Inside => { now.looks = () => { for (const answers of [...looks]) answers() }; return now }
  withLooks(first)
  const allEngines = async (now: Inside): Promise<void> => end(now, nearIn(now.copy).engines.flatMap(engine => now.copy.get(engine)!.runs ?? []))
  const goOn = async (): Promise<Inside | Refused> => {
    if (on !== undefined) return on
    const again = await insideOf({ ...given, scenario: `session/${name}` }, by)
    if ('done' in again) return again
    on = withLooks(again), is = 'running'
    const not = await startEngines(again)
    if (not !== undefined) { on = undefined, is = 'resting'; return not }
    written = undefined
    letGoByRights(again)
    return again
  }
  /** The session whole, with all its engines carry (39); one that cannot give it stands in what is written. */
  const whole = async (now: Inside, not?: readonly NotGiven[]): Promise<Definition> => {
    for (const { engine, why } of not ?? await carriesAll(now, nearIn(now.copy).engines)) letStand(now, engine, why)
    return atRest(now)
  }
  /** Engines read what was requested and they have not read, and what they request then is carried out. */
  const settle = async (now: Inside): Promise<void> => { await round(now, now.time, 'once more'); await requestsOfEngines(now) }
  /** Writes what a session at rest would be, and runs on. A request that is open has no line yet: only what it did is written. */
  const write = async (now: Inside): Promise<void> => {
    await settle(now)
    await given.definitions.write(await asKept(now, () => whole(now)))
  }
  /** What engines carry is in what is written, and is taken back out of the session. */
  const asKept = async <T>(now: Inside, does: () => Promise<T>): Promise<T> => {
    const journal = now.copy.begin(), waits = now.later.length
    return does().finally(() => { journal.back(), now.later.length = waits })
  }
  const stands = (now: Inside): boolean => nearIn(now.copy).engines.some(engine => now.copy.get(engine)!.engine!.stands !== undefined)
  const keepItself = async (now: Inside, held: number, writes: boolean): Promise<readonly NotGiven[]> => {
    await settle(now)
    const keeps = !stands(now)
    if (!keeps && !writes) return []
    const made = await asKept(now, async () => {
      const not = await carriesAll(now, nearIn(now.copy).engines), itself = keeps && not.length === 0 ? await ofItself(now) : undefined
      return { not, itself, rests: writes ? await whole(now, not) : undefined }
    })
    // The time is counted on from here, whether or not it could be kept: a minute that is left out is not tried again and again.
    if (keeps) now.keptAt = now.time
    if (made.rests !== undefined) await given.definitions.write(made.rests)
    if (made.itself === undefined) return made.not
    const time = Math.floor(now.time), name = await given.definitions.write(made.itself)
    const before = now.goesBackTo.filter(one => !one.left && one.time < time), stay = held > 1 ? before.slice(1 - held) : []
    const go = now.goesBackTo.filter(one => !stay.includes(one))
    now.goesBackTo = [...stay, { name, time, left: false, carriedOut: [...now.carriedOut] }]
    for (const one of go) await given.definitions.takeAway(one.name)
    return made.not
  }
  const rest = async (now: Inside): Promise<void> => {
    endRequests(now, 'all')
    await letsLoose(now)
    await settle(now)
    written = await whole(now)
    const full = await given.definitions.write(written)
    written = { ...written, name: full }
    tellOpen(now), endLooks(now, no('server', `The session ${name} rests.`, 'Look again: it goes on where it was.'))
    await allEngines(now)
    now.logs.drop()
    on = undefined, is = 'resting'
  }
  /** Its copy, its lines and what it kept for itself are gone, and nothing of it runs (80). */
  const ends = async (now: Inside): Promise<void> => {
    endRequests(now, 'all')
    await round(now, now.time, 'once more')
    endLooks(now, ENDED(name))
    await allEngines(now)
    now.logs.drop()
    await given.definitions.takeAway(`session/${name}`)
    on = undefined, is = 'ended'
  }

  const inside = async (): Promise<Inside | Refused> => (is === 'ended' ? ENDED(name) : goOn())
  const send = async (agent: Agent, x: unknown, told?: Told, until?: AbortSignal): Promise<Answer> => {
    const not = right(agent), who = whoOf(agent)
    if (not !== undefined) return no('server', not, 'Whoever lets an agent in says its sort and its name.')
    const large = tooLarge(on?.limits ?? given.limits ?? {}, x)
    if (large !== undefined) return large
    const read = checkMessage(x), of = read.data
    if (of === undefined) return no('message', `The message is not understood: ${inOneText(read.faults)}.`,
      'Send one of the four messages, as the guide writes them.')
    // What an agent sends and is told is its own: writing into it later changes nothing here.
    const sent = copyOf(of), tells: Told | undefined = told && (answer => told(copyOf(answer)))
    if ((sent.do !== 'look' && sent.do !== 'request') || !('session' in sent) || sent.session !== name)
      return no('name', `This is the session ${name}: it takes a look and a request that name it.`,
        'Send what names no session, or another, to whoever holds the sessions.')
    /** Whoever let the agent in says it is gone: what it holds open ends, and nothing else does. It gives how to wait for that no longer. */
    const whenGone = (does: () => void): (() => void) => {
      const ends = (): void => void inTurn(async () => does())
      if (until?.aborted) ends(); else until?.addEventListener('abort', ends, { once: true })
      return () => until?.removeEventListener('abort', ends)
    }
    if (sent.do === 'look' && sent.open !== true) {
      const { do: _do, session: _session, open: _open, ...rest } = sent, before = [...requests].filter(one => one.agent === who.agent)
      const looked = (now: Inside): Answer => { comes(now, sent.from, who.agent); return look(now, who.agent, rest) }
      return new Promise((tell, fail) => {
        const now = (): void => {
          if (on?.isComputing && !before.some(one => requests.has(one))) looks.delete(now), tell(copyOf(looked(on)))
        }
        looks.add(now), now()
        if (looks.has(now)) inTurn(async () => {
          if (!looks.delete(now)) return
          const it = await inside()
          tell(copyOf('done' in it ? it : looked(it)))
        }).catch(fail)
      })
    }
    const mine = { ...who, key: sent.do === 'request' && sent.open !== undefined && sent.once !== undefined ? keyOf(who.agent, sent.once) : undefined }
    if (sent.do === 'request') requests.add(mine)
    const gives = inTurn<Answer>(async () => {
      const now = await inside()
      if ('done' in now) return now
      if (sent.do === 'look') {
        const { do: _do, session: _session, open: _open, ...rest } = sent
        comes(now, sent.from, who.agent)
        const before = new Set(now.openLooks), answer = openLook(now, who, rest, tells, until)
        for (const one of now.openLooks) if (!before.has(one)) whenGone(() => void on?.openLooks.delete(one))
        // What did not fit in the first answer is sent once that was given.
        if (answer.done && answer.cut !== undefined) queueMicrotask(() => void inTurn(async () => undefined))
        return answer
      }
      const { do: _do, session: _session, ...rest } = sent
      if (rest.action === 'end' && rest.tried === undefined) {
        const answer = await carry(now, who, rest)
        if (!answer.done) return answer
        const stays = await staysOf(now, who), more = stays.length === 0 ? 'Nothing that you kept of it stays.'
          : `What you kept of it stays: ${stays.join(', ')}.`
        await ends(now)
        return { done: true, told: `The session ${name} has ended: its copy and its lines are gone, and nothing of it runs. ${more}`, stays }
      }
      const key = rest.once === undefined ? undefined : keyOf(who.agent, rest.once)
      if (key === undefined || (rest.open === undefined && !now.openRequests.has(key))) return carry(now, who, rest)
      const was = now.openRequests.has(key), answer = await carryOpen(now, who, rest, until)
      const open = was ? undefined : now.openRequests.get(key)
      if (open !== undefined) open.off = whenGone(() => { if (on?.openRequests.has(key)) endRequest(on, key, true) })
      return answer
    }), gone = (): void => void requests.delete(mine)
    void gives.then(gone, gone)
    return gives
  }

  /** Lets go every agent that did not come from a role for as long as the role says (53). An open look counts as one that comes. */
  const letGo = (now: Inside): void => {
    for (const open of now.openLooks) comes(now, open.role, open.who.agent)
    for (const open of now.openRequests.values()) comes(now, open.sent.from, open.who.agent)
    for (const role of nearIn(now.copy).roles) {
      const here = now.copy.get(role)!, letsGo = here.role!['when left']
      if (letsGo === undefined) continue
      const stay = here.role!['taken by'].filter(agent => readAgent(agent)?.is === 'engine'
        || now.real - (now.lastFrom.get(`${role}\n${agent}`) ?? 0) < letsGo.after)
      for (const agent of here.role!['taken by']) if (!stay.includes(agent)) now.lost.set(`${role}\n${agent}`, { after: letsGo.after })
      if (stay.length < here.role!['taken by'].length) now.copy.put({ ...here, role: { ...here.role!, 'taken by': stay } })
    }
  }
  const pass = async (now: Inside, seconds: number): Promise<void> => {
    if (!(seconds > 0)) return
    const port = given['real time'], began = port?.now() ?? 0, from = now.time, spent = (): number =>
      (port === undefined ? 0 : port.now() - began)
    let slow = false
    for (let still = seconds; still > 1e-9;) {
      const left = whenLeft(now), until = left.it === 'runs on' ? Infinity : left.after - now.left, one = Math.min(still, until > 0 ? until : still, nextEnd(now))
      const to = now.speed > 0 && !slow ? Math.min(now.time + one * now.speed, Math.round((now.time + step) * 1e6) / 1e6) : now.time
      const real = to > now.time ? (to - now.time) / now.speed : slow ? Math.min(one, 1) : one
      if (to > now.time) { await round(now, to); await requestsOfEngines(now) }
      still -= real, now.real += real, now.left += real
      endLate(now, isComing)
      await letsLoose(now)
      if (now.openLooks.size > 0 || now.openRequests.size > 0) now.left = 0
      if (left.it !== 'runs on' && now.left >= left.after - 1e-9) { await (left.it === 'ends' ? ends(now) : rest(now)); return }
      letGo(now)
      // The time never runs ahead of an engine: where the seconds are used up, what was not computed is not made up (33).
      if (!slow && port !== undefined && spent() > seconds && still > 1e-9) slow = true
    }
    now.runsAt = slow ? Math.min(now.speed, Math.round((now.time - from) / Math.max(seconds, spent()) * 1000) / 1000) : now.speed
  }
  const session: Session = {
    name, get is() { return is }, get goesOn() { return on === undefined || goesOn(on) }, send,
    look: (agent, sent: LookSent = {}, told, until) => send(agent, { do: 'look', session: name, ...sent }, told, until),
    request: (agent, sent: RequestSent, until) => send(agent, { do: 'request', session: name, ...sent }, undefined, until),
    listed: agent => {
      if (written !== undefined && is === 'resting') return listedFrom(written, agent)
      if (on === undefined) return undefined
      // An agent is told at once, also in the middle of a change: as it was before it.
      const who: Who = whoOf(agent), now = on, roles = [...new Set([...nearIn(now.copy).roles, ...now.copy.touched()])].filter(role =>
        now.copy.settled(role)?.role?.['taken by'].includes(who.agent))
      return roles.length === 0 && who.agent !== now.startedBy ? undefined : { name, scenario: now.copy.settled('/')!.of, is: 'running', roles }
    },
    afterRights: () => whileItRuns(async now => letGoByRights(now), undefined),
    keptHere: kept => on !== undefined && on.lines.some(({ action, answer }) => action === 'keep' && answer?.done === true && Array.isArray(answer.seen) && answer.seen[0]?.name === kept),
    definitionsIn: () => (on === undefined ? [] : [...new Set([...on.copy.all()].map(({ of }) => of))]),
    roles: () => (on === undefined ? written === undefined ? undefined : rolesWritten(written) : new Map(nearIn(on.copy).roles.map(role => { const here = on!.copy.get(role)!; return [role, { 'taken by': here.role!['taken by'], needs: needs(on!.copy, here) }] }))),
    rest: () => whileItRuns(rest, undefined), write: () => whileItRuns(write, undefined),
    isToKeepItself: every => on !== undefined && Math.floor(on.time / every) > Math.floor(on.keptAt / every) && !stands(on),
    keepItself: (held, writes = false) => whileItRuns(now => keepItself(now, held, writes), []),
    wasLetGo: name => { if (on !== undefined) on.goesBackTo = on.goesBackTo.filter(one => one.name !== name) },
    pass: seconds => whileItRuns(now => pass(now, seconds), undefined),
  }
  const faults = faultsNow(first, () => true)
  return { session, answer: copyOf<Answer>({
    done: true, session: name, seen: { name: '/', of: first.copy.get('/')!.of, session: sessionNow(first) }, n: first.count,
      time: first.time, ...(faults.length > 0 ? { faults } : {}),
  }) }
}
