// The proof of who an agent is (83): whoever lets an agent in makes it, the server of the sessions checks it, and no message says
// who sent it. Both are pure: the keys and the time are given in.
//
// A proof is two texts joined by ".", each in base64url: who the agent is and until when, as data; and the signature over that text.
// The keys are a pair (Ed25519). Whoever lets in holds the signing key; the server of the sessions holds the checking key, with
// which nobody can let an agent in. With one shared secret, engines' code running in that server could make any name.

import type { Refused } from './form.ts'
import { isPart } from './names.ts'

/** For good, or until a time that whoever lets in knows. */
export type Administers = 'always' | 'for a time'
/** Who a proof says the agent is. `for`: the person an AI comes for (84); an AI always says it, and a person never. */
export type Proven = ({ readonly name: string; readonly sort: 'person'; readonly for?: undefined
  /** What the person calls themselves. Nobody has checked it, and it is no name. An empty text: nothing any more. Left out: this proof does not say. */
  readonly called?: string
  /** They look after the server: it shows them all that lies there, without what is in it, and lets them clear it away. `for a time`: they end nothing for good
   *  and set no limit. It stands only in a proof made for one message: in none that a browser, a page or an AI holds. */
  readonly administers?: Administers } | { readonly name: string; readonly sort: 'ai'; readonly for: string; readonly called?: undefined; readonly administers?: undefined }) & {
  /** Which time of signing in this comes by, of a person or of the one an AI comes for. Whoever lets in can end it: then this proves nobody there any more.
   *  A proof made for one message says no more than that there is one: `yes`. */
  readonly signed?: string
}
export type ProofKeys = { readonly signing: CryptoKey; readonly checking: CryptoKey }

const PAIR = { kty: 'OKP', crv: 'Ed25519' }, KEY = /^[\w-]{43}$/
/** The checking key from its text, 43 signs. It fails where the text is no such key. */
export const checkingKey = (text: string): Promise<CryptoKey> => {
  if (!KEY.test(text)) throw new Error('the checking key is not a text of 43 signs')
  return crypto.subtle.importKey('jwk', { ...PAIR, x: text }, 'Ed25519', false, ['verify'])
}
/** Both keys from the text of the signing key: its secret part, ".", and the text of the checking key. */
export const proofKeys = async (text: string): Promise<ProofKeys> => {
  const [d = '', x = '', ...more] = text.split('.')
  if (more.length > 0 || !KEY.test(d)) throw new Error('the signing key is not two texts of 43 signs joined by "."')
  return { checking: await checkingKey(x), signing: await crypto.subtle.importKey('jwk', { ...PAIR, d, x }, 'Ed25519', false, ['sign']) }
}

const inText = (bytes: Uint8Array): string => bytes.toBase64({ alphabet: 'base64url', omitPadding: true })
const inBytes = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.fromBase64(text, { alphabet: 'base64url' })
const signs = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text)

/** `until`: until when it holds, in milliseconds since 1970. */
export const makeProof = async (agent: Proven, until: number, signing: CryptoKey): Promise<string> => {
  const said = inText(signs(JSON.stringify({ ...agent, until })))
  return `${said}.${inText(new Uint8Array(await crypto.subtle.sign('Ed25519', signing, signs(said))))}`
}

/** Who a proof says the agent is, or why it proves nobody. `now`: the time, in milliseconds since 1970. */
export const readProof = async (proof: string, key: CryptoKey, now: number): Promise<Proven | Refused> => {
  const [said = '', signature = '', ...more] = proof.split('.')
  if (said === '') return notProven('No proof of who the agent is came with this.')
  let read: { readonly [name: string]: unknown } | null = null
  try {
    if (more.length === 0 && await crypto.subtle.verify('Ed25519', key, inBytes(signature), signs(said))) read = JSON.parse(new TextDecoder().decode(inBytes(said)))
  } catch { /* It is no base64url or no JSON, so it was not made with the signing key either. */ }
  const { name, sort, for: person, until, called, signed, administers } = read ?? {}, by = typeof signed === 'string' ? { signed } : {}
  if (typeof name !== 'string' || !isPart(name) || typeof until !== 'number') return notProven('The proof of who the agent is was not made here.')
  if (until <= now) return notProven('The proof of who the agent is holds no longer.')
  if (sort === 'person' && person === undefined) return { name, sort, ...(called === '' || isCalled(called) ? { called } : {}), ...(administers === 'always' || administers === 'for a time' ? { administers } : {}), ...by }
  if (sort === 'ai' && typeof person === 'string' && isPart(person)) return { name, sort, for: person, ...by }
  return notProven('The proof does not say a person, or an AI and the person it comes for.')
}

/** 1 to 60 signs that are seen, with no blank before or after them. */
export const isCalled = (x: unknown): x is string => typeof x === 'string' && /^(?!\s)[^\p{C}\p{Zl}\p{Zp}]{1,60}(?<!\s)$/u.test(x)

/** Who a request is from, by the proof that comes with it: `authorization: Bearer <proof>`. Nothing else in it is read. */
export const whoIs = (request: Request, key: CryptoKey, now: number): Promise<Proven | Refused> =>
  readProof(/^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1] ?? '', key, now)

const notProven = (why: string): Refused => ({ done: false, why, instead: 'Be let in, and send the proof you are given.', because: 'agent' })
