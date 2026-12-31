// The mind of an AI in a role: what it is given at each turn, what it remembers, what it may do in one, and why a turn came to nothing.
import { expect, test } from 'bun:test'
import { knowledgeTools } from '../conversation/tools.ts'
import type { ChatRequest, ChatResponse, LLMProvider } from '../core/types/llm.ts'
import { LIMITS } from './limits.ts'
import { type MindGiven, assistantMind } from './mind.ts'

const took = { generationMs: 1, tokensUsed: { prompt: 1, completion: 1 } }, says = (content: string): ChatResponse => ({ content, ...took })
const looks = (id: string, more: object = {}): ChatResponse => ({ content: '', ...took, toolCalls: [{ id, function: { name: 'look', arguments: { session: 'hall-1', ...more } } }] })
const never = (): AbortSignal => new AbortController().signal
const begin = (chat: (request: ChatRequest, n: number) => Promise<ChatResponse>, { remembers = LIMITS.remembers, sends = LIMITS.sends, send = async () => ({ done: true, n: 1, time: 0 }) }: { readonly remembers?: number; readonly sends?: number; readonly send?: MindGiven['send'] } = {}) => {
  const asked: ChatRequest[] = [], sent: unknown[] = [], told: string[] = []
  const llm: LLMProvider = { models: async () => ['scripted'], chat: async request => { asked.push({ ...request, messages: [...request.messages] }); return await chat(request, asked.length) } }
  const mind = assistantMind(llm, 'scripted', { limits: { remembers, sends }, tell: words => void told.push(words) })({
    name: 'ada for one', for: 'one', session: 'hall-1', persona: 'You are in a hall.', send: async (message, until) => { sent.push(message); return await send(message, until) },
  })
  const given = (n: number): readonly string[] => asked[n]!.messages.map(({ role, content }) => `${role}: ${content}`)
  return { mind, asked, sent, told, given }
}

test('it is given where it is once, and who spoke; and remembers what it was told and what it said', async () => {
  const { mind, asked, given, sent } = begin(async (_, n) => (n === 1 ? looks('c1') : says(n === 2 ? ' I looked. ' : 'Nothing for me.')))
  expect(await mind.wake('person one', 'Look around.', never())).toEqual({ said: 'I looked.' })
  expect(await mind.wake('session', 'A line was written.', never())).toEqual({ said: 'Nothing for me.' })
  expect(asked.map(({ systemBlocks }) => systemBlocks?.map(({ text }) => text))).toEqual([['You are in a hall.'], ['You are in a hall.'], ['You are in a hall.']])
  expect(sent).toEqual([{ do: 'look', session: 'hall-1' }])
  expect(given(0)).toEqual(['user: [person one]: Look around.'])
  // What a tool gave is there for the turn it was asked in, and not again.
  expect(given(1)).toEqual(['user: [person one]: Look around.', 'assistant: ', 'tool: {"done":true,"n":1,"time":0}'])
  expect(given(2)).toEqual(['user: [person one]: Look around.', 'assistant: I looked.', 'user: [session]: A line was written.'])
})

test('it can do what its role may and no more: its tools are the four messages, each sent on its own way in, and one of the assistant is refused', async () => {
  const others = knowledgeTools().map(({ name }) => name)
  expect(others).toContain('product_search')
  const { mind, asked, sent, given } = begin(async (_, n) => (n > others.length ? says('I have no such tool.') : { content: '', ...took, toolCalls: [{ id: `c${n}`, function: { name: others[n - 1]!, arguments: { query: 'pump' } } }] }))
  expect(await mind.wake('person one', 'Look it up.', never())).toEqual({ said: 'I have no such tool.' })
  for (const { tools } of asked) expect(tools!.map(tool => tool.function.name)).toEqual(['look_at_definitions', 'start', 'look', 'request'])
  expect(given(others.length).filter(one => one.startsWith('tool: '))).toEqual(others.map(name => `tool: {"error":"There is no tool ${name}. There are: look_at_definitions, start, look, request."}`))
  expect(sent).toEqual([])
})

test('it is given the newest of what was said, whole texts, and what it was told last always', async () => {
  const { mind, given } = begin(async () => says('Yes, that is so.'), { remembers: 60 })
  for (const told of ['The first thing.', 'The second thing.', 'The third thing.']) await mind.wake('session', told, never())
  expect(given(2)).toEqual(['assistant: Yes, that is so.', 'user: [session]: The third thing.'])
  await mind.wake('session', 'x'.repeat(100), never())
  expect(given(3)).toEqual([`user: [session]: ${'x'.repeat(100)}`])
})

test('a turn ends by its messages, not by how often its model is asked: it can use them all, is refused one more, and says its last words', async () => {
  let sent = 0
  const { mind, asked } = begin(async ({ messages }) => (messages.at(-1)!.role === 'user' && messages.length > 1 ? says('That is all.') : looks(`c${messages.length}`)), {
    sends: 3, send: async () => ((sent += 1) > 3 ? { done: false, because: 'limit', why: 'You have sent 3 messages.', instead: 'End your turn now.' } : { done: true, n: sent, time: 0 }),
  })
  expect(await mind.wake('person one', 'Look, and look again.', never())).toEqual({ said: 'That is all.' })
  expect([asked.length, sent]).toEqual([5, 4])
})

test('why a turn came to nothing is told in words; the log has it in full, and no name of the person', async () => {
  const { mind, told } = begin(async (_, n) => { if (n === 1) throw new Error('upstream-7 said 503'); return says('  ') })
  const away = await mind.wake('person one', 'Look around.', never()), empty = await mind.wake('person one', 'And now?', never())
  expect([away.said, empty]).toEqual([undefined, { failed: 'the model said nothing; ask again' }])
  expect(away.failed).not.toContain('upstream-7')
  expect(told[0]).toStartWith('a turn of ada in hall-1 came to nothing: ')
  expect(told[0]).toEndWith('upstream-7 said 503')
  expect(told.join()).not.toContain('one')
})

test('a turn that is stopped, or whose mind is closed, ends at once with why, and what it was told is still known at the next', async () => {
  const { promise: asked, resolve } = Promise.withResolvers<void>(), stops = new AbortController()
  const { mind, given, told } = begin(async (_, n) => { if (n > 1) return says('Here I am.'); resolve(); return await new Promise<never>(() => undefined) })
  const turn = mind.wake('person one', 'Look around.', stops.signal)
  await asked
  stops.abort('it took longer than 120 seconds')
  expect(await turn).toEqual({ failed: 'it took longer than 120 seconds' })
  expect(await mind.wake('session', 'A line was written.', never())).toEqual({ said: 'Here I am.' })
  expect(given(1)).toEqual(['user: [person one]: Look around.', 'user: [session]: A line was written.'])
  expect(told).toEqual([])
  mind.close()
  expect(await mind.wake('session', 'Another.', never())).toEqual({ failed: 'it is over' })
})
