// The messages of this page, each answered once. What a view does in a session it does by itself: this page starts, takes a role, and lays in the bin what is
// needed no more.

import { type Answer, type BinAction, type Definition, type Listed, type Message, checkAnswer, definitionOver, no } from '@leitbild/scenario'
import { type Again, untilAnswered } from '@leitbild/view'

export type Messages = {
  send(message: Message): Promise<Answer>
  /** A look that gives a list, sent on until nothing is cut. */
  list(message: Message & { readonly after?: string }): Promise<Answer>
  /** A definition with everything of the definitions it is of (7). Undefined: not there, not for this agent, or not reached. */
  /** `session`: the one through which it is looked for. What somebody kept for fewer is seen by all who may come into a session made of it. */
  definition(name: string, session?: string): Promise<Definition | undefined>
}

/** `post`: the text of a message goes out, and the text of its answer comes back. `again`: a look is sent again while the server is away, so
 *  that a page opened just then goes on by itself; a request never is. Left out: each is sent once. */
export const createMessages = (post: (text: string) => Promise<string>, again?: Again): Messages => {
  const send: Messages['send'] = async message => {
    try {
      const { data, faults } = checkAnswer(JSON.parse(await post(JSON.stringify(message))))
      if (faults === undefined) return data
    } catch { /* No answer came, or none that can be read: both are said in one way. */ }
    return no('server', 'The server did not answer.', 'Look at what is so now, then try again.')
  }
  const look: Messages['send'] = message => (again === undefined ? send(message) : untilAnswered(() => send(message), again))
  const list: Messages['list'] = async message => {
    const answer = await look(message)
    if (!answer.done || answer.cut === undefined || !Array.isArray(answer.seen)) return answer
    const { cut, ...first } = answer, rest = await list({ ...message, after: cut.after })
    return rest.done && Array.isArray(rest.seen) ? { ...first, seen: [...answer.seen, ...rest.seen] } : rest
  }
  // Each is asked for once while the page is open.
  const known = new Map<string, Promise<Definition | undefined>>()
  const read = async (name: string, session: string | undefined): Promise<Definition | undefined> => {
    const answer = await look({ do: 'look at definitions', name, ...(session === undefined ? {} : { session }) })
    // Not reached now is not the same as not there: it is asked for again. Neither is a session that rests just then: it says nothing of what it is made of.
    if (!answer.done && (answer.because !== 'name' || session !== undefined)) known.delete(nameThrough(name, session))
    if (!answer.done || typeof answer.seen !== 'object' || !('form' in answer.seen)) return undefined
    const said = answer.seen as Definition, below = said.of === undefined ? undefined : await definition(said.of, session)
    return below === undefined ? said : definitionOver(below, said)
  }
  const nameThrough = (name: string, session: string | undefined): string => (session === undefined ? name : `${name} ${session}`)
  const definition: Messages['definition'] = (name, session) => {
    // Only what was kept is seen by some and not by others: all else is asked for once, whatever the session.
    const through = name.startsWith('agent/') ? session : undefined, key = nameThrough(name, through), has = known.get(key) ?? read(name, through)
    known.set(key, has)
    return has
  }
  return { send, list, definition }
}

/** A name for a request, so that it is carried out once (104). Not `randomUUID`: a browser has that on a safe address only. */
export const newName = (): string => Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join('')

export const take = (messages: Messages, session: string, role: string): Promise<Answer> =>
  messages.send({ do: 'request', session, component: role, action: 'take', once: newName() })

/** Lays in the bin what lies on the server under a name, brings it back from there, or, of a session, ends it for good (88). It is sent with no `once`: a second time
 *  it is refused, and nothing more is lost. */
export const asksBin = (messages: Messages, name: string, action: BinAction): Promise<Answer> => messages.send({ do: 'request', name, action })

/** The entries of an answer that gives a list; of any other answer none. */
export const listIn = <Entry>(answer: Answer): readonly Entry[] => (answer.done && Array.isArray(answer.seen) ? answer.seen as readonly unknown[] as readonly Entry[] : [])
export type Kept = { readonly name: string; readonly means: string }
/** The answer to a look with no session, taken apart: the sessions, and what the agent kept (87). */
export const mineIn = (answer: Answer): { readonly sessions: readonly Listed[]; readonly kept: readonly Kept[] } => {
  const all = listIn<Listed | Kept>(answer)
  return { sessions: all.filter(each => 'is' in each), kept: all.filter(each => 'means' in each) }
}
/** What was refused and what to do instead: with a full stop between them, where the reason has none. */
export const refusedBy = ({ why = '', instead = '' }: { readonly why?: string; readonly instead?: string }): string => `${why}${/[.!?…][”"')]?$/.test(why) ? '' : '.'} ${instead}`
/** What an answer says to whoever reads. */
export const saidBy = (answer: Answer): string => inOwnTime(answer.done ? answer.told ?? 'Done.' : refusedBy(answer))
/** Every real time in what is told, in words and in the time of whoever reads. */
export const inOwnTime = (words: string): string => words.replace(new RegExp(REAL_TIME, 'g'), time => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }))
const REAL_TIME = /\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ/
/** When a session that is not open yet opens, as its refusal says it: milliseconds since 1970. Another refusal says another time, as when it was over. */
export const opensIn = (answer: Answer): number | undefined => { const time = answer.done ? undefined : OPENS_AT.exec(answer.why)?.[1]; return time === undefined ? undefined : Date.parse(time) }
const OPENS_AT = new RegExp(` opens at (${REAL_TIME.source})`)
/** How long the page waits before it comes again by itself, in milliseconds. By a clock that is fast the time is past already while the server still says that it opens
 *  then: so it does not come again at once and without end. A browser counts no longer than the last number. */
export const waitsFor = (opens: number, now: number): number => (opens > now ? Math.min(opens - now + 1_000, 2_000_000_000) : 30_000)
