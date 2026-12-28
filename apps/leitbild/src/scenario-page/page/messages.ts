// The messages of this page, each answered once. What a view does in a session it does by itself: this page starts, takes a role and ends.

import { type Answer, type Definition, type Listed, type Message, type RequestMessage, checkAnswer, definitionOver, no } from '@leitbild/scenario'
import { type Again, untilAnswered } from '@leitbild/view'

export type Messages = {
  send(message: Message): Promise<Answer>
  /** A look that gives a list, sent on until nothing is cut. */
  list(message: Message & { readonly after?: string }): Promise<Answer>
  /** A definition with everything of the definitions it is of (7). Undefined: not there, not for this agent, or not reached. */
  definition(name: string): Promise<Definition | undefined>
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
  const read = async (name: string): Promise<Definition | undefined> => {
    const answer = await look({ do: 'look at definitions', name })
    // Not reached now is not the same as not there: it is asked for again.
    if (!answer.done && answer.because !== 'name') known.delete(name)
    if (!answer.done || typeof answer.seen !== 'object' || !('form' in answer.seen)) return undefined
    const said = answer.seen as Definition, below = said.of === undefined ? undefined : await definition(said.of)
    return below === undefined ? said : definitionOver(below, said)
  }
  const definition: Messages['definition'] = name => {
    const has = known.get(name) ?? read(name)
    known.set(name, has)
    return has
  }
  return { send, list, definition }
}

/** A name for a request, so that it is carried out once (104). Not `randomUUID`: a browser has that on a safe address only. */
export const newName = (): string => Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join('')

export const take = (messages: Messages, session: string, role: string): Promise<Answer> =>
  messages.send({ do: 'request', session, component: role, action: 'take', once: newName() })

/** Ends a session, or says what would be lost: with no role, as whoever started it, else from a role the agent has in it (81). */
export const end = async (messages: Messages, { name, roles }: Listed, tried?: true): Promise<Answer> => {
  let answer: Answer | undefined
  for (const from of [undefined, ...roles]) {
    const message: RequestMessage = { do: 'request', session: name, component: '/', action: 'end', once: newName(), ...(from === undefined ? {} : { from }), ...(tried === undefined ? {} : { tried }) }
    answer = await messages.send(message)
    if (answer.done || answer.because !== 'role') return answer
  }
  return answer!
}

/** Takes away a definition this agent kept (88). It is sent with no `once`: a second time it is not there, and nothing more is lost. */
export const takeAway = (messages: Messages, name: string): Promise<Answer> => messages.send({ do: 'request', name, action: 'take out' })

export type Kept = { readonly name: string; readonly means: string }
/** The answer to a look with no session, taken apart: the sessions, and what the agent kept (87). */
export const mineIn = (answer: Answer): { readonly sessions: readonly Listed[]; readonly kept: readonly Kept[] } => {
  const all = answer.done && Array.isArray(answer.seen) ? answer.seen as readonly (Listed | Kept)[] : []
  return { sessions: all.filter(each => 'is' in each), kept: all.filter(each => 'means' in each) }
}
/** What was refused and what to do instead: with a full stop between them, where the reason has none. */
export const refusedBy = ({ why = '', instead = '' }: { readonly why?: string; readonly instead?: string }): string => `${why}${/[.!?…][”"')]?$/.test(why) ? '' : '.'} ${instead}`
/** What an answer says to whoever reads. */
export const saidBy = (answer: Answer): string => (answer.done ? answer.told ?? 'Done.' : refusedBy(answer))
