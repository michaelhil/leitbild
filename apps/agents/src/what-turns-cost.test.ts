// What a turn used is counted at the model's port, also where it fails; and written down, one line for each, with the sum of the day.
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { LLMProvider, StreamChunk } from './core/types/llm.ts'
import { type Turn, costsWrittenIn, countsUse } from './what-turns-cost.ts'

let folder: string
beforeAll(async () => { folder = await mkdtemp(join(tmpdir(), 'what-turns-cost-')) })
afterAll(() => rm(folder, { recursive: true, force: true }))

const request = { model: 'asked', messages: [] }, models = async (): Promise<string[]> => []
const turn: Turn = { by: 'conversation', name: 'abcd1234', session: 'hall-1', model: 'asked', calls: 2, in: 100, out: 10, cached: 50, written: 5, dollars: 0.01, reported: 2, seconds: 3.5 }
const linesOf = async (file: string): Promise<any[]> => (await readFile(file, 'utf8')).split('\n').filter(line => line !== '').map(line => JSON.parse(line))

test('what each call used and was billed is added up, for an answer whole and for one in parts, and taken once', async () => {
  const llm: LLMProvider = {
    models,
    chat: async () => ({ content: 'Yes.', generationMs: 1, model: 'another', tokensUsed: { prompt: 100, completion: 10, cacheRead: 60 }, billing: { costUsd: 0.1 } }),
    stream: async function* () { yield { delta: 'Y', done: false }; yield { delta: '', done: true, model: 'asked', tokensUsed: { prompt: 200, completion: 20, cacheCreation: 7 }, billing: { costUsd: 0.2 } } },
  }
  const counts = countsUse(llm, 'asked'), parts: StreamChunk[] = []
  expect((await counts.llm.chat(request)).content).toBe('Yes.')
  for await (const part of counts.llm.stream!(request)) parts.push(part)
  expect(parts.map(({ delta }) => delta)).toEqual(['Y', ''])
  expect(counts.taken()).toEqual({ model: 'another, asked', calls: 2, in: 300, out: 30, cached: 60, written: 7, dollars: 0.3, reported: 2 })
  expect(counts.taken()).toEqual({ model: 'asked', calls: 0, in: 0, out: 0, cached: 0, written: 0, dollars: 0, reported: 0 })
  // A model that answers whole only stays one.
  expect(countsUse({ models, chat: llm.chat }, 'asked').llm.stream).toBeUndefined()
})

test('a call that fails counts, with what it had used until then, and one nobody billed is not told as billed', async () => {
  const counts = countsUse({
    models, chat: async () => { throw new Error('away') },
    stream: async function* () { yield { delta: 'Y', done: false, tokensUsed: { prompt: 5, completion: 1 }, billing: { costUsd: 0.4 } }; throw new Error('cut off') },
  }, 'asked')
  await expect(counts.llm.chat(request)).rejects.toThrow('away')
  await expect((async () => { for await (const _part of counts.llm.stream!(request)) { /* it is read to its end */ } })()).rejects.toThrow('cut off')
  expect(counts.taken()).toEqual({ model: 'asked', calls: 2, in: 5, out: 1, cached: 0, written: 0, dollars: 0.4, reported: 1 })
})

test('each turn is one line, in its order, with the sum of the day in the log, and a program started anew goes on with that sum', async () => {
  const file = join(folder, 'deeper', 'cost.jsonl'), told: string[] = [], tell = (words: string): void => void told.push(words)
  let now = Date.parse('2026-12-29T23:00:00Z')
  const first = await costsWrittenIn(file, { now: () => now, tell })
  // What is not in the form is not written, whoever sends it.
  await Promise.all([first.wrote({ ...turn, words: 'what was said' } as Turn), first.wrote({ ...turn, by: 'in a role', name: 'ada', failed: 'the model did not answer', reported: 1 })])
  const lines = await linesOf(file)
  expect(lines).toEqual([{ at: '2026-12-29T23:00:00.000Z', ...turn }, { at: '2026-12-29T23:00:00.000Z', ...turn, by: 'in a role', name: 'ada', failed: 'the model did not answer', reported: 1 }])
  expect(Object.keys(lines[0])).toEqual(['at', 'by', 'name', 'session', 'model', 'calls', 'in', 'out', 'cached', 'written', 'dollars', 'reported', 'seconds'])
  expect(told.at(-1)).toBe('2026-12-29: 2 turns, 0.0200 dollars, as billed for 3 of 4 calls of a model')

  const again = await costsWrittenIn(file, { now: () => now, tell })
  expect(again.today()).toEqual({ day: '2026-12-29', turns: 2, calls: 4, reported: 3, dollars: 0.02 })
  await again.wrote(turn)
  expect(again.today()).toMatchObject({ turns: 3, dollars: 0.03 })
  now += 3_600_000
  expect(again.today()).toMatchObject({ day: '2026-12-30', turns: 0 })
  await again.wrote(turn)
  expect(again.today()).toMatchObject({ day: '2026-12-30', turns: 1, dollars: 0.01 })
})

test('half a line from a hard end is left as it is, and the next turn has a line of its own', async () => {
  const file = join(folder, 'half.jsonl'), told: string[] = [], now = (): number => Date.parse('2026-12-29T10:00:00Z')
  await Bun.write(file, `${JSON.stringify({ at: '2026-12-29T09:00:00.000Z', ...turn })}\n{"at":"2026-12-29T09:3`)
  const costs = await costsWrittenIn(file, { now, tell: words => void told.push(words) })
  expect([costs.today().turns, told]).toEqual([1, [expect.stringContaining('1 lines of')]])
  await costs.wrote(turn)
  const all = (await readFile(file, 'utf8')).split('\n')
  expect([all.length, JSON.parse(all[2]!)]).toMatchObject([4, turn])
})

test('a disk that fails is told in the log, stops nobody, and the sum goes on', async () => {
  // A folder stands where the file should be.
  const file = join(folder, 'no file'), told: string[] = []
  await mkdir(file)
  const costs = await costsWrittenIn(file, { tell: words => void told.push(words) })
  await costs.wrote(turn)
  expect(told).toMatchObject([expect.stringContaining('could not be read'), expect.stringContaining('was not written down'), expect.stringContaining('1 turns, 0.0100 dollars')])
  expect(costs.today()).toMatchObject({ turns: 1, dollars: 0.01 })
})
