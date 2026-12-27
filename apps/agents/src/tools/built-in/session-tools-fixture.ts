// For tests only: whoever holds the sessions, in memory. It answers the two messages that name no session and passes each
// other message to the session it names, with the name of the agent as it was let in. The server of the sessions does this work;
// this one lists the definitions it was given and holds nothing else.

import { type Answer, type Definition, type EngineCode, type Named, type Session, checkMessage, definitionsInMemory, startSession } from '@leitbild/scenario'
import type { LetIn } from './session-tools.ts'

export type Holder = {
  readonly send: (agent: string, message: unknown) => Promise<Answer>
  /** Lets real seconds pass in every session. */
  readonly pass: (seconds: number) => Promise<void>
}

export const holdSessions = (definitions: readonly unknown[], code: Named<EngineCode>): Holder => {
  const held = new Map<string, Session>(), port = definitionsInMemory(definitions), all = definitions as readonly Definition[]
  const refused = (why: string, instead: string): Answer => ({ done: false, why, instead, because: 'name' })
  return {
    pass: async seconds => { for (const session of held.values()) await session.pass(seconds) },
    send: async (agent, x) => {
      const { data: message, faults } = checkMessage(x)
      if (message === undefined) return { done: false, why: faults.map(fault => `${fault.in}: ${fault.why}`).join('; '), instead: 'Send one of the four messages, as the guide writes them.', because: 'message' }
      if (message.do === 'start') {
        const name = `try-${held.size + 1}`, { answer, session } = await startSession({ definitions: port, code, name, by: agent, scenario: message.scenario })
        if (session !== undefined) held.set(name, session)
        return answer
      }
      if (message.do === 'look at definitions') {
        const { name, word } = message, one = all.find(definition => definition.name === name)
        if (one !== undefined) return { done: true, seen: { ...one } as never }
        if (name === undefined && word === undefined) return { done: true, seen: [...new Set(all.map(definition => definition.name.split('/')[0]!))].map(first => ({ name: first })) }
        const found = all.filter(definition => word === undefined ? definition.name.startsWith(`${name}/`) : `${definition.name} ${definition.means}`.toLowerCase().includes(word.toLowerCase()))
        return { done: true, seen: found.map(({ name, means }) => ({ name, means })) }
      }
      if (message.session === undefined) return { done: true, seen: [...held.keys()].map(name => ({ name })) }
      return held.get(message.session)?.send(agent, message) ?? refused(`There is no session ${message.session}.`, 'Look with no "session" to find your sessions.')
    },
  }
}

/** Lets every AI in under the name this program knows it by. */
export const letInTo = (holder: Holder): LetIn => ({ callerName }) => message => holder.send(`ai ${callerName}`, message)
