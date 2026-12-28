// The address of the conversations: what `form.ts` says is asked and answered here. The Host passes it on with a proof of who asks, as
// it does for /ais (83).

import { type Proven, type Refused, no } from '@leitbild/scenario'
import type { Conversations } from './conversations.ts'
import { CONVERSATIONS } from './form.ts'

const FORMS = {
  POST: { must: ['words'], may: ['name', 'session'], says: '{"words"} and, if you like, "name" of a conversation you have and "session" in which the assistant may act' },
  DELETE: { must: ['name'], may: [], says: '{"name"}' },
} as const

/** Any address but its own is undefined. */
export const createAsking = ({ conversations, whoIs, tell }: {
  readonly conversations: Conversations; readonly whoIs: (request: Request) => Promise<Proven | Refused>; readonly tell: (words: string) => void
}) => async (request: Request): Promise<Response | undefined> => {
  const address = new URL(request.url)
  if (address.pathname !== CONVERSATIONS) return undefined
  const who = await whoIs(request), { method } = request
  if ('done' in who) return answer(who, 401)
  if (who.sort !== 'person') return answer(no('agent', 'A conversation is of a person.', 'Ask the person you come for.'), 403)
  const person = { name: who.name, proof: request.headers.get('authorization')!.replace(/^Bearer /i, '') }
  try {
    if (method === 'GET') {
      const name = address.searchParams.get('name'), since = Number(address.searchParams.get('since') ?? 0)
      if (!Number.isInteger(since) || since < 0) return answer(no('message', '"since" is no number of something said.', 'Send the "n" of the last you read.'), 400)
      return name === null ? answer({ done: true, conversations: await conversations.all(who.name) }) : told(await conversations.one(who.name, name, since))
    }
    if (method !== 'POST' && method !== 'DELETE') return answer(no('message', `${CONVERSATIONS} is asked with GET, POST or DELETE.`, 'Send one of these.'), 405)
    const sent = textsOf(await request.json().catch(() => undefined), FORMS[method])
    if (sent === undefined) return answer(no('message', 'What was sent is not understood.', `Send ${FORMS[method].says}: each a text that is not empty.`), 400)
    if (method === 'POST') return told(await conversations.say(person, sent.words!, sent.name, sent.session))
    const not = await conversations.end(person, sent.name!)
    return not === undefined ? answer({ done: true }) : answer(not, 409)
  } catch (x) {
    tell(`${method} failed: ${x instanceof Error ? x.message : String(x)}`)
    return answer(no('server', 'The assistant could not do this now.', 'Look at the conversation, then ask again.'), 502)
  }
}
const textsOf = (x: unknown, { must, may }: { readonly must: readonly string[]; readonly may: readonly string[] }): { readonly [name: string]: string | undefined } | undefined => {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return undefined
  const all = Object.entries(x)
  return must.every(name => name in x) && all.every(([name, value]) => typeof value === 'string' && value.trim() !== '' && (must.includes(name) || may.includes(name))) ? Object.fromEntries(all) : undefined
}
const told = (said: object): Response => ('done' in said ? answer(said, 409) : answer({ done: true, conversation: said }))
const answer = (said: object, status = 200): Response => Response.json(said, { status, headers: { 'cache-control': 'no-store' } })
