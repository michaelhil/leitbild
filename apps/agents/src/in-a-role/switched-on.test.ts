// Whether this program runs AIs in roles is its environment's to say: with the keys alone there is nothing at /ais.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeProof } from '@leitbild/scenario'
import type { DeploymentRuntime } from '../core/deployment-runtime.ts'
import type { ChatRequest, LLMProvider } from '../core/types/llm.ts'
import type { Turn } from '../what-turns-cost.ts'
import { assistantMind } from './mind.ts'
import { aisBy } from './switched-on.ts'

const home = await mkdtemp(join(tmpdir(), 'ais-'))
afterAll(() => rm(home, { recursive: true, force: true }))
/** No AI thinks here, so nothing asks for a model. */
const deployment = { providerSetup: { router: {} }, providerPolicy: { getModelFallback: () => [] } } as unknown as DeploymentRuntime
const given = { host: 'http://127.0.0.1:1', home, cost: async () => undefined, deployment }, SESSION_SERVER = 'http://127.0.0.1:1', ASK_AIS_IN = 'yes'

test('without the word that they may be asked in, the key or the server of the sessions there are no AIs in roles; with all three, a person with a proof is answered', async () => {
  const { publicKey, privateKey } = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair
  const LETTING_IN_CHECKING_KEY = (await crypto.subtle.exportKey('jwk', publicKey)).x!
  for (const env of [{}, { SESSION_SERVER, ASK_AIS_IN }, { LETTING_IN_CHECKING_KEY, ASK_AIS_IN }, { SESSION_SERVER, LETTING_IN_CHECKING_KEY }, { SESSION_SERVER, LETTING_IN_CHECKING_KEY, ASK_AIS_IN: 'no' }]) expect(await aisBy(env, given)).toBeUndefined()

  const ais = (await aisBy({ SESSION_SERVER, LETTING_IN_CHECKING_KEY, ASK_AIS_IN }, given))!, proof = await makeProof({ name: 'one', sort: 'person' }, Date.now() + 60_000, privateKey)
  expect(ais.at).toBe('/ais')
  expect(await ais.answers(new Request('http://127.0.0.1/api/system/info'))).toBeUndefined()
  expect((await ais.answers(new Request('http://127.0.0.1/ais')))!.status).toBe(401)
  expect(await (await ais.answers(new Request('http://127.0.0.1/ais', { headers: { authorization: `Bearer ${proof}` } })))!.json()).toEqual({ done: true, ais: [] })
  await ais.stop()
})

/** A mind in a session where every message is answered with "done", and what each of its turns cost. */
const minds = (chat: LLMProvider['chat']) => {
  const asked: ChatRequest[] = [], turns: Turn[] = [], llm: LLMProvider = { models: async () => ['scripted'], chat: request => { asked.push(request); return chat(request) } }
  const mind = assistantMind(llm, 'scripted', { cost: async turn => void turns.push(turn) })({ name: 'ada for one', for: 'one', session: 'hall-1', persona: 'You are in a hall.', send: async () => ({ done: true, n: 1, time: 0 }) })
  return { mind, asked, turns }
}
const used = { generationMs: 1, tokensUsed: { prompt: 100, completion: 10 }, billing: { costUsd: 0.01 } }

test('an AI in a role thinks shortly, and each time it is woken is one turn with its cost, with no person named', async () => {
  const { mind, asked, turns } = minds(async ({ messages }) => (messages.at(-1)!.role === 'tool' ? { content: 'I looked.', ...used } : { content: '', ...used, toolCalls: [{ id: 'c1', function: { name: 'look', arguments: { session: 'hall-1' } } }] }))
  expect(await mind.wake('person one', 'Look around.', new AbortController().signal)).toEqual({ said: 'I looked.' })
  expect(asked.map(({ reasoningEffort }) => reasoningEffort)).toEqual(['low', 'low'])
  expect(turns).toEqual([{ by: 'in a role', name: 'ada', session: 'hall-1', model: 'scripted', calls: 2, in: 200, out: 20, cached: 0, written: 0, dollars: 0.02, reported: 2, seconds: expect.any(Number) }])
  // Woken for nothing, as after it was sent out, it asks no model, and nothing is written.
  expect(await mind.wake('person one', 'And now?', AbortSignal.abort('person one sent it out'))).toEqual({ failed: 'person one sent it out' })
  expect(turns).toHaveLength(1)
  mind.close()
})

test('a turn of an AI that is stopped or fails is written down too, and says why without a name', async () => {
  const stops = new AbortController(), { mind, turns } = minds(async () => { stops.abort('person one sent it out'); throw new Error('the way was lost') })
  await mind.wake('person one', 'Look around.', stops.signal)
  expect(turns).toMatchObject([{ calls: 1, reported: 0, dollars: 0, failed: 'it was stopped before it was done' }])
  expect(JSON.stringify(turns)).not.toContain('person one')
  mind.close()
})
