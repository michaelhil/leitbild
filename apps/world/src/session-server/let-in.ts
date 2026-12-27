// Who an agent is (83). Whoever lets an agent in says it with a proof, and this server checks the proof with every message and when a
// socket is opened. No message says who sent it. This server holds the key that checks, and none that signs: it lets nobody in itself.
// `whoIs` and `checkingKey` have the shape of those the package will hold. On that day this file goes, and its imports name the package.

import { type Refused, isPart } from '@leitbild/scenario'

/** `for`: the name of the person an AI comes for (84). An AI always says it, and a person never. */
export type Agent = { readonly name: string; readonly sort: 'person'; readonly for?: undefined } | { readonly name: string; readonly sort: 'ai'; readonly for: string }
export type WhoIs = (request: Request, key: CryptoKey, now?: number) => Promise<Agent | Refused>

export const checkingKey = (text: string): Promise<CryptoKey> => {
  if (!/^[\w-]{43}$/.test(text)) throw new Error('the checking key is not a text of 43 signs')
  return crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'Ed25519', x: text }, 'Ed25519', false, ['verify'])
}
/** `authorization: Bearer <who and until when>.<signature>`; both parts in base64url, the time in milliseconds since 1970. */
export const whoIs: WhoIs = async (request, key, now = Date.now()) => {
  const no = (why: string): Refused => ({ done: false, why, instead: 'Be let in again, and send the proof you are given.', because: 'server' })
  const [said = '', signature = '', ...more] = (/^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1] ?? '').split('.')
  if (said === '') return no('No proof of who you are came with this.')
  if (more.length > 0 || !await crypto.subtle.verify('Ed25519', key, Buffer.from(signature, 'base64url'), Buffer.from(said))) return no('The proof of who you are was not made here.')
  const { name, sort, for: person, until } = JSON.parse(Buffer.from(said, 'base64url').toString()) as { name: string; sort: string; for?: string; until: number }
  if (!(until > now)) return no('The proof of who you are holds no longer.')
  if (isPart(name) && sort === 'person' && person === undefined) return { name, sort }
  if (isPart(name) && sort === 'ai' && person !== undefined && isPart(person)) return { name, sort, for: person }
  return no('The proof does not say a person, or an AI and the person it comes for.')
}
