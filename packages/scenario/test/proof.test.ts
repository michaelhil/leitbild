// The proof of who an agent is: what was made with the signing key is read with the checking key, and nothing else is believed.
import { expect, test } from 'bun:test'
import { type Proven, checkAnswer, checkMessage, checkingKey, makeProof, proofKeys, readProof, whoIs } from '../src/index.ts'

const newKeys = async (): Promise<string> => {
  const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair, { d, x } = await crypto.subtle.exportKey('jwk', pair.privateKey)
  return `${d}.${x}`
}
const text = await newKeys(), keys = await proofKeys(text), checking = await checkingKey(text.split('.')[1]!), NOW = 1_800_000_000_000
const one: Proven = { name: 'one', sort: 'person' }, ada: Proven = { name: 'ada for one', sort: 'ai', for: 'one' }
const by = (authorization?: string, now = NOW) => whoIs(new Request('http://127.0.0.1/', authorization === undefined ? {} : { headers: { authorization } }), checking, now)

test('a proof says a person, or an AI and the person it comes for, until its time', async () => {
  for (const agent of [one, ada]) {
    const authorization = `Bearer ${await makeProof(agent, NOW + 1000, keys.signing)}`
    expect(await by(authorization)).toEqual(agent)
    expect(await by(authorization, NOW + 999)).toEqual(agent)
    expect(await by(authorization, NOW + 1000)).toMatchObject({ done: false, because: 'agent', why: expect.stringContaining('no longer') })
  }
})

test('what was not made with the signing key proves nobody, and the refusal is an answer', async () => {
  const [said, signature] = (await makeProof(one, NOW + 1000, keys.signing)).split('.'), other = await proofKeys(await newKeys())
  const changed = (await makeProof({ name: 'two', sort: 'person' }, NOW + 1000, other.signing)).split('.')
  for (const proof of ['', '.', 'one', 'ü.ü', `${said}`, `${said}.`, `${said}.${signature}.more`, `${changed[0]}.${signature}`, changed.join('.')]) {
    const answer = await readProof(proof, checking, NOW)
    expect(answer).toMatchObject({ done: false, because: 'agent' })
    expect(checkAnswer(answer).faults).toBeUndefined()
  }
  for (const agent of [{ name: 'one', sort: 'engine' }, { name: 'ada', sort: 'ai' }, { name: 'No Name', sort: 'person' }, { ...one, for: 'two' }])
    expect(await readProof(await makeProof(agent as Proven, NOW + 1000, keys.signing), checking, NOW)).toMatchObject({ done: false, because: 'agent' })
})

test('only the proof in "authorization" is read, and no cookie', async () => {
  const proof = await makeProof(one, NOW + 1000, keys.signing)
  for (const authorization of [undefined, `Basic ${proof}`, proof]) expect(await by(authorization)).toMatchObject({ done: false })
  expect(await whoIs(new Request('http://127.0.0.1/', { headers: { cookie: `agent=${proof}` } }), checking, NOW)).toMatchObject({ done: false })
})

test('a text that is no key is refused', async () => {
  for (const wrong of ['', 'one', text.split('.')[1]!, `${text}.more`]) await expect(proofKeys(wrong)).rejects.toThrow('key')
  expect(() => checkingKey(text)).toThrow('key')
})

test('a message that names its sender is refused whole', () => {
  const take = { do: 'request', session: 'try-1', component: '/desk', action: 'take' }
  expect(checkMessage(take).faults).toBeUndefined()
  for (const name of ['by', 'agent', 'actor', 'sender', 'who', 'for', 'proof']) expect(checkMessage({ ...take, [name]: 'person two' }).faults?.[0]?.why).toContain(`"${name}" is not known`)
  expect(checkMessage({ ...take, from: 'person two' }).faults).toBeDefined()
})
