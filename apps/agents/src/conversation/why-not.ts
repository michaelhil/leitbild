// Why a turn came to nothing, in words for the person who asked: no code, no address, no name of a provider. What it was in full stands
// under `cause`, and is told in the log to whoever runs the program.

import { classifyLLMError } from '../agents/error-classify.ts'
import type { AgentResponseErrorCode } from '../core/types/agent.ts'
import { isGatewayError } from '../llm/errors.ts'

/** A failure whose message is written for the person. */
type Plain = Error & { readonly isPlain: true }
export const plainly = (words: string, cause?: unknown): Plain => Object.assign(new Error(words, { cause }), { isPlain: true as const })
export const isPlain = (x: unknown): x is Plain => x instanceof Error && 'isPlain' in x

const BUSY = 'the model has too much to do now; ask again in a minute', NOT_THERE = 'the model did not answer; ask again in a minute, and if it stays so, tell whoever runs this server'
const NOT_TO_BE_HAD = 'the model cannot be used now, and asking again will not help: whoever runs this server has to look at it'
const OTHERWISE = 'something went wrong on the server; ask again, and if it stays so, tell whoever runs it'
export const codeInWords = (code: AgentResponseErrorCode): string => {
  if (code === 'rate_limited') return BUSY
  if (code === 'network' || code === 'provider_down') return NOT_THERE
  if (code === 'no_api_key' || code === 'model_unavailable') return NOT_TO_BE_HAD
  return code === 'empty_response' ? 'the model said nothing' : OTHERWISE
}
/** What failed on the way to the model. */
export const ofTheModel = (x: unknown): Plain => {
  if (isPlain(x)) return x
  const code = classifyLLMError(x).code
  // Too many wait for the model here already.
  return plainly(isGatewayError(x) && x.code !== 'circuit_open' ? BUSY : code === 'unknown' ? NOT_THERE : codeInWords(code), x)
}
export const inWords = (x: unknown): string => (isPlain(x) ? x.message : OTHERWISE)
/** The same for the log, with what lies under it. */
export const inFull = (x: unknown): string => {
  if (!(x instanceof Error)) return String(x)
  return x.cause === undefined ? x.message : `${x.message}: ${inFull(x.cause)}`
}
