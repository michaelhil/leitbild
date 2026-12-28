// Whether this program runs AIs in roles is its environment's to say: with the keys alone there is nothing at /ais.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeProof } from '@leitbild/scenario'
import type { DeploymentRuntime } from '../core/deployment-runtime.ts'
import { aisBy } from './switched-on.ts'

const home = await mkdtemp(join(tmpdir(), 'ais-'))
afterAll(() => rm(home, { recursive: true, force: true }))
/** No AI thinks here, so nothing asks for a model. */
const deployment = { providerSetup: { router: {} }, providerPolicy: { getModelFallback: () => [] } } as unknown as DeploymentRuntime
const given = { host: 'http://127.0.0.1:1', home, deployment }, SESSION_SERVER = 'http://127.0.0.1:1', ASK_AIS_IN = 'yes'

test('without the word that they may be asked in, the key or the server of the sessions there are no AIs in roles; with all three, a person with a proof is answered', async () => {
  const { publicKey, privateKey } = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair
  const LETTING_IN_CHECKING_KEY = (await crypto.subtle.exportKey('jwk', publicKey)).x!
  for (const env of [{}, { SESSION_SERVER, ASK_AIS_IN }, { LETTING_IN_CHECKING_KEY, ASK_AIS_IN }, { SESSION_SERVER, LETTING_IN_CHECKING_KEY }, { SESSION_SERVER, LETTING_IN_CHECKING_KEY, ASK_AIS_IN: 'no' }]) expect(await aisBy(env, given)).toBeUndefined()

  const ais = (await aisBy({ SESSION_SERVER, LETTING_IN_CHECKING_KEY, ASK_AIS_IN }, given))!, proof = await makeProof({ name: 'one', sort: 'person' }, Date.now() + 60_000, privateKey)
  expect(await ais.answers(new Request('http://127.0.0.1/api/system/info'))).toBeUndefined()
  expect((await ais.answers(new Request('http://127.0.0.1/ais')))!.status).toBe(401)
  expect(await (await ais.answers(new Request('http://127.0.0.1/ais', { headers: { authorization: `Bearer ${proof}` } })))!.json()).toEqual({ done: true, ais: [] })
  await ais.stop()
})
