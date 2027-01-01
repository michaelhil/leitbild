// The one client for views (108): look at definitions, start, look, request, and the look that stays open. Every view reaches a
// session through this and through nothing else. It decides nothing: it sends the four messages, holds what the roles may see as
// the one form, and tells the view what came, went and changed (107).
//
// It reaches the server through a port, so that a test runs it on a session in memory. It makes no time and no names itself.

import { type Answer, type AnswerFault, type Data, type Definition, type Done, type Line, type Listed, type LookMessage, type Message, type Named, type Refused, type RequestMessage, type Seen, type Use, definitionOver, same } from '@leitbild/scenario'
import { asSentence } from './sentence.ts'
import { type Changes, type Held, allIn, between, laidOver } from './held.ts'

/** What stays open, until it is closed. */
export type Open = { send(message: RequestMessage): void; close(): void }
/** How messages reach the server of the sessions. */
export type Transport = {
  /** One message, and its answer. It fails where the message or the answer did not get through: a refusal is an answer. */
  send(message: Message): Promise<Answer>
  /** What stays open, a look or a request: `told` is given the first answer and each one after it (92). `broken` is called once, where
   *  the way to the server is lost; after `close` neither is. A request that stays open is sent again with `send`, with other data. */
  open(message: LookMessage | RequestMessage, told: (answer: Answer) => void, broken: (why: string) => void): Open
}
export type Given = {
  readonly transport: Transport
  /** Waits so many real seconds: before a message is sent again, and before a broken look is opened again. */
  readonly wait: (seconds: number) => Promise<void>
  /** A new name of one part for a request, so that it is carried out once however often it is sent (104). */
  readonly newName: () => string
  /** Real seconds, from any moment on. Left out: this program's own. */
  readonly clock?: () => number
}

/** What a look that stays open has told since the view was last told. */
export type Told = Changes & {
  /** The lines that are new. Those told again since they count now, or do not count any more, are only in what the watch holds. */
  readonly written: readonly Line[]
}
/** What a role sees, held as it is now. */
export type Watch = {
  readonly from: string
  /** The components it holds a look open at: only of these are the lines told that an engine writes of itself, as a log does (forms 9). */
  readonly places: readonly string[]
  /** `broken`: the way to the server is lost, what is held is what was last told, and the look is opened again by itself.
   *  `over`: the role is no longer the agent's, or the session has ended; `why` is the refusal that said so. */
  readonly is: 'open' | 'broken' | 'over'
  readonly why?: string
  /** The session's time and the number of its last line, as last told. */
  readonly time: number
  readonly n: number
  readonly components: ReadonlyMap<string, Held>
  /** What was written down, in the order of the numbers, as far as this role was told: of the newest `HOLDS` lines those that count, or all
   *  where the view asked for the undone ones too, each with its `undone`. */
  readonly lines: readonly Line[]
  /** What the looks say is wrong: links that lead nowhere, engines that stand. */
  readonly faults: readonly AnswerFault[]
  close(): void
}
/** `reverses`: the number of the line it takes back (98). `tried`: answered as it would be, and nothing is changed (103). With no `once` the request gets a name of its own. */
export type RequestMore = { readonly tried?: true; readonly once?: string; readonly reverses?: number }
/** A request that stays open (105): the engine follows what is sent until it is closed, or until the way to the server is lost. */
export type HeldRequest = { change(sent: Named<Data>): void; close(): void }
/** One session, as a view reaches it. */
export type InSession = {
  readonly name: string
  /** The roles of the session, and who may take each (86). */
  roles(): Promise<Answer>
  /** One look, answered once (90). */
  look(from: string, more?: Pick<LookMessage, 'component' | 'word' | 'since' | 'undone' | 'as' | 'after'>): Promise<Answer>
  /** Holds open what the role sees. `told` is called with each change, and with none of them where only the time or `is` is otherwise.
   *  With `component`, only that one is watched. `undone`: the lines that do not count now are told too. */
  watch(from: string, told: (told: Told) => void, component?: string, undone?: true): Promise<Watch | Refused>
  /** Requests an action of a component, from a role or, for take, leave and end, with none. Requests are sent in the order given. */
  request(from: string | undefined, component: string, action: string, sent?: Named<Data>, more?: RequestMore): Promise<Answer>
  /** Requests an action that stays open, and holds it on until it is closed; `told` is given each answer that says something else than the one before. */
  hold(from: string, component: string, action: string, sent: Named<Data>, told: (answer: Answer) => void): HeldRequest
}
export type Client = {
  /** What is filed under a name, or has a word: every definition or part of a name, also where the answers were cut. */
  definitions(look?: { readonly name?: string; readonly word?: string }): Promise<Answer>
  /** One definition with everything of the definitions it is of (7). Undefined: not there, or not for this agent. */
  definition(name: string): Promise<Definition | undefined>
  /** Starts a session (89). The answer says its name. */
  start(scenario: string): Promise<Answer>
  /** The sessions of this agent, and what it kept (87). */
  mine(): Promise<Answer>
  session(name: string): InSession
  /** Nobody looks: from now on no view is told anything, and after `RESTS` real seconds the looks are closed too, unless something is held: then once it is not. What is held stays. */
  rest(): void
  /** Somebody looks again: the views are told at once what is so, and looks that were closed are opened from where they were. */
  wake(): void
}
/** So many real seconds a look stays open while nobody looks: a camera that moves past rests a view too, and only for a moment. */
export const RESTS = 30

/** So many lines a watch holds; a look at a log, or with `since`, tells older ones. */
export const HOLDS = 1000
/** A message that did not get through is sent so many times in all. */
const SENDS = 3
/** The longest wait before a broken look is opened again, in real seconds. */
const LONGEST = 30
/** So many times what is held is sent within the time after which the server lets go: one that is lost or late on the way lets go of nothing. */
const SENT_WITHIN = 5
const NONE: Told = { came: [], went: [], changed: [], written: [] }
const inside = (name: string, place: string): boolean => place === '/' || name === place || name.startsWith(`${place}/`)
/** Whether both are the same line, also where one of them counts and the other does not. When each was written in real time is not looked at: a server that
 *  ended hard writes the same line again. */
export const isLine = ({ undone: _a, 'written at': _at, ...one }: Line, { undone: _b, 'written at': _then, ...other }: Line): boolean => same(one, other)
const words = (failure: unknown): string => (failure instanceof Error ? failure.message : String(failure))
/** The one component a look told, and undefined where it was refused or told a list. */
export const seenIn = (answer: Answer): Seen | undefined =>
  answer.done && typeof answer.seen === 'object' && !Array.isArray(answer.seen) && !('form' in answer.seen) ? answer.seen as Seen : undefined
/** Of a list of data that each say `name`: the names. */
export const namesIn = (answer: Answer): string[] =>
  answer.done && Array.isArray(answer.seen) ? answer.seen.flatMap(each => (typeof each.name === 'string' ? [each.name] : [])) : []

export const createClient = ({ transport, wait, newName, clock = () => performance.now() / 1000 }: Given): Client => {
  // A browser slows down the timers of a page that nobody sees, to one a minute in the end. What comes from the server is not slowed down: so with each thing a
  // look tells, whatever is held and due is sent again too. Where something moves, something is told.
  const holding = new Set<() => void>()
  /** Sends a message, and again where it did not get through. A look changes nothing, and a request says `once`. */
  const send = async (message: Message, times = SENDS): Promise<Answer> => {
    try { return await transport.send(message) }
    catch (failure) {
      // It was not answered, so this is the client's own word; `because` says that it may be sent again (forms 11).
      if (times <= 1) return { done: false, because: 'server', why: `The server was not reached: ${words(failure)}`, instead: 'Send it again when the server can be reached.' }
      await wait(SENDS - times + 1)
      return send(message, times - 1)
    }
  }
  /** A look that gives a list, sent on until nothing is cut. */
  const whole = async <M extends Message & { readonly after?: string }>(message: M): Promise<Answer> => {
    const answer = await send(message)
    if (!answer.done || answer.cut === undefined || !Array.isArray(answer.seen)) return answer
    const rest = await whole({ ...message, after: answer.cut.after })
    if (!rest.done || !Array.isArray(rest.seen)) return rest
    const { cut: _, ...all } = answer
    return { ...all, seen: [...answer.seen, ...rest.seen] }
  }

  // A definition with its number is never written again (8), so it is asked for once.
  const known = new Map<string, Promise<Definition | undefined>>()
  /** The session this page is in. */
  let through: string | undefined
  const readDefinition = async (name: string): Promise<Definition | undefined> => {
    // What somebody kept for fewer is seen through the session it is in.
    const answer = await send({ do: 'look at definitions', name, ...(through !== undefined && name.startsWith('agent/') ? { session: through } : {}) })
    if (!answer.done) { if (answer.because === 'server') known.delete(name); return undefined }
    const said = answer.seen as Definition | readonly unknown[] | undefined
    if (said === undefined || Array.isArray(said) || !('form' in said)) return undefined
    const own = said as Definition, base = own.of === undefined ? undefined : await definition(own.of)
    return base === undefined ? own : definitionOver(base, own)
  }
  const definition = (name: string): Promise<Definition | undefined> => {
    if (!name.includes('#')) return readDefinition(name)
    const has = known.get(name) ?? readDefinition(name)
    known.set(name, has)
    return has
  }

  // While nobody looks: `still`, no view is told; `closed`, the looks are closed too. Each watch does its part.
  type Rests = { closes(): void; wakes(): void }
  const watching = new Set<Rests>()
  let resting: 'still' | 'closed' | undefined, turns = 0, isLong = false
  /** While something is held the looks stay open: they are what keeps it held in a page that nobody sees. */
  const closes = (): void => { if (resting === 'still' && isLong && holding.size === 0) { resting = 'closed'; for (const each of watching) each.closes() } }
  const rest = (): void => {
    if (resting !== undefined) return
    resting = 'still', isLong = false
    const turn = turns += 1
    void wait(RESTS).then(() => { if (turn === turns) { isLong = true; closes() } })
  }
  const wake = (): void => { if (resting === undefined) return; resting = undefined, turns += 1; for (const each of watching) each.wakes() }

  const session = (name: string): InSession => {
    // What was refused before may be seen from in there.
    if (through !== name) through = name, known.clear()
    let last: Promise<unknown> = Promise.resolve()

    const watch: InSession['watch'] = async (from, told, component, undone) => {
      const first: Answer = component === undefined ? await whole({ do: 'look', session: name, from }) : { done: true, seen: [{ name: component }] }
      if (!first.done) return first
      // A look that stays open is of one component (forms 10): here one for each place the role sees, but none inside another.
      const sees = namesIn(first), places = sees.filter((place, i) => sees.indexOf(place) === i && !sees.some(other => other !== place && inside(place, other)))
      type Place = { readonly name: string; use?: Use; time?: number; is: Watch['is']; why?: string; faults: readonly AnswerFault[]; close: () => void; rests?: true }
      const all: Place[] = places.map(place => ({ name: place, is: 'open', faults: [], close: () => undefined }))
      const held = { time: first.time ?? 0, n: first.n ?? 0, components: new Map<string, Held>() as ReadonlyMap<string, Held>, all: [] as readonly Line[], lines: [] as readonly Line[], closed: false }
      /** What the view was told last, and the lines it is still to be told. */
      let known: ReadonlyMap<string, Held> = held.components, untold: readonly Line[] = []

      const tell = (written: readonly Line[]): void => {
        const now = new Map<string, Held>()
        for (const place of all) if (place.use !== undefined) allIn(place.name, place.use, now)
        held.components = now, untold = [...untold, ...written]
        if (resting !== undefined) return
        const changes = between(known, now), lines = untold
        known = now, untold = []
        told({ ...NONE, ...changes, written: lines })
      }
      const isTold = (line: Line): boolean => undone === true || line.undone === undefined
      /** Holds lines it has not yet, and gives those. After a break the server tells all it has written since `anew`, and that stands in the
       *  place of what was held: a server that ended hard goes on from what it wrote last, and numbers come again (forms 7). */
      const writes = (place: Place, lines: readonly Line[], anew?: number): readonly Line[] => {
        const has = new Map(held.all.filter(line => inside(line.component, place.name)).map(line => [line.n, line])), now = new Map(lines.map(line => [line.n, line]))
        const written = [...now.values()].filter(line => { const old = has.get(line.n); return old === undefined || (anew !== undefined && !isLine(old, line)) })
        // A line told again under its number stands in the place of the old one: it counts now, or does not any more (forms 11).
        const stay = held.all.filter(line => !now.has(line.n) && (anew === undefined || line.n <= anew || !inside(line.component, place.name)))
        if (lines.length > 0 || anew !== undefined) {
          held.all = [...stay, ...now.values()].sort((a, b) => a.n - b.n).slice(-HOLDS)
          held.lines = held.all.filter(isTold)
        }
        return written.filter(isTold)
      }
      /** The first line of a place that is held. After a break the look begins with it: told as it is held, all after it is told too. */
      const firstOf = (place: Place): Line | undefined => held.all.find(line => inside(line.component, place.name))
      const open = (place: Place, tries: number, opened: () => void, whole = false): void => {
        const anchor = whole ? undefined : firstOf(place), since = place.use === undefined ? undefined : anchor === undefined ? 0 : anchor.n - 1
        /** `begins`: no answer came yet; `first`: the first is not whole yet. */
        let begins = true, first = true, came: readonly Line[] = []
        place.is = 'open'
        const broken = (why: string): void => {
          if (held.closed || place.is !== 'open') return
          place.is = 'broken', place.why = why
          delete place.time
          tell([])
          opened()
          void wait(Math.min(LONGEST, 2 ** tries)).then(() => { if (held.closed) return; if (resting === 'closed' && place.use !== undefined) place.rests = true; else open(place, tries + 1, opened) })
        }
        const { close } = transport.open({ do: 'look', session: name, from, component: place.name, open: true, ...(since === undefined ? {} : { since }), ...(undone ? { undone } : {}) }, answer => {
          for (const holdsOn of [...holding]) holdsOn()
          if (held.closed || place.is !== 'open') return
          if (!answer.done) {
            place.close()
            // The server could not now, and may later (forms 11): so too where a look that was open is one too many, as when all come back
            // to a server at once. Any other refusal ends the look.
            if (answer.because === 'server' || (answer.because === 'limit' && place.use !== undefined)) return broken(answer.why)
            place.is = 'over', place.why = answer.why
            delete place.use, delete place.time
            tell([])
            return opened()
          }
          // The first answer is whole, also after a break; each one after it says what differs (forms 11).
          if (answer.seen !== undefined) { const { name: _, ...said } = answer.seen as Seen; place.use = laidOver(begins ? undefined : place.use, said) }
          // Each place is told on a way of its own, and one may come later than another: the time is the latest of them, so that it goes back
          // only where the session did, which tells every place.
          if (answer.time !== undefined) place.time = answer.time
          const times = all.flatMap(({ is, time }) => (is === 'open' && time !== undefined ? [time] : []))
          if (times.length > 0) held.time = Math.max(...times)
          held.n = begins ? answer.n ?? held.n : Math.max(held.n, answer.n ?? 0), place.faults = answer.faults ?? place.faults
          begins = false, tries = 0, delete place.why
          came = [...came, ...answer.written ?? []]
          // An answer too long for one comes in several, each but the last with `cut`: the view is told when all of it is here (forms 11).
          if (answer.cut !== undefined) return
          // Where the line held first is another now, or is not there, more before it may be too: all of it is looked at anew.
          if (first && anchor !== undefined && since !== undefined && !(came[0] !== undefined && isLine(came[0], anchor))) {
            place.close()
            return open(place, tries, opened, true)
          }
          came = writes(place, came, first ? since : undefined), first = false
          tell(came)
          came = []
          opened()
        }, broken)
        place.close = close
        if (held.closed || place.is !== 'open') place.close()
      }
      await Promise.all(all.map(place => new Promise<void>(opened => open(place, 0, opened))))

      const rests: Rests = {
        // One that breaks just now is not opened again before somebody looks.
        closes: () => { for (const place of all) if (place.is === 'open') place.rests = true, place.close() },
        wakes: () => {
          tell([])
          for (const place of all) if (place.rests) { delete place.rests; open(place, 0, () => undefined) }
        },
      }
      watching.add(rests)
      if (resting === 'closed') rests.closes()

      const oneIs = (is: Watch['is']): Place | undefined => all.find(place => place.is === is)
      // With several places the watch is over when each of them is: a role whose list lost one place still sees the others.
      const now = (): Watch['is'] => (all.every(place => place.is === 'over') ? 'over' : oneIs('broken') ? 'broken' : 'open')
      return {
        from, places,
        get is() { return now() },
        get why() { return now() === 'open' ? undefined : oneIs(now())?.why },
        get time() { return held.time }, get n() { return held.n }, get components() { return held.components }, get lines() { return held.lines },
        get faults() { return all.flatMap(place => place.faults) },
        close: () => { held.closed = true, watching.delete(rests); for (const place of all) place.close() },
      } as Watch
    }

    const hold: InSession['hold'] = (from, component, action, sent, told) => {
      const message = (data: Named<Data>): RequestMessage => ({ do: 'request', session: name, from, component, action, with: data, once, open: true }), once = newName()
      let last = sent, isOver = false, again = 0, sentAt = clock(), before: Answer | undefined
      const says = (): void => { sentAt = clock(); one.send(message(last)) }, whenDue = (): void => { if (again > 0 && clock() - sentAt >= again) says() }
      const isDone = (): void => { isOver = true; holding.delete(whenDue); closes() }
      // The server lets go when it hears no more of a hand: what is held is sent again in time, also where it is as it was.
      const holdsOn = async (): Promise<void> => { for (;;) { await wait(again); if (isOver) return; says() } }
      const answered = (answer: Answer): void => {
        // It has ended there: whoever still holds it is told so, and nothing is sent any more.
        if (!answer.done && answer.because === 'message') isDone()
        const holds = answer.done ? answer['held for'] : undefined, isFirst = again === 0
        if (holds !== undefined) { again = holds / SENT_WITHIN; if (isFirst && !isOver) { holding.add(whenDue); void holdsOn() } }
        const isNew = before === undefined || !same({ ...before, n: 0, time: 0 }, { ...answer, n: 0, time: 0 })
        before = answer
        if (isNew) told(answer)
      }
      // It is not opened again by itself: what was held would come back when nobody holds it any more.
      const one = transport.open(message(sent), answered, why => { isDone(); told({ done: false, because: 'server', why: `It is not held any more: ${why}`, instead: 'Look at what is so now, and request it again.' }) })
      return { change: data => { last = data; says() }, close: () => { isDone(); one.close() } }
    }

    return {
      name, watch, hold,
      roles: () => whole({ do: 'look', session: name }),
      look: (from, more = {}) => {
        const message: LookMessage = { do: 'look', session: name, from, ...more }
        return more.component === undefined ? whole(message) : send(message)
      },
      request: (from, component, action, sent, more = {}) => {
        const next = last.then(() => send({
          do: 'request', session: name, component, action, once: newName(),
          ...(from === undefined ? {} : { from }), ...(sent === undefined ? {} : { with: sent }), ...more,
        }))
        last = next
        return next
      },
    }
  }

  return { definition, session, rest, wake, start: scenario => send({ do: 'start', scenario }, 1), mine: () => whole({ do: 'look' }), definitions: (look = {}) => whole({ do: 'look at definitions', ...look }) }
}

/** The answer to `mine`, taken apart: the sessions with the roles the agent has in each, what it kept, and the name it keeps under. */
export type Mine = { readonly sessions: readonly Listed[]; readonly kept: readonly { readonly name: string; readonly means: string }[]; readonly under?: string }
export const mineIn = (answer: Answer): Mine => {
  const all = answer.done && Array.isArray(answer.seen) ? answer.seen as readonly (Listed | { readonly name: string; readonly means: string })[] : []
  return {
    sessions: all.filter(each => 'is' in each), kept: all.filter(each => 'means' in each),
    ...(answer.done && answer['keeps under'] !== undefined ? { under: answer['keeps under'] } : {}),
  }
}

/** What an answer says to whoever reads. */
export const saidBy = (answer: Answer): string => (answer.done ? ((answer as Done).told ?? 'Done.') : `${asSentence(answer.why)} ${answer.instead}`)
