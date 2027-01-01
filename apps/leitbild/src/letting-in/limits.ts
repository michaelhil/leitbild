// The Host's own limits, each with what it is for, so that none is hidden:
//
//   GET /letting-in/limits   a list, in the form in which the server of the sessions tells its own. Anybody may read it: it says nothing of who comes
//
// None of these is set from outside: they fit the memory of the Host, or how long a proof may be trusted. Those of signing in are (signing-in.ts), and
// stand in the same list where people can sign in.

import type { ListedLimit } from '@leitbild/scenario'
import { COMES_BACK, HOLDS } from './held-proof.ts'
import { KEPT } from './mcp.ts'
import { ANSWER_TAKES, LOOKED_AT, MAY_WAIT, PASSES, PROOF_HOLDS, TOLD_WHY } from './pass-on.ts'
import { refused } from './visitor.ts'

export const LIMITS = '/letting-in/limits'

const limit = (name: string, is: number, unit: ListedLimit['in'], means: string): ListedLimit => ({ name, is, in: unit, means, 'changed by': 'the program' })
/** What goes through the Host at once, by the names it has there: one that is added there without its words here does not pass the type check. */
const OF_PASSES: { readonly [L in keyof typeof PASSES]: readonly [is: number, unit: ListedLimit['in'], means: string] } = {
  sockets: [PASSES.sockets, 'each', 'How many connections all open pages together hold at once. Past it a page is told that there is no room, and tries again by itself.'],
  messages: [PASSES.messages, 'each', 'How many messages are passed on to the sessions at the same moment. The next ones wait for their turn.'],
  inLine: [PASSES.inLine, 'each', 'How many messages wait for their turn. Past it a message is refused, and can be sent again later.'],
  bytesInLine: [PASSES.bytesInLine, 'bytes', 'How much the messages that wait for their turn hold together.'],
  waits: [PASSES.waits, 'bytes', 'How much waits on all connections together. Past it the one with the most is closed, and its page opens it again.'],
  provesIn: [PASSES.provesIn / 1000, 'seconds', 'How long a connection is kept that has not said whose it is.'],
}
export const HOST_LIMITS: readonly ListedLimit[] = [
  ...Object.entries(OF_PASSES).map(([name, [is, unit, means]]) => limit(name, is, unit, means)),
  limit('toldWhy', TOLD_WHY, 'each', 'How many connections more are opened only to tell their pages that there is no room.'),
  limit('mayWait', MAY_WAIT, 'bytes', 'How much waits on one connection, each way, before it is closed. Its page opens it again.'),
  limit('answerTakes', ANSWER_TAKES, 'seconds', 'How long the answer to a message may take. After that the page is told that none came.'),
  limit('toolsKept', KEPT / 1000, 'seconds', 'How long the program of an AI may keep the list of the tools it finds here before it asks for it again.'),
  limit('lookedAt', LOOKED_AT / 1000, 'seconds', 'How long it takes at most until an open connection of somebody who signed out is closed.'),
  limit('proofHolds', PROOF_HOLDS / 1000, 'seconds', 'How long the proof of who you are holds that goes to the sessions with one message.'),
  limit('heldProofHolds', HOLDS / 1000, 'seconds', 'How long the proof of who you are holds where a page keeps it itself, as a page of another site does.'),
  limit('heldProofComesBack', COMES_BACK / 1000, 'seconds', 'How long after such a proof was made its page is known again by it, and given a new one.'),
]

/** `more`: those of signing in. */
export const answersLimits = ({ method }: Request, more: readonly ListedLimit[] = []): Response =>
  (method === 'GET' || method === 'HEAD' ? Response.json([...HOST_LIMITS, ...more], { headers: { 'cache-control': 'no-store' } })
    : Response.json(refused(`${LIMITS} is read with GET.`, 'Send GET.', 'message'), { status: 405, headers: { allow: 'GET, HEAD', 'cache-control': 'no-store' } }))
