// How an AI looks and requests: the four messages of the scenario model, each as one tool.
//
// The tools themselves are one form for every AI (packages/scenario, tools.ts): what each is called, says and takes. Here they get their
// way to the session. What comes back is the answer as it was given, so what an agent wrote stays data in it, apart from the session's
// own `told`, `why` and `instead` (93).

import { type Answer, MESSAGE_TOOLS } from '@leitbild/scenario'
import { guide } from '@leitbild/scenario/guide'
import type { Tool, ToolContext } from '../../core/types/tool.ts'

/** The AI that uses a tool, as this program knows it. It is never read from what the model wrote. */
export type Caller = Pick<ToolContext, 'callerId' | 'callerName' | 'roomId'>
/** Sends one message to whoever holds the sessions and gives its answer; it fails when no answer came. */
export type Send = (message: unknown, signal?: AbortSignal) => Promise<Answer>
/** Lets an AI in under its name, for the person it comes for, and gives it a way to send. It fails when the AI is not let in. */
export type LetIn = (caller: Caller) => Send | Promise<Send>

export const SESSION_TOOL_NAMES = MESSAGE_TOOLS.map(({ name }) => name)

export const createSessionTools = (letIn: LetIn): ReadonlyArray<Tool> => MESSAGE_TOOLS.map(({ name, does, reads, description, input, unanswered }): Tool => ({
  name, contextEffect: reads ? 'read' : 'change', description, parameters: { ...input },
  execute: async (sent, { callerId, callerName, roomId, signal }) => {
    const send = await letIn({ callerId, callerName, ...(roomId === undefined ? {} : { roomId }) })
    try {
      // `do` stands last: the tool says which message it is, whatever the model sent beside it.
      return { success: true, data: await send({ ...sent, do: does }, signal) }
    } catch (failure) {
      return { success: false, error: `No answer came: ${failure instanceof Error ? failure.message : String(failure)}. ${unanswered}` }
    }
  },
}))

/** What an AI is given about the system, as one text: the guide as it is, and how its messages are sent from here.
 *  With `session`, also which session the conversation is beside. */
export const guideForAI = (session?: string): string =>
  [
    guide.trimEnd(),
    '## How you send a message from here',
    'Each of the four messages is a tool: `look_at_definitions`, `start`, `look`, `request`. Give it what the message says beside `do`. The answer comes back as it is written above.',
    ...(session === undefined ? [] : [`This conversation is beside the session \`${session}\`. Unless you are asked for another, that one is meant.`]),
  ].join('\n\n') + '\n'
