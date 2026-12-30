// A conversation with the assistant: begun, gone on with, found again, ended; what it may do beside a session, from the one place the session
// has for it; what a person is told where no answer came; what each turn cost; and what the whole is held to. The model follows a script, and the session is held here in memory.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { type Answer, type Data, type Definition, type EngineCode, type Proven, definitionsInMemory, no, startSession } from '@leitbild/scenario'
import type { ChatRequest, LLMProvider } from '../core/types/llm.ts'
import type { Tool } from '../core/types/tool.ts'
import type { Way } from '../in-a-role/way.ts'
import { createCloudProviderError } from '../llm/errors.ts'
import type { Turn } from '../what-turns-cost.ts'
import { createAsking } from './asking.ts'
import { createConversations, titleOf } from './conversations.ts'
import type { Told } from './form.ts'
import { keptIn } from './kept.ts'
import { LIMITS, type Limits } from './limits.ts'
import { knowledgeTools, withoutWhatComes } from './tools.ts'
import { conversationsBy } from './switched-on.ts'

const definition = (name: string, more: object): Definition => ({ form: 'definition/1', name, means: 'For a test.', ...more })
const place = { of: 'people/assistant', role: { sees: ['lamp', 'meter'], requests: ['meter'] } }
const hall = [
  definition('try/lamp', { parameters: { bright: { is: 40, unit: '%', means: 'how bright it is' } }, actions: { shine: { means: 'It shines.' } }, variables: { shines: { is: false, means: 'whether it shines' } }, engine: { code: 'lamp', moves: [] } }),
  definition('try/meter', { actions: { measure: { means: 'It tells how bright the hall is.', tells: { sort: 'data', means: 'how bright' } } }, engine: { code: 'meter', moves: [] } }),
  definition('try/desk', { role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'], changes: ['.'] } }),
  definition('people/assistant', { role: { for: ['ai'], sees: ['.'], requests: [], changes: [], 'when left': { it: 'let go', after: 30 } } }),
  definition('grid/line', { variables: { called: { is: '', means: 'What it is called.' }, loading: { is: 0, unit: '%', means: 'How far it is loaded.' } } }),
  definition('grid/all', { contains: Object.fromEntries([['l1', 'Svartisen–Rana', 81], ['l2', 'Rana–Ørtfjell', 12], ['l3', 'Røssåga–Trofors', 40], ...Array.from({ length: 14 }, (_, i) => [`l${i + 4}`, `Rana–Place ${i}`, 1]), ['g1', 'Rana', 7]].map(([name, called, loading]) => [name!, { of: 'grid/line', variables: { called, loading } }])) }),
  definition('try/grid', { session: { speed: 0 }, contains: { grid: { of: 'grid/all' }, desk: { of: 'try/desk' }, helper: { of: 'people/assistant', role: { sees: ['grid'], requests: [] } } } }),
  definition('try/hall', { session: { speed: 0, date: '2026-07-12T04:00:00+02:00' }, contains: { lamp: { of: 'try/lamp' }, meter: { of: 'try/meter' }, desk: { of: 'try/desk' }, helper: place } }),
  // Where steps wait for a person's yes: as World's definitions name it.
  definition('people/proposals', { contains: { box: { of: 'people/proposals/box' }, cards: { of: 'people/proposals/cards' } }, engine: { code: 'proposals', moves: ['people/proposals/box', 'people/proposals/cards'] } }),
  definition('people/proposals/box', { actions: { propose: { means: 'Puts a card.', with: { title: { sort: 'text', means: 'the step' }, component: { sort: 'name', means: 'of what' }, action: { sort: 'text', means: 'which action' }, with: { sort: 'data', is: {}, means: 'what is sent' }, why: { sort: 'text', means: 'why' } } } } }),
  definition('people/proposals/cards', { variables: { cards: { sort: 'data', is: { list: [] }, means: 'the cards' } }, actions: { yes: { means: 'It is done.', with: { card: { sort: 'number', means: 'which' } } } } }),
  // Its name says nothing of it.
  definition('try/card hall', { session: { speed: 0 }, contains: { lamp: { of: 'try/lamp' }, tray: { of: 'people/proposals' }, desk: { of: 'try/desk' }, helper: { of: 'people/assistant', role: { sees: ['lamp', 'tray'], requests: ['tray/box'] } } } }),
  // Its name says it, and it is another.
  definition('try/named so', { session: { speed: 0 }, contains: { proposals: { of: 'try/lamp' }, desk: { of: 'try/desk' }, helper: { of: 'people/assistant', role: { sees: ['proposals'], requests: [] } } } }),
  // Named so, and for an AI: but it is not the place.
  definition('try/bare hall', { contains: { lamp: { of: 'try/lamp' }, desk: { of: 'try/desk' }, assistant: { of: 'try/desk' } } }),
]
const code: Record<string, EngineCode> = {
  lamp: () => ({ compute: () => ({}), carryOut: ({ component }) => ({ done: true, variables: { [component]: { shines: true } } }) }),
  meter: () => ({ compute: () => ({}), carryOut: () => ({ done: true, tells: { bright: 40 } }) }),
  // It takes every card but the one without a reason.
  proposals: () => ({ compute: () => ({}), carryOut: ({ component, action, with: sent }, read) => {
    // After a yes the step is refused, as where the session is not so any more.
    if (action === 'yes') { const { list } = read.component(component)!.variables.cards as { readonly list: readonly Data[] }; return { done: true, variables: { [component]: { cards: { list: list.map(card => ({ ...card as object, is: 'refused', answer: 'the fuse is out' })) } } } } }
    if (sent.why === '') return { done: false, why: 'it says no reason' }
    const cards = component.replace(/box$/, 'cards'), { list } = read.component(cards)!.variables.cards as { readonly list: readonly Data[] }
    return { done: true, variables: { [cards]: { cards: { list: [...list, { number: 1_767_000_000_000 + list.length, ...sent, is: 'waits' }] } } } }
  } }),
}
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

/** `told`: what the program tells in its log; left out, it is to tell nothing. */
const begin = async (steps: readonly (Step | 'never')[], limits: Partial<Limits> = {}, { scenario = 'try/hall', told }: { readonly scenario?: string; readonly told?: string[] } = {}) => {
  const definitions = definitionsInMemory(hall), started = await startSession({ name: 'hall-1', scenario, by: 'person one', definitions, code }), home = crypto.randomUUID()
  if (started.session === undefined) throw new Error(JSON.stringify(started))
  const { session } = started, model = scripted(steps), clock = { now: Date.parse('2026-12-28T08:00:00Z') }, letIn: string[] = [], turns: Turn[] = []
  const wayOf = (who: Proven): Way => ({
    open: () => { throw new Error('no look is held open') },
    send: async message => {
      const sent = message as { readonly do: string; readonly session?: string; readonly name?: string }, listed = session.listed(asAgent(who))
      // Definitions are the server's, and no session tells them.
      if (sent.do === 'look at definitions') { const found = await definitions.read((await definitions.find(sent.name!))!); return { done: true, seen: found } as unknown as Answer }
      return sent.do === 'look' && sent.session === undefined ? { done: true, seen: listed === undefined ? [] : [listed] } as unknown as Answer : session.send(asAgent(who), message)
    },
  })
  const make = (llm: LLMProvider) => createConversations({
    kept: keptIn(join(folder, home), () => undefined), asked: { llm, model: 'scripted' }, limits: { ...LIMITS, ...limits }, tools: [reads], now: () => clock.now, cost: async turn => void turns.push(turn),
    tell: words => { if (told === undefined) throw new Error(words); told.push(words) },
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
  return { ...model, session, conversations, make, clock, letIn, turns, say, answered }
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

test('beside a session the program takes the place for it: it looks and may ask for what only tells, and everything else is refused', async () => {
  const { session, say, answered, asked, letIn, conversations } = await begin([
    { tool: 'look', sent: { component: '/lamp' } }, { tool: 'request', sent: { component: '/lamp', action: 'shine' } }, { tool: 'request', sent: { component: '/desk', action: 'take' } },
    { tool: 'look', sent: { session: 'hall-2' } }, { tool: 'look', sent: { from: '/desk' } }, { tool: 'request', sent: { component: '/meter', action: 'measure' } }, 'The lamp is at 40 %.', 'Still 40 %.',
  ])
  await session.request('person one', { component: '/desk', action: 'take' })
  const begun = await say('How bright is it?', undefined, 'hall-1'), { name } = begun, { said } = await answered(name), given = (i: number): string => asked[i]!.messages.at(-1)!.content
  expect([begun.session, letIn]).toEqual(['hall-1', [`assistant ${name}`]])
  expect(said[1]).toMatchObject({ words: 'The lamp is at 40 %.', requested: [
    { session: 'hall-1', component: '/lamp', action: 'shine', done: false, why: expect.any(String) }, { component: '/desk', action: 'take', done: false }, { component: '/meter', action: 'measure', done: true },
  ] })
  // No message of the model says a session or a role, and there is no tool that starts one.
  const tools = asked[0]!.tools!.map(tool => tool.function)
  expect(tools.map(tool => tool.name)).toEqual(['product_read', 'look_at_definitions', 'look', 'request', 'find_called'])
  for (const { parameters } of tools.slice(1)) expect(Object.keys((parameters as { readonly properties: object }).properties)).not.toEqual(expect.arrayContaining([expect.stringMatching(/^(session|from)$/)]))
  // It is told where it is, from its first word on, and with each answer the time as the person sees it.
  const told = asked[0]!.systemBlocks![0]!.text
  for (const words of ['the session is `hall-1`', 'in the role `/helper`', '- /lamp (try/lamp', '- /meter (try/meter', 'showed 04:00:00']) expect(told.toLowerCase()).toContain(words.toLowerCase())
  expect(asked[0]!.messages.map(({ content }) => content)).toEqual(['How bright is it?'])
  expect(JSON.parse(given(1))).toMatchObject({ done: true, clock: '04:00:00', seen: { parameters: { bright: 40 } } })
  expect(given(3)).toContain('takes and leaves no role')
  expect([given(4), given(5)]).toEqual([expect.stringContaining('nowhere else'), expect.stringContaining('nowhere else')])
  expect(JSON.parse(given(6))).toMatchObject({ done: true, tells: { bright: 40 } })
  // Nothing has changed, and it is out again.
  expect(await session.look('person one', { from: '/desk', component: '/lamp' })).toMatchObject({ seen: { variables: { shines: false } } })
  expect(await session.look('person one', { from: '/desk', component: '/desk' })).toMatchObject({ seen: { role: { 'taken by': ['person one'] } } })
  expect(session.listed(`ai assistant ${name} for one`)).toBeUndefined()

  // It belongs to that session: with no other word, and with no session, it does not go on.
  expect(await conversations.all('one')).toMatchObject([{ name, session: 'hall-1' }])
  expect([await conversations.say(one, 'And now?', name), await conversations.say(one, 'And now?', name, 'hall-2')]).toMatchObject([{ because: 'name', why: expect.stringContaining('hall-1') }, { because: 'name' }])
  await say('And now?', name, 'hall-1')
  expect((await answered(name)).said.at(-1)).toMatchObject({ words: 'Still 40 %.' })
  // Whoever is not in the session has no assistant in it.
  expect(await conversations.say({ name: 'two', proof: 'two' }, 'How bright is it?', undefined, 'hall-1')).toMatchObject({ done: false, because: 'role' })
})

test('where the session has a component for cards, found by its definition, it may put one in a turn: nothing else has happened, and it says no yes', async () => {
  const card = (title: string, why = 'It is dark.') => ({ tool: 'request', sent: { component: '/tray/box', action: 'propose', with: { title, component: '/lamp', action: 'shine', why } } })
  const { session, say, answered, asked } = await begin([
    card('Light it', ''), { ...card('Try'), sent: { ...card('Try').sent, tried: true } }, card('Light the lamp'), card('Light it again'), { tool: 'request', sent: { component: '/tray/cards', action: 'yes', with: { card: 1_767_000_000_000 } } }, { tool: 'request', sent: { component: '/lamp', action: 'shine' } }, 'A card waits for your yes.',
    card('Light the lamp now'), { tool: 'request', sent: { component: '/tray/box', action: 'propose', with: { title: 'Measure', component: '/tray', action: 'measure', with: { again: true }, why: 'It is dark.' } } }, 'Another card waits.',
  ], {}, { scenario: 'try/card hall' })
  await session.request('person one', { component: '/desk', action: 'take' })
  const { name } = await say('Light the lamp.', undefined, 'hall-1'), last = (await answered(name)).said[1]!
  const titles = async (): Promise<readonly string[]> => ((await session.look('person one', { from: '/desk', component: '/tray/cards' })) as any).seen.variables.cards.list.map(({ title }: { readonly title: string }) => title)
  // One that was refused, or only tried, is none; and after one that was put comes no other, whatever the model asks.
  expect(last.requested!.map(({ action, done, card: its }) => [action, done, its])).toEqual([['propose', false, undefined], ['propose', true, undefined], ['propose', true, 'Light the lamp'], ['propose', false, undefined], ['yes', false, undefined], ['shine', false, undefined]])
  expect(JSON.parse(asked[4]!.messages.at(-1)!.content)).toMatchObject({ done: false, because: 'limit' })
  expect(await titles()).toEqual(['Light the lamp'])
  expect(await session.look('person one', { from: '/desk', component: '/lamp' })).toMatchObject({ seen: { variables: { shines: false } } })
  // It was told where, and nothing that is not so here.
  const told = asked[0]!.systemBlocks![0]!.text, tool = asked[0]!.tools!.find(one => one.function.name === 'request')!.function.description
  for (const words of ['`/tray/box`', '`/tray/cards`', 'You can change nothing yourself.']) expect(told).toContain(words)
  for (const words of ['make no proposals', 'You can change nothing.', 'they only tell']) expect(told).not.toContain(words)
  expect(tool).toContain('/tray/box')
  // The next turn may put one again, but none for a step that waits already, whatever it is called.
  await say('And now?', name, 'hall-1')
  expect((await answered(name)).said.at(-1)).toMatchObject({ requested: [{ done: false, why: expect.stringContaining('waits already') }, { done: true, card: 'Measure' }] })
  expect(await titles()).toEqual(['Light the lamp', 'Measure'])
})

test('what was refused after a yes it hears before it puts another card: from the refusal of that card, or by its own look', async () => {
  const card = (title: string, component = '/lamp') => ({ tool: 'request', sent: { component: '/tray/box', action: 'propose', with: { title, component, action: 'shine', why: 'It is dark.' } } }), look = { tool: 'look', sent: { component: '/tray/cards' } }
  const { session, say, answered, asked } = await begin([card('Light the lamp'), 'One waits.', card('Light it again'), card('Light it again'), 'Another waits.', look, card('Light the hall', '/tray'), 'A third.'], {}, { scenario: 'try/card hall' })
  await session.request('person one', { component: '/desk', action: 'take' })
  const { name } = await say('Light the lamp.', undefined, 'hall-1'), puts = async (): Promise<readonly unknown[]> => (await answered(name)).said.at(-1)!.requested!.map(({ done, card: its }) => its ?? done)
  const yes = async (): Promise<unknown> => session.request('person one', { from: '/desk', component: '/tray/cards', action: 'yes', with: { card: 1_767_000_000_000 } })
  expect(await puts()).toEqual(['Light the lamp'])
  expect(await yes()).toMatchObject({ done: true })
  await say('It is still dark.', name, 'hall-1')
  expect(await puts()).toEqual([false, 'Light it again'])
  // The reason is in what the model was given, before it sent the card once more.
  const told = asked[3]!.messages.at(-1)!.content
  for (const words of ['Light the lamp', 'the fuse is out']) expect(told).toContain(words)
  expect(await yes()).toMatchObject({ done: true })
  await say('And now?', name, 'hall-1')
  expect(await puts()).toEqual(['Light the hall'])
})

test('where there is none, whatever a component is called, it is told of no card', async () => {
  for (const scenario of ['try/hall', 'try/named so']) {
    const { session, say, answered, asked } = await begin(['No.'], {}, { scenario })
    await session.request('person one', { component: '/desk', action: 'take' })
    await answered((await say('Light the lamp.', undefined, 'hall-1')).name)
    const told = asked[0]!.systemBlocks![0]!.text, tool = asked[0]!.tools!.find(one => one.function.name === 'request')!.function.description
    for (const words of ['make no proposals to be approved', 'You can change nothing. The only actions', 'Never say that you did something in the session, or will. After a try-out']) expect(told).toContain(words)
    for (const words of [told, tool]) expect(words).not.toMatch(/card for a yes|propose[`"]/)
    expect(tool).toEndWith('Everything else is refused: you can change nothing.')
  }
})

test('it finds a line by what persons call it, and what is still to come in the scenario is not told', async () => {
  const { session, say, answered, asked } = await begin([
    { tool: 'find_called', sent: { names: ['svartisen to rana'] } }, { tool: 'find_called', sent: { names: ['Rossaga', 'Rana'] } }, { tool: 'find_called', sent: { names: ['Tokke'] } },
    { tool: 'look_at_definitions', sent: { name: 'try/grid' } }, { tool: 'look_at_definitions', sent: { name: 'grid/line' } }, '81 %.',
  ], {}, { scenario: 'try/grid' })
  await session.request('person one', { component: '/desk', action: 'take' })
  await answered((await say('How loaded is Svartisen to Rana?', undefined, 'hall-1')).name)
  const given = (i: number): any => JSON.parse(asked[i]!.messages.at(-1)!.content)
  expect(given(1)).toMatchObject({ done: true, time: 0, seen: [{ asked: 'svartisen to rana', found: [{ name: '/grid/l1', of: expect.stringMatching(/^grid\/line/), variables: { called: 'Svartisen–Rana', loading: 81 } }] }] })
  // Each name for itself. What is called just so comes first, though many that have the word stand before it.
  const [line, station] = given(2).seen as readonly { readonly found: readonly { readonly name: string }[]; readonly told?: string }[]
  expect(line!.found.map(({ name }) => name)).toEqual(['/grid/l3'])
  expect([station!.found[0]!.name, station!.found.length, station!.told]).toEqual(['/grid/g1', 12, expect.stringContaining('17 have these words')])
  expect(given(3)).toMatchObject({ seen: [{ asked: 'Tokke', found: [], told: expect.stringContaining('Nothing') }] })
  expect(given(4)).toMatchObject({ done: false, because: 'role' })
  expect(given(5)).toMatchObject({ done: true, seen: { name: expect.stringMatching(/^grid\/line/) } })
})

test('beside a session the files that say what happens in a scenario are neither found nor read', async () => {
  const context = { callerId: 'a', callerName: 'a' }, finds: Tool = { name: 'product_search', description: 'Finds.', parameters: { type: 'object' }, execute: async () => ({ success: true, data: { matches: [{ path: 'apps/world/src/scenarios/fire-desk.json' }, { path: 'knowledge/ferry.md' }] } }) }
  const [read, search] = withoutWhatComes([reads, finds])
  for (const sent of [{ path: 'apps/world/src/scenarios/fire-desk.json' }, { requests: [{ path: 'knowledge/ferry.md' }, { path: 'apps/world/src/scenes/fire-desk.scene.json' }] }]) expect(await read!.execute(sent, context)).toMatchObject({ success: false })
  for (const path of ['knowledge/ferry.md', 'apps/world/src/scenarios/shared/definitions/people/desk.json']) expect(await read!.execute({ path }, context)).toMatchObject({ success: true })
  expect(await search!.execute({ query: 'fire' }, context)).toEqual({ success: true, data: { matches: [{ path: 'knowledge/ferry.md' }] } })
})

test('a session that has no place for the assistant is refused, whatever its roles are called, and nothing is begun', async () => {
  const { conversations, asked, letIn } = await begin([], {}, { scenario: 'try/bare hall' })
  expect(await conversations.say(one, 'How bright is it?', undefined, 'hall-1')).toMatchObject({ done: false, because: 'role', why: 'This session has no place for the assistant.' })
  expect([await conversations.all('one'), asked, letIn]).toEqual([[], [], []])
})

test('the place is taken before the model is asked; a turn that was cut off says so, and its place is left with the next word or with the end', async () => {
  const { session, say, answered, conversations, make, asked: first } = await begin(['never'])
  const has = (name: string) => session.listed(`ai assistant ${name} for one`)?.roles
  const { name } = await say('Watch the lamp.', undefined, 'hall-1')
  while (first.length === 0) await new Promise(done => setImmediate(done))
  expect(has(name)).toEqual(['/helper'])
  expect(await conversations.say(one, 'And?', name, 'hall-1')).toMatchObject({ done: false, because: 'limit' })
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

test('ended while it answers, the turn stops, its place is free and nothing is kept', async () => {
  const { session, say, conversations, asked } = await begin(['never'])
  const { name } = await say('Watch the lamp.', undefined, 'hall-1')
  while (asked.length === 0) await new Promise(done => setImmediate(done))
  expect(session.listed(`ai assistant ${name} for one`)).toBeDefined()
  expect(await conversations.end(one, name)).toBeUndefined()
  expect([session.listed(`ai assistant ${name} for one`), await conversations.all('one')]).toEqual([undefined, []])
})

test('where the model fails the person is told why in plain words, the log in full, its place is free, and the turn has its cost', async () => {
  const log: string[] = [], { session, make, turns, llm } = await begin(['Hello.'], {}, { told: log })
  const fails = async (x: Error): Promise<string | undefined> => {
    const conversations = make({ ...llm, chat: async () => { throw x } }), begun = await conversations.say(one, 'How bright is it?', undefined, 'hall-1')
    if ('done' in begun) throw new Error(begun.why)
    for (;;) {
      const now = await conversations.one('one', begun.name)
      if ('done' in now) throw new Error(now.why)
      if (now.is === 'answering') { await new Promise(done => setImmediate(done)); continue }
      expect(session.listed(`ai assistant ${begun.name} for one`)).toBeUndefined()
      return now.said.at(-1)!.failed
    }
  }
  const cloud = (as: 'auth' | 'rate_limit' | 'provider_down') => createCloudProviderError({ code: as, provider: 'some-provider', message: 'some-provider: 401 Incorrect key' })
  const said = [await fails(cloud('auth')), await fails(cloud('rate_limit')), await fails(cloud('provider_down')), await fails(new Error('fetch failed at http://10.0.0.1'))]
  expect(said).toEqual([expect.stringContaining('asking again will not help'), expect.stringContaining('too much to do'), expect.stringContaining('did not answer'), expect.stringContaining('did not answer')])
  expect(said.join()).not.toMatch(/some-provider|401|key|http/)
  expect(log).toHaveLength(4)
  expect(log[0]).toContain('some-provider: 401 Incorrect key')
  expect(turns).toMatchObject(said.map(failed => ({ by: 'conversation', session: 'hall-1', calls: 1, reported: 0, failed })))
})

test('each turn tells its cost once, by the name of the conversation, and never what was said or by whom', async () => {
  const { say, answered, turns } = await begin([{ tool: 'product_read', sent: { path: 'a' } }, 'It sails by itself.', 'To Moss.']), { name } = await say('What does the ferry do?')
  await answered(name)
  expect(turns).toEqual([{ by: 'conversation', name, model: 'scripted', calls: 2, in: 2, out: 2, cached: 0, written: 0, dollars: 0, reported: 0, seconds: 0 }])
  await say('Where to?', name)
  await answered(name)
  expect(turns).toMatchObject([{ calls: 2 }, { calls: 1 }])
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
  const { publicKey } = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair
  const given = {} as never, all = { LETTING_IN_CHECKING_KEY: 'x', SESSION_SERVER: 'http://127.0.0.1:1', ASK_THE_ASSISTANT: 'yes' }
  for (const name of Object.keys(all)) expect(await conversationsBy({ ...all, [name]: undefined }, given)).toBeUndefined()
  expect(await conversationsBy({ ...all, ASK_THE_ASSISTANT: '1' }, given)).toBeUndefined()
  // Switched on with a key that is none, or a number that is none, the program does not start.
  await expect(conversationsBy(all, given)).rejects.toThrow()
  const right = { ...all, LETTING_IN_CHECKING_KEY: (await crypto.subtle.exportKey('jwk', publicKey)).x! }, deployment = { providerSetup: { router: {} }, providerPolicy: { getModelFallback: () => [] } }
  const there = { host: 'http://127.0.0.1:1', home: join(folder, 'switched on'), cost: async () => undefined, deployment } as unknown as Parameters<typeof conversationsBy>[1]
  await expect(conversationsBy({ ...right, ASSISTANT_AT_ONCE: 'many' }, there)).rejects.toThrow('ASSISTANT_AT_ONCE')
  const { at, answers, stop } = (await conversationsBy(right, there))!
  expect([at, (await answers(new Request('http://127.0.0.1/conversations')))!.status]).toEqual(['/conversations', 401])
  await stop()
  expect(knowledgeTools().map(({ name }) => name)).toEqual(['product_search', 'product_read', 'sample_changes', 'get_time'])
  expect(titleOf(`${'word '.repeat(30)}`)).toBe(`${'word '.repeat(15).trimEnd()}…`)
})
