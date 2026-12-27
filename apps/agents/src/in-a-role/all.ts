// The AIs this program runs in sessions: a person asks one into a role, and sends it out again.
//
// MODEL: how a person asks an AI into a role is in no statement: an AI takes a role as a person does (46), from no role and with no
// yes of anybody. It is read so: whoever lets AIs in (83, 84) is asked, outside of any session, and the AI requests `take` by itself.
// To send it out needs nothing new: `leave` with `who`, from a role that may change the role (53), or whoever it comes for asks here.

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
  readonly is: 'listening' | 'thinking' | 'dozing' | 'out'; readonly turns: number; readonly last?: Said; readonly why?: string
}
export type AIs = {
  /** `person` has a way of their own: an AI is asked only into a session in which the person is. */
  askIn(person: { readonly name: string; readonly way: Way }, letIn: () => Promise<LetIn | Refused>, asked: Asked): Promise<Told | Refused>
  /** Lets go the roles that AIs of this person still have from before this program was started, or from when no server answered.
   *  Each AI is let in anew for it, which takes the proof of its person: so it is done whenever that person asks for anything. */
  letsGoLeft(person: string, letIn: (name: string) => Promise<LetIn | Refused>): Promise<void>
  sendOut(person: string, session: string, name: string): Promise<Told | Refused>
  /** Those that come for a person, and those that went out lately: in one session each name once, as it is now. */
  of(person: string): readonly Told[]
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
  /** Those of `left` that are being let go now: whoever asks for the same waits for it. */
  const letting = new Map<Taken, Promise<void>>()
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
  /** An AI is out: its role is free and written down no more, or it is let go later. */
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
      const mine = await person.way.send({ do: 'look' })
      if (!mine.done) return mine
      if (!(mine.seen as readonly Listed[]).some(one => one.name === session && one.is !== undefined))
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
      if (!answer.done) return 'unknown'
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

  return {
    askIn,
    letsGoLeft: async (person, letIn) => {
      const mine = left.filter(one => one.for === person && !leaving.has(`${one.session}\n${one.name}`))
      const lets = async (one: Taken): Promise<void> => {
        try {
          // Its name as the Host gives it holds the name of its person (84); the Host is asked for the part before that.
          const come = await letIn(one.name.slice(0, -` for ${person}`.length))
          if ('done' in come || come.who.name !== one.name) return
          if (groups.get(one.session)?.ones.get(one.name)?.role === one.role) return
          if (await letsGoOfRole(come.way, one.session, one.role)) await freed(one, true), tell(`ai ${one.name} let go ${one.role} in ${one.session}, which it had from before`)
        } catch (x) { tell(`ai ${one.name} still has ${one.role} in ${one.session}: ${failure(x)}`) } finally { letting.delete(one) }
      }
      await Promise.all(mine.map(one => {
        const under = letting.get(one) ?? lets(one)
        letting.set(one, under)
        return under
      }))
    },
    sendOut: async (person, session, name) => {
      const one = groups.get(session)?.ones.get(name)
      if (one === undefined || one.for !== person) return no('name', `No AI ${name} that comes for you is in ${session}.`, 'Look which are there.')
      await one.leaves(`person ${person} sent it out`)
      return outs.find(({ told }) => told.session === session && told.name === name)!.told
    },
    of: person => {
      const told = [...all().filter(one => one.for === person).map(one => toldOf(one)), ...outs.filter(out => out.person === person).map(out => out.told)]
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
