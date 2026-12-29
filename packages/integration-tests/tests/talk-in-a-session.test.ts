// Two persons and an AI speak in one session, over the net: the real server of the sessions with the ferry, and the real assistant with
// the four tools and a model that follows a script. The nets are taken in while the session runs, as an agent adds any component.
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { createAIAgent, type Decision } from '../../../apps/agents/src/agents/ai-agent.ts'
import { createToolExecutor } from '../../../apps/agents/src/agents/spawn.ts'
import { createToolRegistry } from '../../../apps/agents/src/core/tool-registry.ts'
import type { LLMProvider } from '../../../apps/agents/src/core/types/llm.ts'
import { toolsToDefinitions } from '../../../apps/agents/src/llm/tool-capability.ts'
import { createSessionTools, guideForAI, SESSION_TOOL_NAMES } from '../../../apps/agents/src/tools/built-in/session-tools.ts'
import { spoken } from '../../../apps/world/src/engines/net/spoken.ts'
import { ada, one, REAL, type Running, start, temporary, two } from '../../../apps/world/src/session-server/test/room.ts'

let running: Running, place: Awaited<ReturnType<typeof temporary>>
beforeAll(async () => { place = await temporary(), running = await start(place.folder, {}, REAL) }, 60_000)
afterAll(async () => { await running.close(); await place.clean() })
type Who = typeof one
type Told = Awaited<ReturnType<Running['send']>>

const begin = async () => {
  const started = await running.send(one, { do: 'start', scenario: 'horten-moss-ferry' }) as { readonly session: string }, { session } = started
  const request = (who: Who, component: string, action: string, more: object = {}): Promise<Told> => running.send(who, { do: 'request', session, component, action, ...more })
  const done = async (answer: Promise<Told>): Promise<void> => { expect(await answer).toMatchObject({ done: true }) }
  await done(request(one, '/desk', 'take'))
  await done(request(one, '/', 'set', { from: '/desk', with: { session: { speed: 1 } } }))
  const takeIn = (sent: object): Promise<void> => done(request(one, '/', 'take in', { from: '/desk', with: sent }))
  const role = (label: string, nets: readonly string[]): object => ({ of: 'people/desk', parameters: { label }, role: { for: ['person', 'ai'], sees: ['ferry', ...nets], requests: nets, changes: [] } })
  await takeIn({ name: 'control', ...role('Harbour control', ['channel', 'line']) })
  await takeIn({ name: 'office', ...role('Office', ['line']) })
  await takeIn({ name: 'lookout', ...role('Lookout', ['channel']) })
  await takeIn({ name: 'channel', of: 'talk/radio', parameters: { label: 'Channel 12' }, connected: ['control', 'lookout'] })
  await takeIn({ name: 'line', of: 'talk/net', parameters: { label: 'Line to the office' }, connected: ['control', 'office'] })
  /** What an agent reads of a net from a role, or why it may not. */
  const reads = async (who: Who, from: string, component: string): Promise<readonly string[] | string> => {
    const answer = await running.send(who, { do: 'look', session, from, component })
    return answer.done ? spoken(answer.written ?? [], component).map(({ by, words }) => `${by}: ${words}`) : answer.because
  }
  return { session, request, done, reads }
}

/** An assistant whose model calls a tool at each step, with what the last answer told, and says a text at the end. */
const assistant = (session: string, steps: readonly ((answer: any) => { readonly tool: string; readonly sent: object } | string)[]) => {
  let at = 0
  const provider: LLMProvider = {
    models: async () => ['scripted'],
    chat: async ({ messages }) => {
      const told = messages.findLast(message => message.role === 'tool')?.content, next = steps[at++]!(told === undefined ? undefined : JSON.parse(told)), took = { generationMs: 1, tokensUsed: { prompt: 1, completion: 1 } }
      return typeof next === 'string' ? { content: next, ...took } : { content: '', ...took, toolCalls: [{ id: `call-${at}`, function: { name: next.tool, arguments: next.sent as Record<string, unknown> } }] }
    },
  }
  const caller = { callerId: 'agent-1', callerName: ada.name }, registry = createToolRegistry(), names = [...SESSION_TOOL_NAMES], decided = Promise.withResolvers<Decision>()
  // Whoever lets the AI in proves who it is and for whom it comes; no message says it.
  registry.registerAll(createSessionTools(() => message => running.send(ada, message as Parameters<Running['send']>[1])))
  const agent = createAIAgent({ name: ada.name, model: 'scripted', persona: guideForAI(session), tools: names }, provider, decided.resolve, { toolExecutor: createToolExecutor(registry, names, caller), toolDefinitions: toolsToDefinitions(registry.list()) })
  return async (content: string): Promise<Decision> => {
    agent.receive({ id: 'm1', roomId: 'room-1', senderId: one.name, content, timestamp: 1, type: 'chat' })
    await agent.whenIdle()
    return decided.promise
  }
}

test('two persons and an AI speak in one session, and each reads only the nets of its role', async () => {
  const { session, request, done, reads } = await begin()
  await done(request(one, '/control', 'take')); await done(request(two, '/office', 'take'))
  const say = (who: Who, from: string, component: string, words: string): Promise<Told> => request(who, component, 'say', { from, with: { words } })
  await done(say(one, '/control', '/channel', 'Lookout, where does the ferry lie?'))
  await running.pass(4)

  const ask = assistant(session, [
    () => ({ tool: 'look', sent: { session } }),
    answer => ({ tool: 'request', sent: { session, component: answer.seen.find((role: { name: string }) => role.name === '/lookout').name, action: 'take' } }),
    () => ({ tool: 'look', sent: { session, from: '/lookout' } }),
    answer => { expect(answer.seen.map((seen: { name: string }) => seen.name)).toEqual(['/ferry', '/channel']); return { tool: 'look', sent: { session, from: '/lookout', component: '/channel' } } },
    answer => {
      expect(answer).toMatchObject({ seen: { 'may be requested': ['say'], variables: { by: 'Harbour control', words: 'Lookout, where does the ferry lie?' } } })
      return { tool: 'look', sent: { session, from: '/lookout', component: '/ferry' } }
    },
    answer => ({ tool: 'request', sent: { session, from: '/lookout', component: '/channel', action: 'say', with: { words: `Control, it lies at ${answer.seen.variables.berth}` } } }),
    answer => { expect(answer).toMatchObject({ done: true, told: expect.stringContaining('as "Lookout"') }); return { tool: 'look', sent: { session, from: '/lookout', component: '/line' } } },
    answer => `The line: ${answer.because}`,
  ])
  expect((await ask('Take the lookout and answer what you are asked.')).response).toMatchObject({ content: 'The line: role' })

  await done(say(one, '/control', '/line', 'The ferry lies at Horten'))
  await done(say(two, '/office', '/line', 'Thank you'))
  const channel = ['Harbour control: Lookout, where does the ferry lie?', 'Lookout: Control, it lies at Horten'], line = ['Harbour control: The ferry lies at Horten', 'Office: Thank you']
  expect([await reads(one, '/control', '/channel'), await reads(ada, '/lookout', '/channel')]).toEqual([channel, channel])
  expect([await reads(one, '/control', '/line'), await reads(two, '/office', '/line')]).toEqual([line, line])
  expect([await reads(two, '/office', '/channel'), await reads(ada, '/lookout', '/line')]).toEqual(['role', 'role'])
  await done(request(one, '/', 'end'))
}, 60_000)
