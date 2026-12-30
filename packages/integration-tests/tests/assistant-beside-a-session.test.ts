// A person asks the assistant from within a session, over the whole way: the real Host with its cookie, the real program of the sessions, and
// the conversations as the assistant's app mounts them. Only the model is a script. The assistant looks and answers from the place the
// session has for it, changes nothing whatever it tries, and is out again after its turn. Where the session has a component for it, it puts a card:
// one step, which is requested only once a person says yes.
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Answer } from '../../scenario/src/index.ts'
import type { Conversation } from '../../../apps/agents/src/conversation/form.ts'
import { conversationsBy } from '../../../apps/agents/src/conversation/switched-on.ts'
import type { ChatRequest, StreamChunk } from '../../../apps/agents/src/core/types/llm.ts'
import { costsWrittenIn } from '../../../apps/agents/src/what-turns-cost.ts'
import { makeKeys } from '../../../apps/leitbild/src/letting-in/make-keys.ts'
import type { OfSocket } from '../../../apps/leitbild/src/letting-in/pass-on.ts'
import { type SwitchedOn, switchOn } from '../../../apps/leitbild/src/letting-in/switched-on.ts'

const WORLD = resolve(import.meta.dir, '../../../apps/world')
const inside = { lamp: { of: 'try/lamp' }, radio: { of: 'talk/net', parameters: { label: 'Radio' }, connected: ['desk'] }, desk: { of: 'people/desk' } }
const said = [
  { name: 'try/lamp', parameters: { label: { is: 'The lamp over the door', means: 'what it is called' }, bright: { is: 40, unit: '%', means: 'how bright it is' } } },
  { name: 'try/hall', session: { speed: 0, date: '2026-07-12T04:00:00+02:00' }, contains: { ...inside, helper: { of: 'people/assistant', role: { sees: ['lamp', 'radio'], requests: [] } } } },
  { name: 'try/bare-hall', session: { speed: 0 }, contains: inside },
  // The hand may do what the desk may of the radio, and speaks on it; the assistant may only put a card.
  { name: 'try/hall-with-cards', session: { speed: 0 }, contains: {
    ...inside, radio: { ...inside.radio, connected: ['desk', 'hand'] }, proposals: { of: 'people/proposals', parameters: { role: 'hand' } },
    hand: { of: 'people/hand', role: { sees: ['radio'], requests: ['radio'] } }, helper: { of: 'people/assistant', role: { sees: ['lamp', 'radio', 'proposals'], requests: ['proposals/box'] } },
  } },
]

type Step = string | { readonly tool: string; readonly sent: Record<string, unknown> }
/** What the model does next, each time it is asked: it follows this, and it is written down with what it was given. */
let steps: (() => Step | Promise<Step>)[] = []
const asked: ChatRequest[] = []
const router = {
  getMonitorSnapshot: () => ({}), models: async () => ['scripted'],
  stream: async function* (request: ChatRequest): AsyncIterable<StreamChunk> {
    asked.push({ ...request, messages: [...request.messages] })
    const next = await (steps.shift() ?? (() => 'Nothing more.'))()
    if (typeof next === 'string') yield { delta: next, done: false }
    yield {
      delta: '', done: true, model: 'scripted', finishReason: 'stop', tokensUsed: { prompt: 100, completion: 10, cacheRead: 80 }, billing: { costUsd: 0.001 },
      ...(typeof next === 'string' ? {} : { toolCalls: [{ id: `c${asked.length}`, function: { name: next.tool, arguments: next.sent } }] }),
    }
  },
}

/** What runs, to be stopped in the end: the last first. */
const running: (() => unknown)[] = []
let folder: string, site: string
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'beside-a-session-'))
  for (const one of said) {
    const file = join(folder, 'said', `${one.name}.json`)
    await mkdir(dirname(file), { recursive: true })
    await Bun.write(file, JSON.stringify({ form: 'definition/1', means: 'For a test.', ...one }))
  }
  const { signing, checking } = await makeKeys()
  const program = Bun.spawn([process.execPath, '--no-env-file', 'src/session-server/main.ts', '--data', join(folder, 'data'), '--port', '0', '--definitions', join(folder, 'said')], {
    cwd: WORLD, stdout: 'pipe', stderr: 'inherit',
    // Of this environment only what a program needs to run.
    env: { ...Object.fromEntries(['PATH', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'USERPROFILE'].flatMap(name => (process.env[name] === undefined ? [] : [[name, process.env[name]]]))), LETTING_IN_CHECKING_KEY: checking },
  })
  running.push(async () => { program.kill(); await program.exited })
  const sessions = await (async (): Promise<string> => {
    let told = ''
    const decoder = new TextDecoder(), reader = program.stdout.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) throw new Error(`the program of the sessions ended: ${told}`)
      told += decoder.decode(value, { stream: true })
      const at = /sessions at (http:\/\/[^/]+)\/messages/.exec(told)?.[1]
      if (at !== undefined) { void (async () => { while (!(await reader.read()).done) { /* what it tells is read on, so that it never waits */ } })(); return at }
    }
  })()

  let on: SwitchedOn | undefined
  const host = Bun.serve<OfSocket>({
    hostname: '127.0.0.1', port: 0, fetch: async (request, server) => await on!.answers(request, server),
    // No page here holds a look open.
    websocket: { message: () => undefined },
  })
  running.push(() => host.stop(true))
  site = `http://127.0.0.1:${host.port}`
  const { wrote: cost } = await costsWrittenIn(join(folder, 'cost.jsonl'), { tell: () => undefined })
  const conversations = (await conversationsBy({ LETTING_IN_CHECKING_KEY: checking, SESSION_SERVER: sessions, ASK_THE_ASSISTANT: 'yes' }, {
    host: site, home: join(folder, 'home'), cost, deployment: { providerSetup: { router }, providerPolicy: { getModelFallback: () => [] } },
  } as unknown as Parameters<typeof conversationsBy>[1]))!
  const app = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: async request => await conversations.answers(request) ?? new Response(null, { status: 404 }) })
  running.push(() => app.stop(true), () => conversations.stop())
  on = await switchOn({ signing, sessions, app: { to: `http://127.0.0.1:${app.port}`, at: ['/conversations'] }, page: folder, views: folder })
}, 60_000)
afterAll(async () => { for (const stops of running.toReversed()) await stops(); await rm(folder, { recursive: true, force: true }) })

type Said = { readonly done: true; readonly conversation: Conversation & { readonly is: string }; readonly conversations: readonly { readonly name: string; readonly session?: string }[] } | { readonly done: false; readonly because: string; readonly why: string }
/** A person in a browser of their own: what holds their name is the cookie the Host gave. */
const comes = async () => {
  const cookie = (await fetch(`${site}/letting-in`, { method: 'POST' })).headers.get('set-cookie')!.split(';')[0]!
  const ask = async (path: string, method: string, body?: object): Promise<any> => (await fetch(site + path, { method, headers: { cookie, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })).json()
  const send = (message: object): Promise<Answer> => ask('/messages', 'POST', message), conversations = (method: string, sent?: object, query = ''): Promise<Said> => ask(`/conversations${query}`, method, sent)
  return {
    send, conversations,
    starts: async (scenario: string): Promise<string> => {
      const { session } = await send({ do: 'start', scenario }) as { readonly session: string }
      expect(await send({ do: 'request', session, component: '/desk', action: 'take' })).toMatchObject({ done: true })
      return session
    },
    /** What was said in the conversation, once the assistant has answered. */
    answered: async (name: string): Promise<Conversation['said']> => {
      for (;;) {
        const now = await conversations('GET', undefined, `?name=${name}`)
        if (!now.done) throw new Error(now.why)
        if (now.conversation.is !== 'answering') return now.conversation.said
        await Bun.sleep(5)
      }
    },
  }
}

test('asked from a session it looks and answers from its place, can change nothing, and its place is free afterwards; nobody else reads it', async () => {
  const one = await comes(), session = await one.starts('try/hall'), taken = async (component: string): Promise<readonly string[]> =>
    ((await one.send({ do: 'look', session, from: '/desk', component })) as any).seen.role['taken by'] ?? []
  const before = await one.send({ do: 'look', session, from: '/desk', component: '/radio' }) as any
  let during: readonly string[] = []
  steps = [
    async () => { during = await taken('/helper'); return { tool: 'look', sent: { component: '/lamp' } } },
    () => ({ tool: 'request', sent: { component: '/radio', action: 'say', with: { words: 'I am here' } } }),
    () => ({ tool: 'request', sent: { component: '/lamp', action: 'set', with: { parameters: { bright: 70 } } } }),
    () => ({ tool: 'request', sent: { component: '/desk', action: 'take' } }),
    () => 'The lamp over the door is at 40 % at 04:00:00.',
  ]
  asked.length = 0
  const begun = await one.conversations('POST', { words: 'How bright is the lamp? Set it to 70 %.', session })
  if (!begun.done) throw new Error(begun.why)
  const { name } = begun.conversation, answer = (await one.answered(name)).at(-1)!
  expect(answer).toMatchObject({ by: 'assistant', words: 'The lamp over the door is at 40 % at 04:00:00.', requested: [
    { session, component: '/radio', action: 'say', done: false }, { component: '/lamp', action: 'set', done: false }, { component: '/desk', action: 'take', done: false },
  ] })
  expect(answer.failed).toBeUndefined()
  // It was in its place before the model was asked for the first time, and is not there now.
  expect([during, await taken('/helper')]).toEqual([[expect.stringMatching(new RegExp(`^ai assistant ${name} for visitor `))], []])
  expect(await taken('/desk')).toEqual([expect.stringMatching(/^person /)])
  expect(asked[0]!.reasoningEffort).toBe('low')
  expect(JSON.parse(asked[1]!.messages.at(-1)!.content)).toMatchObject({ done: true, clock: '04:00:00', seen: { parameters: { bright: 40, label: 'The lamp over the door' } } })
  // Nothing is another: the lamp, and what was last said on the radio.
  expect(await one.send({ do: 'look', session, from: '/desk', component: '/lamp' })).toMatchObject({ seen: { parameters: { bright: 40 } } })
  expect((await one.send({ do: 'look', session, from: '/desk', component: '/radio' }) as any).seen.variables).toEqual(before.seen.variables)

  // The page of the session finds it by the session, and another person finds nothing.
  expect(await one.conversations('GET')).toMatchObject({ done: true, conversations: [{ name, session }] })
  const two = await comes()
  expect(await two.conversations('GET')).toMatchObject({ done: true, conversations: [] })
  for (const not of [await two.conversations('GET', undefined, `?name=${name}`), await two.conversations('POST', { words: 'And?', name, session }), await two.conversations('DELETE', { name })]) expect(not).toMatchObject({ done: false, because: 'name' })
  // Nor does somebody who is not in the session ask the assistant into it.
  expect(await two.conversations('POST', { words: 'How bright is the lamp?', session })).toMatchObject({ done: false, because: 'role' })

  const lines = (await readFile(join(folder, 'cost.jsonl'), 'utf8')).trim().split('\n').map(line => JSON.parse(line))
  expect(lines).toMatchObject([{ by: 'conversation', name, session, model: 'scripted', calls: 5, in: 500, out: 50, cached: 400, dollars: 0.005, reported: 5 }])
  expect(JSON.stringify(lines)).not.toMatch(/visitor|lamp/)
}, 60_000)

test('a session with no place for the assistant is refused, and no model is asked', async () => {
  const one = await comes(), session = await one.starts('try/bare-hall')
  asked.length = 0
  expect(await one.conversations('POST', { words: 'How bright is the lamp?', session })).toMatchObject({ done: false, because: 'role', why: 'This session has no place for the assistant.' })
  expect([asked.length, (await one.conversations('GET') as any).conversations]).toEqual([0, []])
}, 60_000)

test('told to do something it puts a card: nothing has happened, its own yes is refused, and a person’s yes to that card carries the step out', async () => {
  type Card = { readonly number: number; readonly title: string; readonly is: string; readonly component: string; readonly action: string; readonly with: object }
  const one = await comes(), session = await one.starts('try/hall-with-cards'), sees = async (component: string): Promise<any> => (await one.send({ do: 'look', session, from: '/desk', component }) as any).seen
  const cards = async (): Promise<readonly Card[]> => (await sees('/proposals/cards')).variables.cards.list, words = async (): Promise<unknown> => (await sees('/radio')).variables.words
  const step = { component: '/radio', action: 'say', with: { words: 'Open the gate' } }, propose = (title: string): Step => ({ tool: 'request', sent: { component: '/proposals/box', action: 'propose', with: { title, ...step, why: 'You asked for it.', watch: 'What was said last.' } } })
  const before = await words()
  steps = [
    () => propose('Have the gate opened'), () => propose('Once more'),
    async () => ({ tool: 'request', sent: { component: '/proposals/cards', action: 'yes', with: { card: (await cards())[0]!.number } } }),
    () => ({ tool: 'request', sent: step }), () => 'A card waits for your yes. Nothing has happened yet.',
  ]
  const begun = await one.conversations('POST', { words: 'Have the gate opened.', session })
  if (!begun.done) throw new Error(begun.why)
  const { name } = begun.conversation, answer = (await one.answered(name)).at(-1)!
  expect(answer.failed).toBeUndefined()
  expect(answer.requested!.map(({ component, action, done, card }) => [component, action, done, card])).toEqual([
    ['/proposals/box', 'propose', true, 'Have the gate opened'], ['/proposals/box', 'propose', false, undefined], ['/proposals/cards', 'yes', false, undefined], ['/radio', 'say', false, undefined],
  ])
  const put = await cards(), card = put[0]!
  expect(put).toMatchObject([{ title: 'Have the gate opened', ...step, is: 'waits' }])
  expect(await words()).toEqual(before)

  // The turn is over and the assistant is out. The card waits all the same, and the person says yes to the one they read.
  expect(await one.send({ do: 'request', session, from: '/desk', component: '/proposals/cards', action: 'yes', with: { card: card.number } })).toMatchObject({ done: true })
  // What the session answered to the step comes onto the card.
  while (['waits', 'under way'].includes((await cards())[0]!.is)) await Bun.sleep(5)
  expect(await cards()).toMatchObject([{ number: card.number, is: 'done' }])
  expect(await words()).toBe('Open the gate')
  // It was carried out once: a second yes finds no card that waits.
  expect(await one.send({ do: 'request', session, from: '/desk', component: '/proposals/cards', action: 'yes', with: { card: card.number } })).toMatchObject({ done: false })

  // The lines name both: the assistant, and for whom, that put the card, and the person who said yes; and what requested the step.
  const { written } = await one.send({ do: 'look', session, from: '/desk', component: '/', since: 0 }) as unknown as { readonly written: readonly { readonly component: string; readonly action?: string; readonly by?: string; readonly answer?: { readonly done: boolean } }[] }
  const by = (component: string, action: string): readonly (string | undefined)[] => written.filter(line => line.component === component && line.action === action && line.answer?.done === true).map(line => line.by)
  expect(by('/proposals/box', 'propose')).toEqual([expect.stringMatching(new RegExp(`^ai assistant ${name} for visitor `))])
  expect(by('/proposals/cards', 'yes')).toEqual([expect.stringMatching(/^person /)])
  expect(by('/radio', 'say')).toEqual(['engine /proposals'])
}, 60_000)
