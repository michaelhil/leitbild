// What a device answers, checked with the examples of the standard (Web Authentication Level 3, section 16, read on 2 January 2027), and the questions put to it.
import { expect, test } from 'bun:test'
import { createPublicKey } from 'node:crypto'
import { join } from 'node:path'
import { proofKeys, readProof } from '@leitbild/scenario'
import { makeKeys } from './make-keys.ts'
import { TAKES, addressIn, challengeIn, createQuestions, madeIn, mustBeSigned } from './passkey.ts'

type Example = { readonly is: string; readonly number: string; readonly made: { readonly [part: string]: string }; readonly used: { readonly [part: string]: string } }
/** Word for word from the standard. Of what the device wrote when it made the passkey stands here the part that the browser hands over as `getAuthenticatorData()`. */
const EXAMPLES = await Bun.file(join(import.meta.dir, 'passkey-examples.json')).json() as Readonly<Record<string, Example>>
const ADDRESS = 'https://example.org', SITE = 'example.org', hex = (said: string): Buffer => Buffer.from(said, 'hex'), url = (said: string): string => hex(said).toString('base64url')
/** The public key as `getPublicKey()` of a browser gives it, out of the other form, which stands behind the number. */
const publicKeyIn = (data: Buffer): Buffer => {
  const at = data.subarray(55 + data.readUInt16BE(53)), head = at.toString('hex', 0, 10)
  const jwk = head === 'a5010203262001215820' ? { kty: 'EC', crv: 'P-256', x: at.subarray(10, 42).toString('base64url'), y: at.subarray(45, 77).toString('base64url') }
    : head.startsWith('a401010327200621') ? { kty: 'OKP', crv: 'Ed25519', x: at.subarray(10, 42).toString('base64url') }
      : { kty: 'RSA', n: at.subarray(11, 11 + at.readUInt16BE(9)).toString('base64url'), e: at.subarray(-3).toString('base64url') }
  return createPublicKey({ key: jwk, format: 'jwk' }).export({ format: 'der', type: 'spki' }) as Buffer
}
const why = (does: () => unknown): string => { try { does(); return 'good' } catch (failure) { return (failure as Error).message } }

test('the examples of the standard are read as it says, and each is taken or refused for the right reason', () => {
  const said: Record<string, readonly string[]> = {}
  for (const [name, { number, made, used }] of Object.entries(EXAMPLES)) {
    const data = hex(made.authenticatorData!), its = { clientData: Buffer.from(used.clientDataJSON!), data: hex(used.authenticatorData!), signature: hex(used.signature!), key: publicKeyIn(data).toString('base64url'), site: SITE }
    said[name] = [
      why(() => { const read = madeIn(data, publicKeyIn(data), SITE); expect([name, read]).toEqual([name, { number: url(number), key: its.key }]) }),
      why(() => mustBeSigned(its)),
      why(() => { for (const [part, kind] of [[made, 'webauthn.create'], [used, 'webauthn.get']] as const) expect(challengeIn(Buffer.from(part.clientDataJSON!), kind, ADDRESS)).toBe(hex(part.challenge!).toString()) }),
    ]
    // The signature is looked at before who was asked: with one sign changed it is the signature that is refused.
    expect(why(() => mustBeSigned({ ...its, clientData: Buffer.from(`${used.clientDataJSON!} `) }))).toContain('signature')
    expect(why(() => madeIn(data, publicKeyIn(data), 'example.com'))).toContain('another site')
  }
  const notAsked = 'The device did not ask for finger, face or PIN.', shown = 'The answer was made in a page that another site shows.'
  expect(said).toEqual({
    '16.2': [notAsked, notAsked, 'good'], '16.4': ['good', 'good', shown], '16.6': [notAsked, 'good', 'good'], '16.7': ['good', 'good', 'good'],
    '16.10': ['good', notAsked, 'good'], '16.11': [notAsked, notAsked, 'good'], '16.13': ['good', 'good', 'good'],
  })
})
test('an answer that is cut short, or whose key is of no kind this site checks, is refused', () => {
  const { made } = EXAMPLES['16.7']!, data = hex(made.authenticatorData!), key = publicKeyIn(data)
  for (const long of [0, 36, 37, 54, 60]) expect(why(() => madeIn(data.subarray(0, long), key, SITE))).not.toBe('good')
  for (const other of [Buffer.alloc(0), Buffer.from('no key'), key.subarray(0, 40)]) expect(why(() => madeIn(data, other, SITE))).toContain('cannot read the key')
  // A key that is good, and not the one that the device made.
  expect(why(() => madeIn(data, publicKeyIn(hex(EXAMPLES['16.4']!.made.authenticatorData!)), SITE))).toContain('another key')
  for (const text of ['', 'null', '[]', '{}', '{"type":"webauthn.get"}']) expect(why(() => challengeIn(Buffer.from(text), 'webauthn.get', ADDRESS))).not.toBe('good')
  // To the letter: neither another way of writing it nor what begins like it.
  for (const origin of ['https://example.org/', 'https://example.org.b.test', 'http://example.org', 'https://a.example.org', 'https://example.org:8443', undefined]) expect(why(() => challengeIn(Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge: 'eA', origin })), 'webauthn.get', ADDRESS))).toContain('another address')
})
test('the address of the site is taken only as a browser writes it, and never one in numbers', () => {
  expect(addressIn('https://a.test')).toEqual({ address: 'https://a.test', site: 'a.test' })
  expect(addressIn('http://localhost:3100')).toEqual({ address: 'http://localhost:3100', site: 'localhost' })
  for (const said of ['', 'a.test', 'https://a.test/', 'https://A.test', 'https://a.test/scenarios', 'http://a.test', 'https://127.0.0.1', 'http://127.0.0.1:3100', 'https://[::1]', 'https://user@a.test']) expect(() => addressIn(said)).toThrow('SITE_ADDRESS')
})

const asked = (questions: ReturnType<typeof createQuestions>, about: Parameters<typeof questions.asks>[1] = { for: 'sign in' }) => {
  const { challenge, cookie } = questions.asks(new Request('https://a.test/'), about), held = cookie.split(';')[0]!
  return { challenge, cookie, from: new Request('https://a.test/', { headers: { cookie: held } }) }
}
test('a question counts once, for its purpose, in its browser, for five minutes, and not after a new start', () => {
  let now = Date.UTC(2027, 0, 2)
  const questions = createQuestions(() => now), one = asked(questions, { for: 'add', person: 'kari' }), reads = (from = one.from, challenge = one.challenge, purposes: Parameters<typeof questions.answered>[2] = ['new', 'add']) => questions.answered(from, challenge, purposes)
  expect(one.cookie).toMatch(/^__Host-passkey-.+HttpOnly/i); expect(one.cookie).toContain('Max-Age=300')
  expect(reads()).toMatchObject({ for: 'add', person: 'kari' })
  expect(why(() => reads(one.from, one.challenge, ['sign in', 'confirm']))).toContain('something else')
  expect(why(() => reads(asked(questions).from))).toContain('not asked in this browser')
  // The page can read the question, and finds in it nothing with which another browser could answer.
  expect(Buffer.from(one.challenge.split('.')[0]!, 'base64url').toString()).not.toContain(/=([^;]+)/.exec(one.cookie)![1]!)
  for (const challenge of ['', '.', `${one.challenge}.`, one.challenge.slice(0, -2), `x${one.challenge}`]) expect(why(() => reads(one.from, challenge))).toContain('did not ask that')
  expect(why(() => createQuestions(() => now).answered(one.from, one.challenge, ['add']))).toContain('started again')
  now += TAKES - 1; expect(reads().for).toBe('add')
  questions.isUsed(one.from, reads()); expect(why(reads)).toContain('used already')
  const late = asked(questions); now += TAKES; expect(why(() => questions.answered(late.from, late.challenge, ['sign in']))).toContain('took longer')
})
test('asking fills no memory, and what was used is forgotten once its time is over', () => {
  let now = 0
  const questions = createQuestions(() => now)
  for (let n = 0; n < 1000; n += 1) asked(questions)
  expect(questions.remembered()).toBe(0)
  for (let n = 0; n < 100; n += 1) { const one = asked(questions); questions.isUsed(one.from, questions.answered(one.from, one.challenge, ['sign in'])) }
  expect(questions.remembered()).toBe(100)
  now += TAKES
  const last = asked(questions); questions.isUsed(last.from, questions.answered(last.from, last.challenge, ['sign in']))
  expect(questions.remembered()).toBe(1)
})
test('a question is never taken for a proof of who somebody is', async () => {
  const { checking } = await proofKeys((await makeKeys()).signing)
  expect(await readProof(asked(createQuestions(), { for: 'confirm', person: 'kari' }).challenge, checking, 0)).toMatchObject({ done: false })
})
