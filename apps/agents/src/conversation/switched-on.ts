// Whether this program holds conversations, as its environment says: beside the Rooms, which know nothing of it.
//
//   LETTING_IN_CHECKING_KEY   the key that proofs are checked with; it signs none
//   SESSION_SERVER            the server of the sessions is there. It is reached through the Host, as AIs in roles reach it (in-a-role/switched-on.ts)
//   ASK_THE_ASSISTANT         yes: persons may ask it, which costs the use of a model
//   ASSISTANT_TURNS_AN_HOUR   left out: 120, by everybody together
//   ASSISTANT_AT_ONCE         left out: 8 conversations
//
// One of the first three left out, or the third anything but yes: there are none, and /conversations is not found.

import { join } from 'node:path'
import { checkingKey, whoIs } from '@leitbild/scenario'
import type { DeploymentRuntime } from '../core/deployment-runtime.ts'
import { lettingInAt } from '../in-a-role/asking.ts'
import { wayTo } from '../in-a-role/way.ts'
import { createLLMService } from '../llm/llm-service.ts'
import type { TellsCost } from '../what-turns-cost.ts'
import { DEFAULT_MODEL_ID, DEFAULT_REASONING_EFFORT } from '../llm/models/catalog.ts'
import { createAsking } from './asking.ts'
import { createConversations } from './conversations.ts'
import { CONVERSATIONS } from './form.ts'
import { keptIn } from './kept.ts'
import { LIMITS } from './limits.ts'
import { knowledgeTools } from './tools.ts'

const number = (name: string, said: string | undefined, otherwise: number): number => {
  if (said === undefined) return otherwise
  if (!/^[1-9]\d{0,5}$/.test(said)) throw new Error(`${name} is not a whole number above 0: ${said}`)
  return Number(said)
}
/** `host`: where the Host answers; `home`: the folder in which this program keeps what it writes; `cost`: told what each turn cost. */
type Given = { readonly host: string; readonly home: string; readonly cost: TellsCost; readonly deployment: Pick<DeploymentRuntime, 'providerSetup' | 'providerPolicy'> }

export const conversationsBy = async (env: Readonly<Record<string, string | undefined>>, { host, home, cost, deployment }: Given): Promise<{ readonly at: string; readonly answers: (request: Request) => Promise<Response | undefined>; stop(): Promise<void> } | undefined> => {
  const { LETTING_IN_CHECKING_KEY: checking, SESSION_SERVER: sessions, ASK_THE_ASSISTANT: asks } = env
  if (checking === undefined || sessions === undefined || asks !== 'yes') return undefined
  const key = await checkingKey(checking), messages = new URL('/messages', host).href, tell = (words: string): void => console.log(`[conversations] ${words}`)
  // The model a Room falls back to, and where it is not to be had, the row of others that the app's settings say.
  const llm = createLLMService({ router: deployment.providerSetup.router, getSystemChain: () => deployment.providerPolicy.getModelFallback() }).bound({ source: 'agent' })
  const conversations = createConversations({
    kept: keptIn(join(home, 'conversations'), tell), asked: { llm, model: DEFAULT_MODEL_ID, effort: DEFAULT_REASONING_EFFORT }, tools: knowledgeTools(),
    limits: { ...LIMITS, turns: number('ASSISTANT_TURNS_AN_HOUR', env.ASSISTANT_TURNS_AN_HOUR, LIMITS.turns), atOnce: number('ASSISTANT_AT_ONCE', env.ASSISTANT_AT_ONCE, LIMITS.atOnce) },
    letIn: lettingInAt(new URL('/letting-in/ai', host).href, messages, () => performance.now() / 1000), wayOf: proof => wayTo(messages, proof), now: Date.now, cost, tell,
  })
  return { at: CONVERSATIONS, answers: createAsking({ conversations, whoIs: request => whoIs(request, key, Date.now()), tell }), stop: () => conversations.stop() }
}
