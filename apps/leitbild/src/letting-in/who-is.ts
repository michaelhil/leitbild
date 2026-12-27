// Who sent a request: the half of letting in that the server of the sessions uses (83). It reads the proof that goes with
// the request, and nothing that is said in a message. It needs the checking key and nothing else: no file, no question to
// the Host. This file uses only the scenario package, so that it can lie wherever that server may import it from.
//
// A proof is two texts joined by ".": who the agent is and until when, as data in base64url; and the signature over that text.
// The keys are a pair (Ed25519). The Host alone holds the signing key; the server of the sessions holds the checking key, with
// which nobody can let an agent in. With one shared secret, engines' code running in that server could make any name.

import { type Refused, isPart } from '@leitbild/scenario'

/** `for`: the person an AI comes for (84). A person comes for nobody. */
export type Agent = { readonly name: string; readonly sort: 'person'; readonly for?: undefined } | { readonly name: string; readonly sort: 'ai'; readonly for: string }
/** What a proof says: the agent, and until when it holds, in milliseconds since 1970. */
export type Proven = Agent & { readonly until: number }

/** The name of the cookie in which a browser holds its proof. It selects no session. */
export const COOKIE = 'agent'

/** The checking key from its text, as `make-keys.ts` writes it. It fails where the text is no such key. */
export const checkingKey = (text: string): Promise<CryptoKey> => {
  if (!/^[\w-]{43}$/.test(text)) throw new Error('the checking key is not a text of 43 signs as make-keys.ts writes it')
  return crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', x: text }, 'Ed25519', false, ['verify'])
}

/** Who a request is from, by its proof: `authorization: Bearer <proof>`, or the cookie of a browser. */
export const whoIs = async (request: Request, key: CryptoKey, now: number = Date.now()): Promise<Agent | Refused> => {
  const proven = await readProof(request, key, now)
  if ('done' in proven) return proven
  return proven.sort === 'ai' ? { name: proven.name, sort: 'ai', for: proven.for } : { name: proven.name, sort: 'person' }
}

/** A browser sends its cookie also when a page of another site asks it to: such a request is not the agent's. */
export const fromAnotherSite = (request: Request): boolean => !['same-origin', 'none', null].includes(request.headers.get('sec-fetch-site'))

const readProof = async (request: Request, key: CryptoKey, now: number): Promise<Proven | Refused> => {
  const said = request.headers.get('authorization')
  if (said === null && fromAnotherSite(request)) return refused('The request comes from a page of another site.')
  const proof = said === null ? new Bun.CookieMap(request.headers.get('cookie') ?? '').get(COOKIE) : /^Bearer (\S+)$/i.exec(said)?.[1]
  if (!proof) return refused('No proof of who the agent is came with the request.')
  const [text = '', signature = '', ...more] = proof.split('.')
  const signed = more.length === 0 && await crypto.subtle.verify('Ed25519', key, Buffer.from(signature, 'base64url'), Buffer.from(text))
  const proven = signed ? provenIn(text) : undefined
  if (proven === undefined) return refused('The proof of who the agent is was not made here.')
  return proven.until > now ? proven : refused('The proof of who the agent is holds no longer.')
}

const provenIn = (text: string): Proven | undefined => {
  let read: { readonly [name: string]: unknown } | null
  try { read = JSON.parse(Buffer.from(text, 'base64url').toString()) } catch { return undefined }
  const { name, sort, for: person, until } = read ?? {}
  if (typeof name !== 'string' || !isPart(name) || typeof until !== 'number') return undefined
  if (sort === 'person' && person === undefined) return { name, sort, until }
  return sort === 'ai' && typeof person === 'string' && isPart(person) ? { name, sort, for: person, until } : undefined
}

// MODEL: 83, forms 11: `because` has no word for an agent that is not let in; "message" is said, and a word "agent" is proposed.
export const refused = (why: string, instead = 'Be let in: a browser with POST /letting-in, an AI with POST /letting-in/ai from the person it comes for.'): Refused =>
  ({ done: false, why, instead, because: 'message' })
