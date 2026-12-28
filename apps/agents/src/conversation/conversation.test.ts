// A conversation with the assistant outside of any session: begun, gone on with, found again, ended; what it may do in a session the
// person names; and what the whole is held to. The model follows a script, and the session is held here in memory.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { type Answer, type Definition, type Proven, definitionsInMemory, no, startSession } from '@leitbild/scenario'
import type { ChatRequest, LLMProvider } from '../core/types/llm.ts'
import type { Tool } from '../core/types/tool.ts'
import type { Way } from '../in-a-role/way.ts'
import { createAsking } from './asking.ts'
import { createConversations, titleOf } from './conversations.ts'
import type { Told } from './form.ts'
import { keptIn } from './kept.ts'
import { LIMITS, type Limits } from './limits.ts'
import { knowledgeTools } from './tools.ts'
import { conversationsBy } from './switched-on.ts'

const definition = (name: string, more: object): Definition => ({ form: 'definition/1', name, means: 'For a test.', ...more })
const hall = [
  definition('try/lamp', { parameters: { bright: { is: 40, means: 'how bright it is' } } }),
  definition('try/clerk', { role: { for: ['ai'], sees: ['lamp'], requests: ['lamp'], changes: ['lamp'], 'at most': 1 } }),
  definition('try/desk', { role: { for: ['person'], sees: ['.'], requests: ['.'], changes: ['.'] } }),
  definition('try/hall', { contains: { lamp: { of: 'try/lamp' }, clerk: { of: 'try/clerk' }, desk: { of: 'try/desk' } } }),
]
const asAgent = (who: Proven) => (who.sort === 'ai' ? { agent: `ai ${who.name}`, for: who.for } : `person ${who.name}`)
let folder: string
beforeAll(async () => { folder = await mkdtemp(join(tmpdir(), 'conversation-')) })
afterAll(() => rm(folder, { recursive: true, force: true }))

type Step = string | { readonly tool: string; readonly sent: Record<string, unknown> }
/** A model that asks for a tool or says a text at each step; `never` leaves it without an answer until it is stopped. */
const scripted = (steps: readonly (Step | 'never')[]): { readonly llm: LLMProvider; readonly asked: ChatRequest[] } => {
  const asked: ChatRequest[] = []
  return { asked, llm: {
    models: async () => ['scripted'],
    chat: async request => {
      asked.push({ ...request, messages: [...request.messages] })
      const step = steps[asked.length - 1] ?? 'Nothing more.', took = { generationMs: 1, tokensUsed: { prompt: 1, completion: 1 } }
      if (step === 'never') return new Promise(() => undefined)
      return typeof step === 'string' ? { content: step, ...took } : { content: '', ...took, toolCalls: [{ id: `c${asked.length}`, function: { name: step.tool, arguments: step.sent } }] }
    },
  } }
}
const reads: Tool = { name: 'product_read', description: 'Reads.', parameters: { type: 'object' }, execute: async ({ path }) => ({ success: true, data: { path, content: 'A ferry sails.' } }) }

const begin = async (steps: readonly (Step | 'never')[], limits: Partial<Limits> = {}, home = crypto.randomUUID()) => {
  const started = await startSession({ name: 'hall-1', scenario: 'try/hall', by: 'person one', definitions: definitionsInMemory(hall) })
  if (started.session === undefined) throw new Error(JSON.stringify(started))
  const { session } = started, model = scripted(steps), clock = { now: Date.parse('2026-12-28T08:00:00Z') }, letIn: string[] = []
  const wayOf = (who: Proven): Way => ({
    open: () => { throw new Error('no look is held open') },
    send: async message => {
      const sent = message as { readonly do: string; readonly session?: string }, listed = session.listed(asAgent(who))
      return sent.do === 'look' && sent.session === undefined ? { done: true, seen: listed === undefined ? [] : [listed] } as unknown as Answer : session.send(asAgent(who), message)
    },
  })
  const make = (llm: LLMProvider) => createConversations({
    kept: keptIn(join(folder, home), () => undefined), asked: { llm, model: 'scripted' }, limits: { ...LIMITS, ...limits }, tools: [reads], now: () => clock.now, tell: words => { throw new Error(words) },
    // In place of a proof: the name of the person.
    letIn: async (name, person) => { letIn.push(name); const who = { name: `${name} for ${person}`, sort: 'ai', for: person } as const; return { who, way: wayOf(who), until: 1 } },
    wayOf: person => wayOf({ name: person, sort: 'person' }),
  })
  const conversations = make(model.llm)
  const say = async (words: string, name?: string, inSession?: string, person = 'one'): Promise<Told> => { const told = await conversations.say({ name: person, proof: person }, words, name, inSession); if ('done' in told) throw new Error(told.why); return told }
  /** The conversation once the assistant has answered: only turns of the program pass, no time. */
  const answered = async (name: string): Promise<Told> => {
    for (;;) { const told = await conversations.one('one', name); if ('done' in told) throw new Error(told.why); if (told.is !== 'answering') return told; await new Promise(done => setImmediate(done)) }
  }
  return { ...model, session, conversations, make, clock, letIn, say, answered }
}
const one = { name: 'one', proof: 'one' }

test('a conversation is begun, answered from what was read, gone on with, found again by its person alone, and ended', async () => {
  const { conversations, say, answered, asked, make, llm } = await begin([{ tool: 'product_read', sent: { path: 'knowledge/ferry.md' } }, 'It sails by itself.', 'To Moss.'])
  const begun = await say('What does the ferry do?')
  expect(begun).toMatchObject({ title: 'What does the ferry do?', is: 'answering', n: 1, said: [{ n: 1, by: 'person' }] })
  const { name } = begun
  expect((await answered(name)).said[1]).toMatchObject({ n: 2, by: 'assistant', words: 'It sails by itself.', read: ['knowledge/ferry.md'] })
  // With no session named, no tool of a session is there.
  expect(asked[0]!.tools!.map(tool => tool.function.name)).toEqual(['product_read'])
  expect(asked[1]!.messages.at(-1)).toMatchObject({ role: 'tool', content: expect.stringContaining('A ferry sails.') })

  // A program started anew finds it, and the model is given what was said.
  const again = make(llm)
  expect(await again.all('one')).toMatchObject([{ name, is: 'waiting', n: 2 }])
  await say('Where to?', name)
  await answered(name)
  expect(asked[2]!.messages.map(({ content }) => content)).toEqual(['What does the ferry do?', 'It sails by itself.', 'Where to?'])
  expect(await conversations.one('one', name, 3)).toMatchObject({ n: 4, said: [{ n: 4, words: 'To Moss.' }] })

  expect([await conversations.all('two'), await conversations.one('two', name), await conversations.say({ name: 'two', proof: 'two' }, 'Hello', name), await conversations.end({ name: 'two', proof: 'two' }, name)])
    .toMatchObject([[], { because: 'name' }, { because: 'name' }, { because: 'name' }])
  expect(await conversations.end(one, name)).toBeUndefined()
  expect([await conversations.all('one'), await again.one('one', name)]).toMatchObject([[], { because: 'name' }])
})

test('in the session the person names it looks and requests in a role, is held to that session, and is out of its role after the turn', async () => {
  const step = (sent: object): Step => ({ tool: 'request', sent: { session: 'hall-1', ...sent } })
  const { session, say, answered, asked, letIn, conversations } = await begin([
    step({ component: '/clerk', action: 'take' }), step({ from: '/clerk', component: '/lamp', action: 'set', with: { parameters: { bright: 70 } } }),
    { tool: 'look', sent: { session: 'hall-2' } }, step({ from: '/clerk', component: '/desk', action: 'set', with: {} }), 'The lamp is at 70.', 'No.',
  ])
  await session.request('person one', { component: '/desk', action: 'take' })
  const { name } = await say('Set the lamp to 70.', undefined, 'hall-1'), { said } = await answered(name)
  expect(letIn).toEqual([`assistant ${name}`])
  expect(said[0]).toMatchObject({ session: 'hall-1' })
  expect(said[1]).toMatchObject({ words: 'The lamp is at 70.', requested: [{ component: '/clerk', action: 'take', done: true }, { component: '/lamp', action: 'set', done: true }, { component: '/desk', done: false, why: expect.any(String) }] })
  expect(asked[0]!.tools!.map(tool => tool.function.name)).toEqual(['product_read', 'look_at_definitions', 'look', 'request'])
  expect(asked[3]!.messages.at(-1)!.content).toContain('the session hall-1 only')
  expect(await session.look('person one', { from: '/desk', component: '/lamp' })).toMatchObject({ seen: { parameters: { bright: 70 } } })
  expect(session.listed(`ai assistant ${name} for one`)).toBeUndefined()
  // The leave was for one turn; and whoever is not in the session cannot give it.
  await say('And now?', name)
  await answered(name)
  expect(asked[5]!.tools!.map(tool => tool.function.name)).toEqual(['product_read'])
  expect(await conversations.say({ name: 'two', proof: 'two' }, 'Set the lamp', undefined, 'hall-1')).toMatchObject({ done: false, because: 'role' })
})

test('a turn that was cut off says so, and a role from it is left with the next word or with the end', async () => {
  const take = { tool: 'request', sent: { session: 'hall-1', component: '/clerk', action: 'take' } }, { session, say, answered, conversations, make } = await begin([take, 'never', take, 'never'])
  const has = (name: string) => session.listed(`ai assistant ${name} for one`)?.roles, taken = async (name: string): Promise<void> => { while (has(name) === undefined) await new Promise(done => setImmediate(done)) }
  const { name } = await say('Watch the lamp.', undefined, 'hall-1')
  await taken(name)
  expect(await conversations.say(one, 'And?', name)).toMatchObject({ done: false, because: 'limit' })
  // Another program finds the words with no answer: as after a hard end.
  const { llm, asked } = scripted(['It shines.']), again = make(llm)
  expect(await again.all('one')).toMatchObject([{ is: 'unanswered' }])
  await again.say(one, 'How is it now?', name, 'hall-1')
  while ((await again.all('one'))[0]!.is === 'answering') await new Promise(done => setImmediate(done))
  expect([has(name), asked.length]).toEqual([undefined, 1])
  // Stopped with care, it is out and says why; ended, nothing of it is there.
  await conversations.stop()
  expect((await answered(name)).said.at(-1)).toMatchObject({ by: 'assistant', words: '', failed: 'the program was stopped' })
  expect(await conversations.say(one, 'Hello?')).toMatchObject({ because: 'server' })
})

test('ended while it answers, the turn stops, its role is free and nothing is kept', async () => {
  const { session, say, conversations } = await begin([{ tool: 'request', sent: { session: 'hall-1', component: '/clerk', action: 'take' } }, 'never'])
  const { name } = await say('Watch the lamp.', undefined, 'hall-1')
  while (session.listed(`ai assistant ${name} for one`) === undefined) await new Promise(done => setImmediate(done))
  expect(await conversations.end(one, name)).toBeUndefined()
  expect([session.listed(`ai assistant ${name} for one`), await conversations.all('one')]).toEqual([undefined, []])
})

test('the totals are of everybody together: how many at once, how many in an hour, how often the model in a turn', async () => {
  const { conversations, say, answered, clock, asked } = await begin(['never', { tool: 'product_read', sent: { path: 'a' } }, { tool: 'product_read', sent: { path: 'b' } }, 'Done.', 'Yes.'], { atOnce: 1, turns: 2, asks: 3 })
  const first = await say('One', undefined, undefined, 'two')
  expect(await conversations.say(one, 'Two')).toMatchObject({ because: 'limit', why: expect.stringContaining('at once') })
  await conversations.end({ name: 'two', proof: 'two' }, first.name)
  const { name } = await say('Three')
  expect((await answered(name)).said[1]).toMatchObject({ words: 'Done.' })
  // The last time the model is asked in a turn, it is told so.
  expect(asked[3]!.messages.at(-1)!.content).toStartWith('This was the last use of a tool')
  expect(await conversations.say(one, 'Four', name)).toMatchObject({ because: 'limit', instead: 'Say it again in 60 minutes.' })
  clock.now += 3_600_001
  await say('Four', name)
  expect((await answered(name)).said.at(-1)).toMatchObject({ words: 'Yes.' })
})

test('the address answers a person with a proof, in the form it says', async () => {
  const { conversations, answered } = await begin(['Hello.'])
  const asks = async (method: string, sent?: object, query = '', who: Proven | 'nobody' = { name: 'one', sort: 'person' }): Promise<readonly [number, any]> => {
    const back = await createAsking({ conversations, whoIs: async () => (who === 'nobody' ? no('agent', 'No proof.', 'Be let in.') : who), tell: () => undefined })(new Request(`http://here/conversations${query}`, {
      method, headers: { authorization: 'Bearer one' }, ...(sent === undefined ? {} : { body: JSON.stringify(sent) }) }))
    return [back!.status, await back!.json()]
  }
  expect((await asks('GET', undefined, '', 'nobody'))[0]).toBe(401)
  expect((await asks('POST', { words: 'Hi' }, '', { name: 'eve for one', sort: 'ai', for: 'one' }))[0]).toBe(403)
  expect([(await asks('POST', { words: ' ' }))[0], (await asks('POST', { words: 'Hi', more: 'x' }))[0], (await asks('GET', undefined, '?name=x&since=y'))[0], (await asks('PUT', {}))[0]]).toEqual([400, 400, 400, 405])
  const [, { conversation: { name } }] = await asks('POST', { words: 'Hi' })
  await answered(name)
  expect(await asks('GET')).toMatchObject([200, { done: true, conversations: [{ name, title: 'Hi', is: 'waiting', n: 2 }] }])
  expect(await asks('GET', undefined, `?name=${name}&since=1`)).toMatchObject([200, { done: true, conversation: { said: [{ words: 'Hello.' }] } }])
  expect((await asks('GET', undefined, '?name=../../x'))[0]).toBe(409)
  expect(await asks('DELETE', { name })).toEqual([200, { done: true }])
})

test('it is off unless the environment switches it on, and its tools are those of the wiki and the source', async () => {
  const given = {} as never, all = { LETTING_IN_CHECKING_KEY: 'x', SESSION_SERVER: 'http://127.0.0.1:1', ASK_THE_ASSISTANT: 'yes' }
  for (const name of Object.keys(all)) expect(await conversationsBy({ ...all, [name]: undefined }, given)).toBeUndefined()
  expect(await conversationsBy({ ...all, ASK_THE_ASSISTANT: '1' }, given)).toBeUndefined()
  expect(knowledgeTools().map(({ name }) => name)).toEqual(['product_search', 'product_read', 'sample_changes', 'get_time'])
  expect(titleOf(`${'word '.repeat(30)}`)).toBe(`${'word '.repeat(15).trimEnd()}…`)
})
