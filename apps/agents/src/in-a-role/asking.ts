// Where a person asks an AI into a role, sees which are there, and sends one out. The Host passes it on with a proof of who asks, as it
// passes a message on (83): here it is checked, and used for nothing but this one request.
//
//   GET    /ais      those that come for whoever asks, those that went out lately, and those that do not run and still have a role
//   POST   /ais      {"session": "ferry-1", "role": "/lookout", "name": "ada", "task": "Say when the ferry leaves."}
//   DELETE /ais      {"session": "ferry-1", "name": "ada for one"}

import { type Proven, type Refused, no } from '@leitbild/scenario'
import type { AIs, LetIn } from './all.ts'
import { type Way, wayTo } from './way.ts'

export const AIS = '/ais'
/** How long a task may be, in signs. */
const TASK = 4000

const AWAY = no('server', 'The Host or the server of the sessions does not answer.', 'Look which AIs are there, then ask again.')

/** Who lets an AI in for the person whose proof this is (84). */
export type LettingIn = (name: string, proof: string) => Promise<LetIn | Refused>
/** `host`: where the Host lets agents in, as `http://127.0.0.1:3000/letting-in/ai`; `messages`: where the sessions' server takes messages. */
export const lettingInAt = (host: string, messages: string, now: () => number): LettingIn => async (name, proof) => {
  const back = await fetch(host, {
    method: 'POST', headers: { authorization: `Bearer ${proof}`, 'content-type': 'application/json' }, body: JSON.stringify({ name }), signal: AbortSignal.timeout(20_000),
  })
  const said = await back.json() as Refused | { readonly done: true; readonly name: string; readonly for: string; readonly until: number; readonly proof: string }
  return said.done ? { who: { name: said.name, sort: 'ai', for: said.for }, way: wayTo(messages, said.proof), until: now() + (said.until - Date.now()) / 1000 } : said
}

export type AskingGiven = {
  readonly ais: AIs
  readonly whoIs: (request: Request) => Promise<Proven | Refused>
  readonly letIn: LettingIn
  /** The way of the person who asks, with their own proof. */
  readonly wayOf: (proof: string) => Way
}
/** What this program answers under /ais. Any other address is not its own: undefined. */
export const createAsking = ({ ais, whoIs, letIn, wayOf }: AskingGiven) => async (request: Request): Promise<Response | undefined> => {
  if (new URL(request.url).pathname !== AIS) return undefined
  const who = await whoIs(request)
  if ('done' in who) return answer(who, 401)
  if (who.sort !== 'person') return answer(no('agent', 'An AI asks no other AI in.', 'Ask the person you come for.'), 403)
  const proof = request.headers.get('authorization')!.replace(/^Bearer /i, ''), person = { name: who.name, way: wayOf(proof) }
  if (request.method === 'GET') {
    try { return answer({ done: true, ais: await ais.of(person) }) } catch { return answer(AWAY, 502) }
  }
  if (request.method !== 'POST' && request.method !== 'DELETE') return answer(no('message', `${AIS} is asked with GET, POST or DELETE.`, 'Send one of these.'), 405)
  const isAsked = request.method === 'POST', sent = textsOf(await request.json().catch(() => undefined), isAsked ? ['session', 'role', 'name'] : ['session', 'name'], isAsked ? ['task'] : [])
  if (sent === undefined || (sent.task?.length ?? 0) > TASK) return answer(no('message', 'What was sent is not understood.',
    isAsked ? `Send {"session", "role", "name"} and, if you like, "task" of at most ${TASK} signs: each a text.` : 'Send {"session", "name"}: each a text.'), 400)
  const { session = '', role = '', name = '', task } = sent
  try {
    if (!isAsked) return told(await ais.sendOut(person, base => letIn(base, proof), session, name))
    return told(await ais.askIn(person, () => letIn(name, proof), { session, role, ...(task === undefined ? {} : { task }) }))
  } catch { return answer(AWAY, 502) }
}

/** The texts that were sent, where they are exactly those that may be. */
const textsOf = (x: unknown, must: readonly string[], may: readonly string[]): Readonly<Record<string, string>> | undefined => {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return undefined
  const all = Object.entries(x)
  return must.every(name => name in x) && all.every(([name, value]) => typeof value === 'string' && (must.includes(name) || may.includes(name))) ? Object.fromEntries(all) : undefined
}
const told = (said: object): Response => ('done' in said ? answer(said, 409) : answer({ done: true, ai: said }))
const answer = (said: object, status = 200): Response => Response.json(said, { status, headers: { 'cache-control': 'no-store' } })
