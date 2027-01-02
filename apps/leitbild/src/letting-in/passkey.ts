// A passkey: a pair of keys that a device makes for this site and keeps, and uses only after it asked for finger, face or PIN. This site has the public
// key, which opens nothing. Here stands what is checked of what a device answers (Web Authentication Level 3, sections 7.1 and 7.2), and nothing that is
// written down: the doors are in ways.ts.
//
// It is done without a library. Of the standard falls away here: the proof of who made the device, which is not asked for; extensions; and frames of other
// sites, from which no answer is taken.
//
// The public key is taken as the browser hands it over (`getPublicKey()`), and not read out of what the device wrote (CBOR). The standard has that call for a
// site that asks for no proof of the maker (5.2.1.1). It is as safe: then nothing signs what a device says while it makes a passkey, neither the one form of
// the key nor the other, so whoever could change the one could change both. And whoever hands over a wrong key harms only the account they are making or are
// signed in to: with a key they do not have nobody gets in by it, and with one they have it is theirs. That both are the same key is looked at all the same: a
// browser or a program in it that mixed them up would make an account that never opens again. The number of the passkey is read out of what the
// device wrote, and one that is known here already is never written again (people.ts).
//
// How often a passkey was used is told by some devices and not checked: most of those kept in a store always say 0, and the standard takes a number that does
// not rise for a hint and no proof.

import { type KeyObject, createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from 'node:crypto'
import { cookieFor, cookieOf, isSafe } from './visitor.ts'

/** Where this site is, as https://a.test, and its name alone, to which every passkey made here belongs. */
export type Address = { readonly address: string; readonly site: string }
/** It comes from the environment, never from a request: whoever asks could say any. A passkey belongs to a name, so an address in numbers is none. */
export const addressIn = (said: string): Address => {
  const { origin, protocol, hostname } = URL.canParse(said) ? new URL(said) : { origin: undefined, protocol: '', hostname: '' }
  if (origin !== said || !(protocol === 'https:' || (protocol === 'http:' && hostname === 'localhost')) || /^[\d.]+$|^\[/.test(hostname)) throw new Error(`SITE_ADDRESS: write it as https://a.test, with no path and nothing after it, or on one's own machine as http://localhost:3100. It is: ${said}`)
  return { address: origin, site: hostname }
}

/** What a question to a device is for: an account that begins, one that is there, to show once more who one is, or one more way into the same account. */
export const PURPOSES = ['new', 'sign in', 'confirm', 'add'] as const
export type Purpose = (typeof PURPOSES)[number]
/** How long a question counts, in milliseconds. */
export const TAKES = 5 * 60 * 1000

/** `person`: whose account it is for; of somebody new, the name they will have. `had`: that is the visitor of this browser, who keeps the name. */
export type About = { readonly for: Purpose; readonly person?: string | undefined; readonly had?: boolean | undefined }
type Question = About & { readonly at: number; readonly chance: string; readonly browser: string }

const inText = (bytes: Uint8Array): string => Buffer.from(bytes).toString('base64url')
const hash = (of: string | Uint8Array): Buffer => createHash('sha256').update(of).digest()
/** What was sent as base64url. */
export const bytesIn = (said: unknown, what: string): Buffer => {
  if (typeof said !== 'string' || !/^[\w-]+$/.test(said)) throw new Error(`The answer of the device has no ${what}.`)
  return Buffer.from(said, 'base64url')
}

/** The questions to devices. Each says itself when it was asked, for what, in which browser and about whom, and is signed with a key that is made anew with
 *  every start and is used for nothing else: so no question is ever taken for a proof of who somebody is, nor one for the other, and none from before this
 *  start counts. Nothing is written down when one is asked, so nobody fills the memory by asking. Only those that were answered well are remembered until
 *  their time is over: each counts once. */
export const createQuestions = (now: () => number = Date.now) => {
  const key = randomBytes(32), used = new Map<string, number>()
  const signature = (said: string): Buffer => createHmac('sha256', key).update(said).digest()
  /** The cookie of this one question: two pages may ask at once. */
  const cookieName = (request: Request, { chance }: Pick<Question, 'chance'>): string => `${isSafe(request) ? '__Host-' : ''}passkey-${chance.slice(0, 8)}`
  return {
    /** What the device signs, and the cookie by which the browser that asked is known again. Of the cookie only a fingerprint stands in the question: a script of the page can read that one. */
    asks: (request: Request, about: About): { readonly challenge: string; readonly cookie: string } => {
      const browser = inText(randomBytes(32)), question: Question = { ...about, at: now(), chance: inText(randomBytes(16)), browser: inText(hash(browser)) }, said = inText(Buffer.from(JSON.stringify(question)))
      return { challenge: `${said}.${inText(signature(said))}`, cookie: cookieFor(request, cookieName(request, question), browser, TAKES / 1000) }
    },
    /** What was asked, if this answers it in this browser and in time. It fails, with why, where it does not. */
    answered: (request: Request, challenge: string, purposes: readonly Purpose[]): Question => {
      const [said = '', signed = '', ...more] = challenge.split('.'), its = Buffer.from(signed, 'base64url'), good = signature(said)
      if (more.length > 0 || its.length !== good.length || !timingSafeEqual(its, good)) throw new Error('This site did not ask that, or it has started again since.')
      const question = JSON.parse(Buffer.from(said, 'base64url').toString()) as Question
      if (!purposes.includes(question.for)) throw new Error('The device was asked for something else.')
      if (question.at + TAKES <= now()) throw new Error(`It took longer than ${TAKES / 60_000} minutes.`)
      if (inText(hash(cookieOf(request, cookieName(request, question)))) !== question.browser) throw new Error('This was not asked in this browser.')
      if (used.has(question.chance)) throw new Error('This answer was used already.')
      return question
    },
    /** From now on it counts no longer. The cookie goes with it. */
    isUsed: (request: Request, question: Question): string => {
      // They stand in the order in which their time is over.
      for (const [chance, until] of used) { if (until > now()) break; used.delete(chance) }
      used.set(question.chance, now() + TAKES)
      return cookieFor(request, cookieName(request, question), '', 0)
    },
    /** How many are remembered now. */
    remembered: (): number => used.size,
  }
}

/** The question that the browser says it put to the device, as it stands in what the device signed: of the right kind, and from a page at this site's address, to the letter. */
export const challengeIn = (clientData: Uint8Array, kind: 'webauthn.create' | 'webauthn.get', address: string): string => {
  let said: { readonly [name: string]: unknown } | null
  try { said = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(clientData)) as typeof said } catch { said = null }
  if (typeof said !== 'object' || said === null || typeof said.challenge !== 'string') throw new Error('The answer of the browser cannot be read.')
  if (said.type !== kind) throw new Error('The answer is of another kind than was asked for.')
  if (said.origin !== address) throw new Error(`The answer was made for another address than ${address}.`)
  if ((said.crossOrigin !== undefined && said.crossOrigin !== false) || said.topOrigin !== undefined) throw new Error('The answer was made in a page that another site shows.')
  return Buffer.from(said.challenge, 'base64url').toString()
}

/** The places in what a device writes: the fingerprint of the site, one byte of yes and no, how often it was used, then the passkey where one was made. */
const MADE_AT = 37, LONG_AT = MADE_AT + 16, NUMBER_AT = LONG_AT + 2
const IS = { there: 1, asked: 4, mayBeCopied: 8, isCopied: 16, made: 64 } as const
const flagsIn = (data: Buffer, site: string): number => {
  if (data.length < MADE_AT) throw new Error('What the device wrote is too short.')
  if (!data.subarray(0, 32).equals(hash(site))) throw new Error('The device answered for another site.')
  const flags = data[32]!
  if ((flags & IS.there) === 0 || (flags & IS.asked) === 0) throw new Error('The device did not ask for finger, face or PIN.')
  if ((flags & IS.isCopied) !== 0 && (flags & IS.mayBeCopied) === 0) throw new Error('What the device says of the passkey cannot be.')
  return flags
}

/** The ways to sign that a key can be for. The key says which it is, never the text that came beside it. */
const signedWith = (key: KeyObject): 'sha256' | null | undefined =>
  (key.asymmetricKeyType === 'rsa' || (key.asymmetricKeyType === 'ec' && key.asymmetricKeyDetails?.namedCurve === 'prime256v1') ? 'sha256' : key.asymmetricKeyType === 'ed25519' ? null : undefined)
const keyIn = (bytes: Buffer): KeyObject => {
  let key: KeyObject | undefined
  try { key = createPublicKey({ key: bytes, format: 'der', type: 'spki' }) } catch { /* Said below. */ }
  if (key === undefined || signedWith(key) === undefined) throw new Error('This site cannot read the key that the device made.')
  return key
}

/** A passkey that was just made: its number, and its public key as it is stored. */
export const madeIn = (data: Buffer, publicKey: Buffer, site: string): { readonly number: string; readonly key: string } => {
  if ((flagsIn(data, site) & IS.made) === 0 || data.length < NUMBER_AT) throw new Error('The device made no passkey.')
  const long = data.readUInt16BE(LONG_AT), number = data.subarray(NUMBER_AT, NUMBER_AT + long)
  // So long may a number be by the standard.
  if (long === 0 || long > 1023 || number.length !== long) throw new Error('The passkey has no number that this site can keep.')
  const key = keyIn(publicKey), { x, y, n } = key.export({ format: 'jwk' }), behind = data.subarray(NUMBER_AT + long)
  if (![x, y, n].every(part => part === undefined || behind.includes(Buffer.from(part, 'base64url')))) throw new Error('The browser handed over another key than the device made.')
  return { number: inText(number), key: inText(key.export({ format: 'der', type: 'spki' })) }
}

/** It fails, with why, where this was not signed with the key for this site, after the device asked who is there. */
export const mustBeSigned = ({ clientData, data, signature, key, site }: { readonly clientData: Buffer; readonly data: Buffer; readonly signature: Buffer; readonly key: string; readonly site: string }): void => {
  const by = keyIn(Buffer.from(key, 'base64url'))
  let isGood = false
  try { isGood = verify(signedWith(by), Buffer.concat([data, hash(clientData)]), by, signature) } catch { /* Something that is no signature at all. */ }
  if (!isGood) throw new Error('The signature is not that of this passkey.')
  flagsIn(data, site)
}
