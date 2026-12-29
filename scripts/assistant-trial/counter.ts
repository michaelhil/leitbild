// The money of the trial. Every call of the model goes through here, below the app's own retry, so a second try is counted as well.
// Before a call the most it could cost is reckoned, and a call that could pass the limit is not made. The sum lies in a file that is
// written before each call and after it: however the program ends, the next one goes on from no less than was spent.

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import type { ChatRequest, ChatResponse, StreamChunk } from '../../apps/agents/src/core/types/llm.ts'
import { createLLMRequestError, isCloudProviderError, isGatewayError, isLLMRequestError } from '../../apps/agents/src/llm/errors.ts'
import type { ProviderRouter, RouterCallOptions } from '../../apps/agents/src/llm/router.ts'
import type { Use } from './form.ts'

/** Dollars, for all of a trial, also over several starts. No flag raises it. */
export const LIMIT = 10
export const CALLS_A_QUESTION = 24
/** Dollars for a million tokens, by the dearest route OpenRouter lists for the model (29 Dec 2026: 4 in, 20 out; writing into the cache a
 *  quarter more than reading). From `long` tokens in the rate is higher; how much is not known here, so twice is taken. */
export const DEAR = { in: 5, out: 20, long: 272_000, times: 2 } as const
/** The most the model may write in one call. The app sets no such number; without one no call has a highest price. */
export const MOST_OUT = 12_000

export const reckoned = (tokensIn: number, tokensOut: number): number => (tokensIn * DEAR.in + tokensOut * DEAR.out) * (tokensIn >= DEAR.long ? DEAR.times : 1) / 1e6
/** Two bytes to a token: text has about four, and the numbers and signs of an answer of the session about two and a half. */
export const tokensAtMost = ({ messages, tools, systemBlocks }: Pick<ChatRequest, 'messages' | 'tools' | 'systemBlocks'>): number =>
  Math.ceil(Buffer.byteLength(JSON.stringify({ messages, tools, systemBlocks })) / 2) + 500

/** What lies in money.json. `underWay`: the most that calls may cost which had not ended when it was written. */
export type Money = { readonly by: 'the real model' | 'a script'; readonly limit: number; readonly spent: number; readonly underWay: number; readonly calls: number; readonly reckoned: number }
export const moneyIn = (file: string): Money | undefined => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Money : undefined)

const NOTHING: Use = { calls: 0, in: 0, out: 0, cached: 0, dollars: 0, reckoned: 0 }
type Used = Pick<ChatResponse, 'billing'> & { readonly tokensUsed?: ChatResponse['tokensUsed'] }
export type Counter = {
  readonly router: ProviderRouter
  /** Begins to count the calls of a question. */
  begins(): void
  /** What the question used so far, and what the model was given in its last call: all that was said and told. */
  used(): Use
  told(): string
  /** Why no more calls are made: the money. */
  isOver(): string | undefined
  money(): Money
}
/** Refused before anything went out: that costs nothing. Whatever else failed may have been paid for. */
const wentOut = (x: unknown): boolean => !(isLLMRequestError(x) || isGatewayError(x) || (isCloudProviderError(x) && x.status !== undefined && x.status >= 400 && x.status < 500))

/** `stops`: asked before each call; why there is to be no more, or undefined. */
export const countsMoney = (router: ProviderRouter, { file, by, limit = LIMIT, stops = () => undefined, tell }: {
  readonly file: string; readonly by: Money['by']; readonly limit?: number; readonly stops?: () => string | undefined; readonly tell: (words: string) => void
}): Counter => {
  if (!(limit > 0 && limit <= LIMIT)) throw new Error(`The limit is ${LIMIT} dollars; it can be set lower, not higher`)
  const before = moneyIn(file)
  if (before !== undefined && before.by !== by) throw new Error(`${file} is of a trial with ${before.by}: take another folder`)
  // A call that was under way when the program ended may have been paid for in full.
  let spent = (before?.spent ?? 0) + (before?.underWay ?? 0), underWay = 0, calls = before?.calls ?? 0, unsaid = before?.reckoned ?? 0
  let used = NOTHING, last: ChatRequest | undefined, over: string | undefined
  const money = (): Money => ({ by, limit, spent, underWay, calls, reckoned: unsaid })
  // Written beside it and then put in its place: half a file would lose the sum.
  const write = (): void => { writeFileSync(`${file}.new`, `${JSON.stringify(money())}\n`); renameSync(`${file}.new`, file) }
  write()

  const refuses = (words: string): never => { throw createLLMRequestError('assistant_trial', words) }
  const begins = (request: ChatRequest): { readonly request: ChatRequest; readonly most: number } => {
    const why = over ?? stops()
    if (why !== undefined) refuses(why)
    if (used.calls >= CALLS_A_QUESTION) refuses(`the model was asked ${CALLS_A_QUESTION} times for this question`)
    const out = Math.min(request.maxTokens ?? MOST_OUT, MOST_OUT), most = reckoned(tokensAtMost(request), out)
    if (spent + underWay + most > limit) {
      over = `the money: ${(spent + underWay).toFixed(4)} dollars are spent, the next call could cost ${most.toFixed(4)}, and the limit is ${limit}`
      refuses(over)
    }
    underWay += most, calls += 1, used = { ...used, calls: used.calls + 1 }, last = request
    write()
    return { request: { ...request, maxTokens: out }, most }
  }
  /** `came`: what the provider said of it. Undefined: nothing, and it may have gone out. */
  const ends = (most: number, came: Used | undefined, isFree = false): void => {
    const billed = came?.billing?.costUsd, tokens = came?.tokensUsed, isBilled = billed !== undefined && Number.isFinite(billed) && billed >= 0
    const cost = isFree ? 0 : isBilled ? billed : tokens !== undefined && tokens.prompt + tokens.completion > 0 ? reckoned(tokens.prompt, tokens.completion) : most
    if (!isFree && !isBilled) unsaid += 1, tell(`the provider did not say what a call cost: ${cost.toFixed(4)} dollars are counted for it`)
    underWay = Math.max(0, underWay - most), spent += cost
    used = {
      calls: used.calls, in: used.in + (tokens?.prompt ?? 0), out: used.out + (tokens?.completion ?? 0), cached: used.cached + (tokens?.cacheRead ?? 0),
      dollars: used.dollars + cost, reckoned: used.reckoned + (isFree || isBilled ? 0 : 1),
    }
    write()
  }

  return {
    router: {
      ...router,
      chat: async (request: ChatRequest, options?: RouterCallOptions): Promise<ChatResponse> => {
        const call = begins(request)
        let came: ChatResponse
        try { came = await router.chat(call.request, options) } catch (x) { ends(call.most, undefined, !wentOut(x)); throw x }
        ends(call.most, came)
        return came
      },
      stream: async function* (request: ChatRequest, until?: AbortSignal, options?: RouterCallOptions): AsyncIterable<StreamChunk> {
        const call = begins(request)
        let came: Used | undefined, isFree = false
        // `finally` also where whoever listens stops listening: what was asked for is then still paid.
        try {
          for await (const part of router.stream(call.request, until, options)) {
            if (part.tokensUsed !== undefined || part.billing !== undefined) came = { ...came, ...(part.tokensUsed === undefined ? {} : { tokensUsed: part.tokensUsed }), ...(part.billing === undefined ? {} : { billing: part.billing }) }
            yield part
          }
        } catch (x) { isFree = came === undefined && !wentOut(x); throw x } finally { ends(call.most, came, isFree) }
      },
    },
    begins: () => { used = NOTHING, last = undefined },
    used: () => used,
    told: () => (last?.messages ?? []).filter(({ role }) => role !== 'system').map(({ content }) => content).join('\n'),
    isOver: () => over,
    money,
  }
}
