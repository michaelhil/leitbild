// One AI in one role: it listens, is woken, does one turn at a time, and is out when it left, was sent out or let go.

import { type Answer, type Line, type Refused, type RequestMessage, no } from '@leitbild/scenario'
import type { Limits } from './limits.ts'
import { type Listening, listen } from './listening.ts'
import type { MakeMind, Said } from './mind.ts'
import { type Causes, wakes, whatIsNew, whereItIs } from './waking.ts'
import type { Way } from './way.ts'

/** Real time: the one port for it. In seconds, counted from anywhere. */
export type Clock = { now(): number; after(seconds: number, does: () => void): () => void }

/** What the AIs of one session here have in common: whose requests brought what about, and when somebody else last did something. */
export type Together = { readonly causes: Causes; heardAt: number }

export type OneGiven = {
  /** As the forms write it: `ai ada for one`. And the person it comes for, whose words the task is. */
  readonly agent: string; readonly name: string; readonly for: string
  readonly session: string; readonly role: string; readonly task?: string
  readonly way: Way; readonly makeMind: MakeMind; readonly clock: Clock; readonly limits: Limits; readonly together: Together
  /** The number of the last line when it took the role: what was written before does not wake it. */
  readonly since: number
  /** Whether the role lets go whoever is away (53). */
  readonly letsGo: boolean
  /** A look was lost for no reason that lies in the role: the server is away, or the session rests. */
  readonly lost: () => void
  /** It is out; called once. */
  readonly out: (why: string) => void
  /** Told once it is out: whether its role is free, as far as is known here. */
  readonly freed: (isFree: boolean) => Promise<void>
}
export type One = Pick<OneGiven, 'agent' | 'name' | 'for' | 'session' | 'role' | 'letsGo' | 'way'> & {
  readonly isThinking: boolean
  /** How many turns its model was asked for, and what the last of them came to. */
  readonly turns: number; readonly last: Said | undefined
  /** Holds the looks open that are not, or finds that the role is its no more. */
  listens(): Promise<void>
  /** Hears nothing until it listens again; then it is told what was written meanwhile. */
  dozes(): void
  /** Leaves its role, wherever it is with what it does. */
  leaves(why: string): Promise<void>
  /** It was found to have its role no more, whoever did it: it counts as sent out, and never takes the role again by itself. */
  isSentOut(): void
  /** Its proof counts no more, as when its person signed out. It can request nothing, so its role stays taken until it is let in anew. */
  isRefused(why: string): void
}

const GONE = 'its role is its own no more: it was sent out or let go, or the session has ended'
export const failure = (x: unknown): string => (x instanceof Error ? x.message : String(x))

/** The AI whose way it is leaves the role. Whether it is free then: also where the AI had it no more. */
export const letsGoOfRole = async (way: Way, session: string, role: string): Promise<boolean> => {
  try {
    const answer = await way.send({ do: 'request', session, component: role, action: 'leave' })
    return answer.done || answer.because === 'role' || answer.because === 'name'
  } catch { return false }
}

export const startOne = (given: OneGiven): One => {
  const { agent, name, session, role, way, clock, limits, together, letsGo } = given, over = new AbortController()
  let thinking = false, turns = 0, inARow = 0, sent = 0, last: Said | undefined
  let waiting: Line[] = [], soon: (() => void) | undefined, woken: number[] = []

  const ends = (why: string): void => {
    if (over.signal.aborted) return
    over.abort(why)
    soon?.()
    listening.close(), mind.close()
    given.out(why)
  }
  const listens = async (): Promise<void> => {
    if (over.signal.aborted) return
    let not: Refused | undefined
    try { not = await listening.sync() } catch { return given.lost() }
    if (not === undefined || over.signal.aborted) return
    if (not.because === 'role' || not.because === 'name') isSentOut()
    else if (not.because === 'agent') isRefused(not.why)
    else given.lost()
  }
  const isRefused = (why: string): void => { if (!over.signal.aborted) ends(why), void given.freed(false) }
  const isSentOut = (): void => { if (!over.signal.aborted) ends(GONE), void given.freed(true) }
  const listening: Listening = listen({
    way, session, from: role, since: given.since,
    heard: line => {
      if (line.action !== undefined && line.by !== undefined) together.causes.note({ n: line.n, time: line.time, component: line.through ?? line.component, by: line.by }, true)
      waiting.push(line)
      plan(limits.settles)
    },
    // Sent out or let go, it is refused; a place its role sees no more is refused too, and then the role is still its own.
    lost: why => { if (typeof why === 'string' || why.because === 'server') given.lost(); else void listens() },
  })
  /** What the AI sends goes through here: it is held to so many messages in one turn, and what it requested is known as its own. */
  const mind = given.makeMind({
    name, for: given.for, session, persona: whereItIs({ agent, role, session, for: given.for }),
    send: async (message, signal): Promise<Answer> => {
      if ((sent += 1) > limits.sends) return no('limit', `You have sent ${limits.sends} messages in this turn, which is the most.`, 'End your turn now, and say what is still to be done.')
      const answer = await way.send(message, signal), one = message as { readonly do: string } & Partial<Omit<RequestMessage, 'do'>>
      if (one.do === 'request' && one.session === session && one.component !== undefined && answer.done && answer.n !== undefined) together.causes.note({ n: answer.n, time: answer.time ?? 0, component: one.component, by: agent })
      return answer
    },
  })

  /** Considers what waits after so many seconds, so that what comes together is given together. */
  const plan = (seconds: number): void => {
    if (thinking || soon !== undefined || over.signal.aborted) return
    soon = clock.after(seconds, () => { soon = undefined; consider() })
  }
  const consider = (): void => {
    const by = (line: Line): string | undefined => together.causes.of(line), why = waiting.filter(line => wakes(line, agent, by(line), listening.mayRequest))
    const fromOthers = why.filter(line => !by(line)?.startsWith('ai '))
    if (fromOthers.length > 0) together.heardAt = clock.now(), inARow = 0
    // Two AIs do not answer each other without end. What they said is not lost: it is given when somebody else wakes this one.
    if (why.length === 0 || (fromOthers.length === 0 && inARow >= limits.inARow)) { waiting = waiting.slice(-limits.held); return }
    woken = woken.filter(at => at > clock.now() - limits['turns in'])
    if (woken.length >= limits.turns) return plan(woken[0]! + limits['turns in'] - clock.now())
    if (fromOthers.length === 0) inARow += 1
    const news = waiting.filter(line => line.refuses !== undefined || by(line) !== agent)
    waiting = []
    void thinks('session', whatIsNew(news))
  }
  const thinks = async (from: string, told: string): Promise<void> => {
    const late = new AbortController(), stops = clock.after(limits.thinks, () => late.abort(`it took longer than ${limits.thinks} seconds`))
    thinking = true, sent = 0, turns += 1
    woken.push(clock.now())
    try { last = await mind.wake(from, told, AbortSignal.any([late.signal, over.signal])) } catch (x) { last = { failed: failure(x) } }
    stops()
    thinking = false
    if (waiting.length > 0) plan(limits.settles)
  }

  const one: One = {
    agent, name, for: given.for, session, role, letsGo, way,
    get isThinking() { return thinking }, get turns() { return turns }, get last() { return last },
    listens, isSentOut, isRefused,
    dozes: () => listening.close(),
    leaves: async why => {
      if (over.signal.aborted) return
      ends(why)
      // Where the way is lost the role stays taken, and stays written down as taken: it is let go later.
      await given.freed(await letsGoOfRole(way, session, role))
    },
  }
  if (given.task !== undefined) void thinks(`person ${given.for}`, given.task)
  return one
}
