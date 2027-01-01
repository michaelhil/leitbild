// The AIs this program runs in sessions: a person asks one into a role, and sends it out again.

import { type Answer, type Listed, type Proven, type Refused, type Seen, no } from '@leitbild/scenario'
import type { Limits } from './limits.ts'
import type { MakeMind, Said } from './mind.ts'
import { type Clock, type One, type Together, failure, letsGoOfRole, startOne } from './one.ts'
import { createCauses } from './waking.ts'
import type { Way } from './way.ts'
import { type Taken, type WrittenDown, isSame } from './written-down.ts'

/** An AI that was let in: who it is, the way it has, and until when its proof holds, in seconds of the clock. */
export type LetIn = { readonly who: Proven & { readonly sort: 'ai' }; readonly way: Way; readonly until: number }
export type Given = {
  readonly clock: Clock
  readonly limits: Limits
  readonly makeMind: MakeMind
  readonly written: WrittenDown
  /** Told what whoever runs this program should read. */
  readonly tell: (words: string) => void
}
export type Asked = { readonly session: string; readonly role: string; readonly task?: string }
/** One AI as it is told to the person it comes for. */
export type Told = {
  readonly name: string; readonly session: string; readonly role: string
  readonly is: 'listening' | 'thinking' | 'dozing' | 'not running' | 'out'; readonly turns: number; readonly last?: Said; readonly why?: string
}
/** A person who asks, with a way of their own. */
export type Person = { readonly name: string; readonly way: Way }
export type AIs = {
  /** `person` has a way of their own: an AI is asked only into a session in which the person is. */
  askIn(person: Person, letIn: () => Promise<LetIn | Refused>, asked: Asked): Promise<Told | Refused>
  /** One that runs leaves its role. One that does not run but still has it is let in anew for this alone, where it comes for whoever
   *  asks; another's is let go by the person themselves, from a role of theirs that may (53). */
  sendOut(person: Person, letIn: (name: string) => Promise<LetIn | Refused>, session: string, name: string): Promise<Told | Refused>
  /** Those that come for a person, and those that went out lately: in one session each name once, as it is now. With them those that
   *  do not run and still have a role in a session in which the person is, whoever they come for. */
  of(person: Person): Promise<readonly Told[]>
  /** Real time has gone on: to be called about every second. */
  tick(): Promise<void>
  /** Every AI leaves its role, before the program stops. */
  stop(): Promise<void>
}
/** The AIs of one session. They doze together: one that listened would keep the session from resting, and so wake the others. */
type Group = Together & { readonly session: string; readonly ones: Map<string, One & { readonly until: number }>; readonly restsAfter: number | undefined; dozesUntil: number | undefined; lookedAt: number; busy: boolean }

/** How long before its proof ends an AI leaves, and how many that are out are still told. */
const BEFORE = 300, OUTS = 200

export const createAIs = ({ clock, limits, makeMind, written, tell }: Given): AIs => {
  const groups = new Map<string, Group>(), outs: { readonly person: string; readonly told: Told }[] = [], coming = new Set<string>(), leaving = new Set<string>()
  let stopping = false, left: readonly Taken[] = written.before
  const toldOfLeft = ({ name, session, role }: Taken): Told => {
    const why = outs.find(({ told }) => told.name === name && told.session === session)?.told.why?.replace(/\.$/, '') ?? 'the program that ran it ended'
    return { name, session, role, is: 'not running', turns: 0, why: `${why}, and it still has its role` }
  }
  /** The session as the person has it: undefined where they are not in it. */
  const inSession = async (way: Way, session: string): Promise<Listed | undefined> => {
    const mine = await way.send({ do: 'look' })
    return mine.done ? (mine.seen as readonly Listed[]).find(one => one.name === session && one.is !== undefined) : undefined
  }
  const all = (): One[] => [...groups.values()].flatMap(group => [...group.ones.values()])
  const toldOf = (one: One, why?: string): Told => ({
    name: one.name, session: one.session, role: one.role, turns: one.turns, ...(one.last === undefined ? {} : { last: one.last }), ...(why === undefined ? {} : { why }),
    is: why !== undefined ? 'out' : one.isThinking ? 'thinking' : groups.get(one.session)?.dozesUntil !== undefined ? 'dozing' : 'listening',
  })
  const refusedFor = (person: string, session: string): Refused | undefined => {
    const now = [...all().map(one => ({ for: one.for, session: one.session })), ...[...coming].map(key => { const [of = '', to = ''] = key.split('\n'); return { for: of, session: to } })]
    const most = (what: string, many: number): Refused => no('limit', `${what} has at most ${many} AIs here.`, 'Send one out first, or ask again later.')
    if (stopping) return no('server', 'This program is stopping.', 'Ask again when it is there again.')
    if (now.length >= limits.all) return most('This server', limits.all)
    if (now.filter(one => one.for === person).length >= limits.ofOne) return most('One person', limits.ofOne)
    return now.filter(one => one.session === session).length >= limits.inOneSession ? most('One session', limits.inOneSession) : undefined
  }

  /** Whether the role lets go whoever is away: the list of the session's roles says it (forms 11). */
  const letsGoOf = async (way: Way, session: string, role: string): Promise<boolean> => {
    const roles = await way.send({ do: 'look', session })
    return roles.done && ((roles.seen as readonly Seen[]).find(one => one.name === role)?.role?.['when left'] ?? null) !== null
  }
  /** An AI is out: its role is free and written down no more, or it still has it, and is told as not running. */
  const freed = async (taken: Taken, isFree: boolean): Promise<void> => {
    if (!isFree) { left = [...left.filter(one => !isSame(one, taken)), taken]; return }
    left = left.filter(one => !isSame(one, taken))
    try { await written.away(taken) } catch (x) { tell(`which AIs have roles could not be written down: ${failure(x)}`) }
  }

  const askIn: AIs['askIn'] = async (person, letIn, { session, role, task }) => {
    const over = refusedFor(person.name, session)
    if (over !== undefined) return over
    const key = `${person.name}\n${session}\n${crypto.randomUUID()}`
    coming.add(key)
    try {
      if (await inSession(person.way, session) === undefined)
        return no('role', `You did not start ${session} and have no role in it.`, 'Take a role in it first, then ask the AI in.')
      const come = await letIn()
      if ('done' in come) return come
      const { who, way, until } = come, agent = `ai ${who.name}`
      const itself = `${session}\n${who.name}`
      if (groups.get(session)?.ones.has(who.name) || leaving.has(itself)) return no('name', `${agent} is in ${session} already.`, 'Send it out first, or ask one in with another name.')
      const place: Taken = { session, role, name: who.name, for: who.for }
      leaving.add(itself)
      let taken: Answer
      try {
        // Another role that it still had from before is let go first.
        for (const old of left.filter(one => one.session === session && one.name === who.name && one.role !== role)) if (await letsGoOfRole(way, session, old.role)) await freed(old, true)
        await written.put(place)
        taken = await way.send({ do: 'request', session, component: role, action: 'take' })
      } catch (x) { await freed(place, false); throw x } finally { leaving.delete(itself) }
      if (!taken.done) { await freed(place, true); return taken }
      left = left.filter(one => !isSame(one, place))
      const letsGo = await letsGoOf(way, session, role), root = await way.send({ do: 'look', session, from: role, component: '/' })
      const rests = root.done ? (root.seen as Seen).session?.['when left'] : undefined
      const group = groups.get(session) ?? {
        session, ones: new Map(), causes: createCauses(), heardAt: clock.now(), restsAfter: rests?.it === 'runs on' ? undefined : rests?.after ?? 30, dozesUntil: undefined, lookedAt: clock.now(), busy: false,
      } satisfies Group
      groups.set(session, group)
      group.heardAt = clock.now()
      const one = startOne({
        agent, name: who.name, for: who.for, session, role, way, makeMind, clock, limits, letsGo, together: group, since: taken.n ?? 0, ...(task === undefined ? {} : { task }),
        lost: () => { group.dozesUntil ??= clock.now() + 5; for (const other of group.ones.values()) other.dozes() },
        freed: async isFree => { await freed(place, isFree); leaving.delete(itself) },
        out: why => {
          leaving.add(itself)
          outs.unshift({ person: who.for, told: toldOf(one, why) }), outs.splice(OUTS)
          group.ones.delete(who.name)
          if (group.ones.size === 0 && groups.get(session) === group) groups.delete(session)
          tell(`${agent} is out of ${role} in ${session}: ${why}`)
        },
      })
      group.ones.set(who.name, Object.assign(one, { until }))
      await wakeUp(group)
      return toldOf(one)
    } finally { coming.delete(key) }
  }

  const wakeUp = async (group: Group): Promise<void> => {
    group.dozesUntil = undefined, group.lookedAt = clock.now()
    await Promise.all([...group.ones.values()].map(one => one.listens()))
  }
  /** With all looks closed: whether the session runs. A look that names no session lets none go on and keeps none from resting (87). */
  const looksUp = async (group: Group): Promise<void> => {
    group.dozesUntil = clock.now() + limits.looksAgain
    // Each is asked for by itself: one may have been sent out while the others were not.
    const are = await Promise.all([...group.ones.values()].map(async one => {
      const answer = await one.way.send({ do: 'look' })
      if (!answer.done) { if (answer.because === 'agent') one.isRefused(answer.why); return 'unknown' }
      const found = (answer.seen as readonly Listed[]).find(each => each.name === group.session)
      if (found?.roles.includes(one.role) !== true) one.isSentOut()
      return found?.is
    }))
    if (are.includes('running') && group.ones.size > 0) { group.heardAt = clock.now(); await wakeUp(group) }
  }
  const passIn = async (group: Group): Promise<void> => {
    const now = clock.now(), ones = [...group.ones.values()], still = now - group.heardAt
    await Promise.all(ones.filter(one => now >= one.until - BEFORE).map(one => one.leaves('the time for which it was let in is over; ask it in again')))
    if (group.ones.size === 0) return
    if (group.dozesUntil !== undefined) return now >= group.dozesUntil ? looksUp(group) : undefined
    if (ones.some(one => one.isThinking)) return
    if (still >= limits.away) await Promise.all(ones.filter(one => one.letsGo).map(one => one.leaves(`nobody said anything for ${limits.away} seconds`)))
    const [...there] = group.ones.values()
    if (still >= limits.quiet && group.restsAfter !== undefined && there.length > 0 && !there.some(one => one.letsGo)) {
      for (const one of there) one.dozes()
      group.dozesUntil = now + group.restsAfter + 10
    } else if (now - group.lookedAt >= limits.looksAgain) { group.lookedAt = now; await Promise.all(there.map(one => one.listens())) }
  }

  const sendOut: AIs['sendOut'] = async (person, letIn, session, name) => {
    const itself = `${session}\n${name}`, one = groups.get(session)?.ones.get(name)
    const nowOf = (): Told | undefined => { const has = left.find(each => each.session === session && each.name === name); return has === undefined ? outs.find(({ told }) => told.session === session && told.name === name)?.told : toldOfLeft(has) }
    if (one !== undefined && one.for === person.name) {
      await one.leaves(`person ${person.name} sent it out`)
      // Its own proof may count no more, as where its person signed in or out: then it still has the role, and is let in anew for this.
      if (!left.some(each => each.session === session && each.name === name)) return nowOf()!
      const again = await sendOut(person, letIn, session, name).catch(() => nowOf()!)
      return 'done' in again ? nowOf()! : again
    }
    const has = left.find(each => each.session === session && each.name === name), none = no('name', `No AI ${name} that you can send out is in ${session}.`, 'Look which are there.')
    if (has === undefined || one !== undefined || leaving.has(itself)) return none
    leaving.add(itself)
    try {
      if (has.for === person.name) {
        // Its name holds the name of its person (84); the Host is asked for the part before that.
        const come = await letIn(name.slice(0, -` for ${person.name}`.length))
        if ('done' in come) return come
        if (!(await letsGoOfRole(come.way, session, has.role))) return no('server', `${has.role} could not be let go.`, 'Send it out again later.')
      } else {
        const mine = await inSession(person.way, session)
        if (mine === undefined) return none
        let answer: Answer = no('role', `You have no role in ${session}.`, 'Take one that may change the role of the AI.')
        for (const from of mine.roles) if (!answer.done) answer = await person.way.send({ do: 'request', session, from, component: has.role, action: 'leave', with: { who: `ai ${name}` } })
        if (!answer.done) return answer
      }
      outs.unshift({ person: has.for, told: { ...toldOfLeft(has), is: 'out', why: `person ${person.name} sent it out` } }), outs.splice(OUTS)
      const told = outs[0]!.told
      await freed(has, true)
      return told
    } finally { leaving.delete(itself) }
  }

  return {
    askIn, sendOut,
    of: async person => {
      const ofOthers = left.filter(one => one.for !== person.name), mine = ofOthers.length === 0 ? undefined : await person.way.send({ do: 'look' })
      const isIn = (session: string): boolean => mine?.done === true && (mine.seen as readonly Listed[]).some(one => one.name === session && one.is !== undefined)
      const told = [
        ...all().filter(one => one.for === person.name).map(one => toldOf(one)),
        ...left.filter(one => one.for === person.name || isIn(one.session)).map(toldOfLeft),
        ...outs.filter(out => out.person === person.name).map(out => out.told),
      ]
      return told.filter((one, i) => told.findIndex(other => other.session === one.session && other.name === one.name) === i)
    },
    tick: async () => {
      await Promise.all([...groups.values()].filter(group => !group.busy).map(async group => {
        group.busy = true
        // The server of the sessions may be away: what was not done now is done at a later tick.
        try { await passIn(group) } catch (x) { tell(`the AIs of ${group.session} wait: ${failure(x)}`) }
        finally { group.busy = false }
      }))
    },
    stop: async () => { stopping = true; await Promise.all(all().map(one => one.leaves('the program that runs it stops'))) },
  }
}
