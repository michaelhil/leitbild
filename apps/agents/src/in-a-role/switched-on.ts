// Whether this program runs AIs in roles, as its environment says: beside the Rooms and their tools, which know nothing of it.
//
//   LETTING_IN_CHECKING_KEY   the key that proofs are checked with, as the server of the sessions has it; it signs none
//   SESSION_SERVER            that server is there. The AIs reach it through the Host, as whoever comes from outside does: the Host alone knows whether
//                             the person they come for has signed out
//   ASK_AIS_IN                yes: a person may ask an AI in, which costs the use of a model
//
// One of them left out, or the last anything but yes: there are none, and /ais is not found.

import { join } from 'node:path'
import type { DeploymentRuntime } from '../core/deployment-runtime.ts'
import { createLLMService } from '../llm/llm-service.ts'
import { DEFAULT_MODEL_ID } from '../llm/models/catalog.ts'
import type { TellsCost } from '../what-turns-cost.ts'
import { AIS } from './asking.ts'
import { runAIs } from './here.ts'
import { assistantMind } from './mind.ts'

/** `host`: where the Host answers; `home`: the folder in which this program keeps what it writes; `cost`: told what each turn cost. */
type Given = { readonly host: string; readonly home: string; readonly cost: TellsCost; readonly deployment: Pick<DeploymentRuntime, 'providerSetup' | 'providerPolicy'> }

export const aisBy = async (env: Readonly<Record<string, string | undefined>>, { host, home, cost, deployment }: Given): Promise<(Awaited<ReturnType<typeof runAIs>> & { readonly at: string }) | undefined> => {
  const { LETTING_IN_CHECKING_KEY: checking, SESSION_SERVER: sessions, ASK_AIS_IN: asks } = env
  if (checking === undefined || sessions === undefined || asks !== 'yes') return undefined
  // The model that a Room falls back to, and where it is not to be had, the same row of others.
  const llm = createLLMService({ router: deployment.providerSetup.router, getSystemChain: () => deployment.providerPolicy.getModelFallback() }).bound({ source: 'agent' })
  const tell = (words: string): void => console.log(`[ais] ${words}`)
  const ais = await runAIs({
    host: new URL('/letting-in/ai', host).href, messages: new URL('/messages', host).href, checking, file: join(home, 'ais-in-roles.json'),
    makeMind: assistantMind(llm, DEFAULT_MODEL_ID, { cost, tell }), tell,
  })
  return { at: AIS, ...ais }
}
