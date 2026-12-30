import { afterEach, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ChatRequest, ChatResponse, StreamChunk } from '../../apps/agents/src/core/types/llm.ts'
import { createCloudProviderError } from '../../apps/agents/src/llm/errors.ts'
import type { ProviderRouter } from '../../apps/agents/src/llm/router.ts'
import { CALLS_A_QUESTION, type Counter, LIMIT, MOST_OUT, countsMoney, moneyIn, reckoned, tokensAtMost } from './counter.ts'

const folders: string[] = []
afterEach(() => { for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true }) })
const newFile = (): string => { const folder = mkdtempSync(join(tmpdir(), 'trial-money-')); folders.push(folder); return join(folder, 'money.json') }

const REQUEST: ChatRequest = { model: 'm', messages: [{ role: 'user', content: 'How much?' }] }
const MOST = reckoned(tokensAtMost(REQUEST), MOST_OUT)
type Came = Partial<ChatResponse> | Error
/** A router that gives these answers, one for each call, and keeps what it was asked. */
const routerOf = (...gives: readonly Came[]) => {
  const asked: ChatRequest[] = [], next = (request: ChatRequest): ChatResponse => {
    const one = gives[Math.min(asked.length, gives.length - 1)]!
    asked.push(request)
    if (one instanceof Error) throw one
    return { content: 'it is', generationMs: 1, tokensUsed: { prompt: 0, completion: 0 }, ...one }
  }
  const router = {
    chat: async (request: ChatRequest) => next(request),
    stream: async function* (request: ChatRequest): AsyncIterable<StreamChunk> { const { content, tokensUsed, billing } = next(request); yield { delta: content, done: false }; yield { delta: '', done: true, tokensUsed, ...(billing === undefined ? {} : { billing }) } },
  } as unknown as ProviderRouter
  return { router, asked }
}
const billed = (costUsd: number): Came => ({ tokensUsed: { prompt: 1000, completion: 100 }, billing: { costUsd } })
const counts = (router: ProviderRouter, more: Partial<Parameters<typeof countsMoney>[1]> = {}): Counter => countsMoney(router, { file: newFile(), by: 'a script', tell: () => undefined, ...more })

test('adds what the provider billed, of a chat and of a stream', async () => {
  const { router, asked } = routerOf(billed(0.02), billed(0.03)), counter = counts(router)
  await counter.router.chat(REQUEST)
  for await (const _ of counter.router.stream(REQUEST));
  expect(counter.money()).toMatchObject({ calls: 2, underWay: 0, reckoned: 0 })
  expect(counter.money().spent).toBeCloseTo(0.05, 10)
  expect(counter.used()).toMatchObject({ calls: 2, in: 2000, out: 200, reckoned: 0 })
  // Without a highest length of the answer there is no highest price.
  expect(asked.map(({ maxTokens }) => maxTokens)).toEqual([MOST_OUT, MOST_OUT])
})

test('where the price is missing it takes the tokens at the dearest price, and says so', async () => {
  const told: string[] = [], { router } = routerOf({ tokensUsed: { prompt: 1000, completion: 100 } }), counter = counts(router, { tell: words => void told.push(words) })
  await counter.router.chat(REQUEST)
  expect(counter.money().spent).toBeCloseTo((1000 * 5 + 100 * 20) / 1e6, 10)
  expect([counter.money().reckoned, counter.used().reckoned, told.length]).toEqual([1, 1, 1])
})

test('where neither the price nor the tokens are told it takes the most the call could cost', async () => {
  const { router } = routerOf({}), counter = counts(router)
  await counter.router.chat(REQUEST)
  expect(counter.money().spent).toBeCloseTo(MOST, 10)
})

test('refuses a call before it would pass the limit, and every one after it', async () => {
  const { router, asked } = routerOf(billed(0.1)), counter = counts(router, { limit: 0.2 + MOST - 1e-6 })
  await counter.router.chat(REQUEST)
  await counter.router.chat(REQUEST)
  // 0.2 are spent, and the third could go over by a millionth.
  await expect(counter.router.chat(REQUEST)).rejects.toThrow('the money')
  await expect((async () => { for await (const _ of counter.router.stream(REQUEST)); })()).rejects.toThrow('the money')
  expect(asked.length).toBe(2)
  expect(counter.isOver()).toContain('the money')
  expect(counter.money().spent).toBeCloseTo(0.2, 10)
})

test('with prices missing it refuses earlier, and never passes the limit', async () => {
  const { router, asked } = routerOf({}), limit = MOST * 3.5, counter = counts(router, { limit })
  for (let i = 0; i < 3; i += 1) await counter.router.chat(REQUEST)
  await expect(counter.router.chat(REQUEST)).rejects.toThrow('the money')
  expect([asked.length, counter.money().spent <= limit]).toEqual([3, true])
})

test('a longer request could cost more, and is refused where a short one is not', async () => {
  const long: ChatRequest = { ...REQUEST, messages: [{ role: 'user', content: 'x'.repeat(200_000) }] }, { router } = routerOf(billed(0.01)), counter = counts(router, { limit: MOST + 0.1 })
  await counter.router.chat(REQUEST)
  await expect(counter.router.chat(long)).rejects.toThrow('the money')
  expect(tokensAtMost(long)).toBeGreaterThan(100_000)
})

test('the next start counts on from what was spent, and from what was under way when the last one ended hard', async () => {
  const file = newFile(), first = counts(routerOf(billed(0.4)).router, { file })
  await first.router.chat(REQUEST)
  const again = counts(routerOf(billed(0.1)).router, { file })
  expect(again.money().spent).toBeCloseTo(0.4, 10)
  await again.router.chat(REQUEST)
  expect(moneyIn(file)).toMatchObject({ calls: 2, underWay: 0 })
  expect(moneyIn(file)!.spent).toBeCloseTo(0.5, 10)
  writeFileSync(file, JSON.stringify({ ...moneyIn(file)!, underWay: 0.3 }))
  const { router, asked } = routerOf(billed(0.1)), third = counts(router, { file, limit: 0.8 + MOST / 2 })
  expect(third.money().spent).toBeCloseTo(0.8, 10)
  await expect(third.router.chat(REQUEST)).rejects.toThrow('the money')
  expect(asked.length).toBe(0)
})

test('what a call may cost is on the disk before the call goes out', async () => {
  const file = newFile()
  let then: string | undefined
  const router = { chat: async () => { then = readFileSync(file, 'utf8'); return { content: 'it is', generationMs: 1, tokensUsed: { prompt: 1, completion: 1 }, billing: { costUsd: 0.01 } } } } as unknown as ProviderRouter
  await counts(router, { file }).router.chat(REQUEST)
  expect(JSON.parse(then!).underWay).toBeCloseTo(MOST, 10)
})

test('a call that failed on the way counts at its most, and one that the provider refused counts nothing', async () => {
  const broken = counts(routerOf(new Error('fetch failed')).router), refused = counts(routerOf(createCloudProviderError({ code: 'rate_limit', provider: 'p', status: 429, message: 'too many' })).router)
  await expect(broken.router.chat(REQUEST)).rejects.toThrow('fetch failed')
  await expect(refused.router.chat(REQUEST)).rejects.toThrow('too many')
  expect(broken.money().spent).toBeCloseTo(MOST, 10)
  expect(refused.money().spent).toBe(0)
})

test('a stream that nobody listens to any more is paid all the same', async () => {
  const counter = counts(routerOf(billed(0.02)).router)
  for await (const _ of counter.router.stream(REQUEST)) break
  expect(counter.money().spent).toBeCloseTo(MOST, 10)
  expect(counter.money().underWay).toBe(0)
})

test('no more than so many calls for one question; the next one has its own', async () => {
  const counter = counts(routerOf(billed(0)).router)
  for (let i = 0; i < CALLS_A_QUESTION; i += 1) await counter.router.chat(REQUEST)
  await expect(counter.router.chat(REQUEST)).rejects.toThrow(`${CALLS_A_QUESTION} times`)
  expect(counter.isOver()).toBeUndefined()
  counter.begins()
  await counter.router.chat(REQUEST)
  expect(counter.used().calls).toBe(1)
})

test('nothing goes out once it is told to stop', async () => {
  const { router, asked } = routerOf(billed(0)), counter = counts(router, { stops: () => 'stopped by the file' })
  await expect(counter.router.chat(REQUEST)).rejects.toThrow('stopped by the file')
  expect(asked.length).toBe(0)
})

test('the limit can be set lower and not higher, and a folder of a script is none of the real model', () => {
  const { router } = routerOf({}), file = newFile()
  expect(LIMIT).toBe(10)
  for (const limit of [LIMIT + 0.01, 0, -1, Number.NaN]) expect(() => counts(router, { limit })).toThrow('limit')
  counts(router, { file })
  expect(() => counts(router, { file, by: 'the real model' })).toThrow('another folder')
})
