// The conversations of persons with the assistant: begun, gone on with, read and ended. A conversation takes one turn at a time; the
// person's words are kept before the model is asked, and what the assistant says once it is there.

import { type Refused, no } from '@leitbild/scenario'
import type { ChatRequest } from '../core/types/llm.ts'
import type { Tool } from '../core/types/tool.ts'
import type { LettingIn } from '../in-a-role/asking.ts'
import type { Way } from '../in-a-role/way.ts'
import { type TellsCost, countsUse } from '../what-turns-cost.ts'
import type { Conversation, Is, Listed, Requested, Said, Told } from './form.ts'
import { type Kept, newName } from './kept.ts'
import type { Limits } from './limits.ts'
import { INSTRUCTIONS, type Place, WITHOUT_SESSION, type Within, enters, isIn, leavesWhatIsLeft, placeIn, toldWhatIsRead, withoutWhatComes } from './tools.ts'
import { type Asked, takeTurn } from './turn.ts'
import { inFull, inWords } from './why-not.ts'

/** A person who says something. Their proof is used within this one call: to look whether they are in the session and whether it has a
 *  place for the assistant, and to let the assistant in for them. It is not kept. */
export type Person = { readonly name: string; readonly proof: string }
export type Conversations = {
  all(person: string): Promise<readonly Listed[]>
  one(person: string, name: string, since?: number): Promise<Told | Refused>
  say(person: Person, words: string, name?: string, session?: string): Promise<Told | Refused>
  end(person: Person, name: string): Promise<Refused | undefined>
  /** Every turn stops, and what stopped it is kept with it. */
  stop(): Promise<void>
}
export type Given = {
  readonly kept: Kept
  readonly asked: Asked
  readonly limits: Limits
  readonly tools: readonly Tool[]
  readonly letIn: LettingIn
  readonly wayOf: (proof: string) => Way
  /** The time, in milliseconds since 1970. */
  readonly now: () => number
  /** Told what each turn cost, once it is over and its answer is kept, also where it came to nothing. */
  readonly cost: TellsCost
  readonly tell: (words: string) => void
}
const HOUR = 3_600_000, ENDED = 'the conversation has ended'
const failure = (x: unknown): string => (x instanceof Error ? x.message : String(x))
/** The first words of it, whole words and at most 80 signs. */
export const titleOf = (words: string): string => {
  const line = words.trim().replace(/\s+/g, ' ')
  return line.length <= 80 ? line : `${line.slice(0, 79).replace(/\s+\S*$/, '')}…`
}
/** The name under which the assistant comes into a session: one for each conversation, so that no two turns are one agent. */
const nameIn = (conversation: string): string => `assistant ${conversation}`
/** The session a turn is beside: the assistant's own way into it, its name there, and the place it takes. */
type Beside = { readonly name: string; readonly way: Way; readonly agent: string; readonly place: Place }
const NONE = no('name', 'You have no conversation of this name.', 'Look which you have, or begin one with "words" alone.')

export const createConversations = ({ kept, asked, limits, tools, letIn, wayOf, now, cost, tell }: Given): Conversations => {
  /** The turns under way, by the name of the conversation, and when those of the last hour began. */
  const turns = new Map<string, { readonly stops: AbortController; readonly done: Promise<void> }>(), ending = new Set<string>()
  let began: number[] = [], stopping = false

  const isNow = ({ name, said }: Conversation): Is => (turns.has(name) ? 'answering' : said.at(-1)?.by === 'person' ? 'unanswered' : 'waiting')
  const listed = (it: Conversation): Listed => ({ name: it.name, title: it.title, is: isNow(it), at: it.said.at(-1)!.at, n: it.said.length, ...(it.session === undefined ? {} : { session: it.session }) })
  const told = (it: Conversation, since = 0): Told => ({ ...listed(it), said: it.said.filter(({ n }) => n > since) })
  const add = (it: Conversation, said: Omit<Said, 'n' | 'at'>): Conversation => ({ ...it, said: [...it.said, { n: it.said.length + 1, at: new Date(now()).toISOString(), ...said }] })

  /** What was said, as the model is given it: the newest, and the person's last words always whole. */
  const saidBefore = ({ said, session: its }: Conversation): ChatRequest['messages'] => {
    let signs = 0
    const newest = said.toReversed().filter((one, i) => { signs += one.words.length; return i === 0 || signs <= limits.before }).toReversed()
    return newest.map(({ by, words, failed, session }) => (by === 'assistant'
      ? { role: 'assistant' as const, content: failed === undefined ? words : `(No answer came: ${failed}.)` }
      : { role: 'user' as const, content: session === undefined || its !== undefined ? words : `${words}\n\n(With these words I asked you from the session ${session}.)` }))
  }
  const answers = async (it: Conversation, session: Beside | undefined, stops: AbortController): Promise<void> => {
    const read = new Set<string>(), requested: Requested[] = [], late = AbortSignal.timeout(limits.takes * 1000), until = AbortSignal.any([stops.signal, late])
    const counts = countsUse(asked.llm, asked.model), began = now()
    let words = '', failed: string | undefined, within: Within | undefined
    try {
      if (session !== undefined) within = await enters({ way: session.way, session: session.name, agent: `ai ${session.agent}`, place: session.place, requested: one => void requested.push(one), until })
      words = await takeTurn({
        ...asked, llm: counts.llm, name: nameIn(it.name), most: limits.asks, until, said: saidBefore(it), tools: [...toldWhatIsRead(session === undefined ? tools : withoutWhatComes(tools), path => void read.add(path)), ...within?.tools ?? []],
        instructions: `${INSTRUCTIONS}\n\n${within?.told ?? WITHOUT_SESSION}`,
      })
    } catch (x) {
      failed = stops.signal.aborted ? String(stops.signal.reason) : late.aborted ? `it took longer than ${limits.takes} seconds` : inWords(x)
      if (!until.aborted) tell(`no answer in ${it.name}: ${inFull(x)}`)
    }
    try {
      await within?.leaves()
      if (stops.signal.reason !== ENDED) await kept.put(add(it, { by: 'assistant', words, ...(read.size === 0 ? {} : { read: [...read] }), ...(requested.length === 0 ? {} : { requested }), ...(failed === undefined ? {} : { failed }) }))
    } catch (x) { tell(`an answer in ${it.name} was not kept: ${failure(x)}`) }
    await cost({ by: 'conversation', name: it.name, ...(session === undefined ? {} : { session: session.name }), ...counts.taken(), seconds: Math.round((now() - began) / 100) / 10, ...(failed === undefined ? {} : { failed }) })
  }
  /** Whether a turn may begin now: a total of the program, and never a person's. */
  const tooMany = (): Refused | undefined => {
    if (stopping) return no('server', 'This program is stopping.', 'Say it again when it is there again.')
    if (turns.size >= limits.atOnce) return no('limit', `${limits.atOnce} conversations are being answered now, which is the most this server answers at once.`, 'Say it again in a minute.')
    began = began.filter(at => at > now() - HOUR)
    if (began.length < limits.turns) return undefined
    return no('limit', `The assistant answers ${limits.turns} times in an hour, for everybody together, and has done so.`, `Say it again in ${Math.ceil((began[0]! + HOUR - now()) / 60_000)} minutes.`)
  }

  const say: Conversations['say'] = async (person, words, name, session) => {
    const isNew = name === undefined, itself = name ?? newName()
    if (turns.has(itself) || ending.has(itself)) return await kept.one(person.name, itself) === undefined ? NONE : no('limit', 'The assistant is still answering in this conversation.', 'Read its answer first.')
    const over = tooMany()
    if (over !== undefined) return over
    // From here the turn has its place among those under way: what is asked next finds it taken.
    const stops = new AbortController(), { promise: done, resolve } = Promise.withResolvers<void>(), at = now(), isOver = (): void => { turns.delete(itself); resolve() }
    turns.set(itself, { stops, done }), began.push(at)
    let isBegun = false
    try {
      const before: Conversation | undefined = isNew ? { name: itself, person: person.name, title: titleOf(words), ...(session === undefined ? {} : { session }), said: [] } : await kept.one(person.name, itself)
      if (before === undefined) return NONE
      if (before.session !== undefined && before.session !== session) return no('name', `This conversation belongs to the session ${before.session}.`, `Go on with it there, with "session": "${before.session}", or begin another.`)
      let come: Beside | undefined
      if (session !== undefined) {
        const own = wayOf(person.proof)
        if (!await isIn(own, session)) return no('role', `You did not start ${session} and have no role in it.`, 'Take a role in it first, then name it here.')
        const place = await placeIn(own, session)
        if ('done' in place) return place
        const ai = await letIn(nameIn(itself), person.proof)
        if ('done' in ai) return ai
        come = { name: session, way: ai.way, agent: ai.who.name, place }
      }
      const it = add(before, { by: 'person', words, ...(session === undefined ? {} : { session }) })
      await kept.put(it)
      isBegun = true
      void answers(it, come, stops).finally(isOver)
      return told(it, it.said.length - 1)
    } finally { if (!isBegun) began = began.filter((one, i) => one !== at || began.indexOf(at) !== i), isOver() }
  }

  return {
    say,
    all: async person => (await kept.all(person)).filter(({ name }) => !ending.has(name)).map(listed).sort((a, b) => (a.at < b.at ? 1 : -1)),
    one: async (person, name, since) => { const it = ending.has(name) ? undefined : await kept.one(person, name); return it === undefined ? NONE : told(it, since) },
    end: async (person, name) => {
      const it = await kept.one(person.name, name)
      if (it === undefined || ending.has(name)) return NONE
      ending.add(name)
      try {
        const turn = turns.get(name)
        turn?.stops.abort(ENDED)
        await turn?.done
        // Cut off with the program while it was in a session: it may still have a role there, and nobody would say another word here.
        if (turn === undefined && it.said.at(-1)!.session !== undefined) {
          const ai = await letIn(nameIn(name), person.proof)
          if (!('done' in ai)) await leavesWhatIsLeft(ai.way)
        }
        await kept.away(person.name, name)
        return undefined
      } finally { ending.delete(name) }
    },
    stop: async () => {
      stopping = true
      for (const { stops } of turns.values()) stops.abort('the program was stopped')
      await Promise.all([...turns.values()].map(({ done }) => done))
    },
  }
}
