// A proof that a page holds itself (elsewhere.ts). A script beside it can read it, so it holds a day where a cookie's holds a year, and it says in
// itself that it is held: put into a cookie it does not become a cookie's, and only one of the two sorts can be made anew with the old one.
//
//   "page"    a page let in by itself. With this proof it is given the next one, under the same name, until 30 days after this one was made.
//   "frame"   handed by a page of the Host to a page of a listed site that it frames: the same person in both. The page asks its frame for the
//             next one, so whoever took this one has it for a day and no longer.

import { type ProofKeys, type Proven, type Refused, makeProof, readProof } from '@leitbild/scenario'

const DAY = 24 * 60 * 60 * 1000
/** How long such a proof holds, and for how long after it was made a page is given the next one with it: in milliseconds. */
export const HOLDS = DAY, COMES_BACK = 30 * DAY
export type Held = 'page' | 'frame'

/** What the person calls themselves does not stand in it. */
export const makeHeld = async (agent: Proven, held: Held, now: number, signing: CryptoKey): Promise<{ readonly until: number; readonly proof: string }> => {
  const { called: _called, ...rest } = agent, said = { ...rest, held }, until = now + HOLDS
  return { until, proof: await makeProof(said, until, signing) }
}

/** How a proof is held: undefined for one of a cookie or of an AI. To be asked only of a proof that was read as good. */
const heldAs = (proof: string): Held | undefined => (JSON.parse(new TextDecoder().decode(Uint8Array.fromBase64(proof.split('.')[0]!, { alphabet: 'base64url' }))) as { held?: Held }).held

/** Who comes to be let in again with a proof, how it is held, and for one held by a page also where its day is over. */
export const comesAgain = async (proof: string, checking: CryptoKey, now: number): Promise<{ readonly agent: Proven; readonly held: Held | undefined } | Refused> => {
  const lately = await readProof(proof, checking, now - (COMES_BACK - HOLDS))
  if ('done' in lately) return lately
  const held = heldAs(proof), agent = held === undefined ? await readProof(proof, checking, now) : lately
  return 'done' in agent ? agent : { agent, held }
}
