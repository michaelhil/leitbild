// How an AI looks and requests: the four messages of the scenario model, each as one tool.
//
// One tool for each message, because the name of a tool then says what `do` says: no input names a second choice, the form
// of each input says what that message needs, and only `look` and `look_at_definitions` are marked as reading.
// What is sent is the message as the model wrote it, and what comes back is the answer as it was given: nothing is checked,
// mended or put into other words here. The session does that, in one place, for persons and AIs alike (106, 108). So what an
// agent wrote stays data in the answer, apart from the session's own `told`, `why` and `instead` (93).
// Who the AI is and for whom it comes is settled by whoever lets it in. No input says it (83, 84).

import { ALL, type Answer } from '@leitbild/scenario'
import { guide } from '@leitbild/scenario/guide'
import type { Tool, ToolContext } from '../../core/types/tool.ts'

/** The AI that uses a tool, as this program knows it. It is never read from what the model wrote. */
export type Caller = Pick<ToolContext, 'callerId' | 'callerName' | 'roomId'>
/** Sends one message to whoever holds the sessions and gives its answer; it fails when no answer came. */
export type Send = (message: unknown, signal?: AbortSignal) => Promise<Answer>
/** Lets an AI in under its name, for the person it comes for, and gives it a way to send. It fails when the AI is not let in. */
export type LetIn = (caller: Caller) => Send | Promise<Send>

export const SESSION_TOOL_NAMES = ['look_at_definitions', 'start', 'look', 'request'] as const

const text = (description: string, more: object = {}) => ({ type: 'string', description, ...more })
const input = (properties: Record<string, unknown>, required: readonly string[] = []) =>
  ({ type: 'object', properties, required, additionalProperties: false })

const SESSION = text('The name of the session.')
const FROM = text('The role you have taken, as a look told its name: /instructor.')

export const createSessionTools = (letIn: LetIn): ReadonlyArray<Tool> => {
  const execute = (does: string, unanswered: string): Tool['execute'] => async (sent, { callerId, callerName, roomId, signal }) => {
    const send = await letIn({ callerId, callerName, ...(roomId === undefined ? {} : { roomId }) })
    try {
      // `do` stands last: the tool says which message it is, whatever the model sent beside it.
      return { success: true, data: await send({ ...sent, do: does }, signal) }
    } catch (failure) {
      return { success: false, error: `No answer came: ${failure instanceof Error ? failure.message : String(failure)}. ${unanswered}` }
    }
  }
  const lookAgain = 'Nothing was changed. Look again, or tell whoever gave you the task.'
  return [
    {
      name: 'look_at_definitions', contextEffect: 'read',
      description: 'Sends the message "look at definitions": what a scenario can be made of. With nothing, the first parts of the names; with name, what is filed under it, or one definition whole.',
      parameters: input({
        name: text('pwr, or pwr/pump, or pwr/pump#2.'), word: text('Tells the definitions that have this word.'),
        after: text('What "cut" of the answer before said: tells what was cut.'),
        session: text('With name: the session through which you look. What it is made of is told to whoever may come into it, also what somebody kept for fewer.'),
      }),
      execute: execute('look at definitions', lookAgain),
    },
    {
      name: 'start', contextEffect: 'change',
      description: 'Sends the message "start": starts a new session of a scenario. The answer says the name of the session.',
      parameters: input({ scenario: text('The name of a definition: site/region.') }, ['scenario']),
      execute: execute('start', 'Whether a session was started is not known: send look with nothing before you start another.'),
    },
    {
      name: 'look', contextEffect: 'read',
      description: 'Sends the message "look". With nothing, your sessions and what you kept; with session, its roles; with from, what that role sees; with component or word as well, one component or those that have the word.',
      parameters: input({
        session: SESSION, from: FROM, component: text('Its full name, as a look told it: /plant/unit.'), word: text('Not together with component.'),
        since: { type: 'integer', minimum: 0, description: 'The n of an answer: tells the lines written after it.' },
        as: text('Leave out for data.', { enum: ['text'] }), after: text('What "cut" of the answer before said: tells what was cut.'),
        all: text('Alone, or with after: mine, all you have with its size and when it was last used; bin, what you took away and can bring back; limits, those that hold for you.', { enum: [...ALL] }),
      }),
      execute: execute('look', lookAgain),
    },
    {
      name: 'request', contextEffect: 'change',
      description: 'Sends the message "request": an action of a component, from a role you have taken. A look at the component says what may be requested. Done only if the answer says "done": true.',
      parameters: input({
        session: SESSION, from: text(`${FROM.description} Leave out for take.`),
        component: text('Its full name, as a look told it: /plant/unit/rcp-a.'), action: text('stop, set, take, …'),
        with: { type: 'object', description: 'What is sent with the action, by name: {"parameters": {"capacity": 60}}.' },
        once: text('A name of your own for this request: sent again with it, it is carried out once.'),
        tried: { type: 'boolean', description: 'true: you are told what would happen, and nothing is changed. Else leave it out.' },
        reverses: { type: 'integer', minimum: 1, description: 'Only to take a change back: the n of the answer to it. Refused where the same was set since.' },
        name: text('Only for take out and bring back of a session you started or of what you kept, in place of session, from and component: session/7kq2-m4x9, agent/one/monday.'),
      }, ['action']),
      execute: execute('request', 'Whether the request was carried out is not known: look at the component, or, if you sent "once", send the very same request again.'),
    },
  ]
}

/** What an AI is given about the system, as one text: the guide as it is, and how its messages are sent from here.
 *  With `session`, also which session the conversation is beside. */
export const guideForAI = (session?: string): string =>
  [
    guide.trimEnd(),
    '## How you send a message from here',
    'Each of the four messages is a tool: `look_at_definitions`, `start`, `look`, `request`. Give it what the message says beside `do`. The answer comes back as it is written above.',
    ...(session === undefined ? [] : [`This conversation is beside the session \`${session}\`. Unless you are asked for another, that one is meant.`]),
  ].join('\n\n') + '\n'
