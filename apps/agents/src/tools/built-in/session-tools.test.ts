import { expect, test } from 'bun:test'
import { type Answer, checkMessage, definitionsInMemory, startSession } from '@leitbild/scenario'
import { definitions, pwr } from '@leitbild/scenario/test-plant'
import { createAIAgent, type Decision } from '../../agents/ai-agent.ts'
import { createToolExecutor } from '../../agents/spawn.ts'
import { createToolRegistry } from '../../core/tool-registry.ts'
import type { ChatRequest, LLMProvider } from '../../core/types/llm.ts'
import { toolsToDefinitions } from '../../llm/tool-capability.ts'
import { type LetIn, SESSION_TOOL_NAMES, type Send, createSessionTools, guideForAI } from './session-tools.ts'

const caller = { callerId: 'agent-1', callerName: 'ada' }
const use = (send: Send) => {
  const tools = createSessionTools(() => send)
  return (name: string, sent: Record<string, unknown> = {}) => tools.find(tool => tool.name === name)!.execute(sent, caller)
}

/** A session that a person started, and the way an AI is let in to it: under the name this program knows it by, for that person. */
const begin = async () => {
  const { session } = await startSession({ definitions: definitionsInMemory(definitions), code: { pwr }, name: 'try-1', by: 'person one', scenario: 'site/region' })
  const letIn: LetIn = ({ callerName }) => message => session!.send({ agent: `ai ${callerName}`, for: 'one' }, message)
  return { session: session!, letIn }
}

type Turn = ChatRequest['messages']
type Step = (answer: Answer, all: Turn) => { readonly tool: string; readonly sent: Record<string, unknown> } | string
/** A model that follows a script: each step is given the last answer as the model reads it, and calls a tool or says a text. */
const scripted = (steps: readonly Step[]): { readonly provider: LLMProvider; readonly asked: ChatRequest[] } => {
  const asked: ChatRequest[] = []
  return { asked, provider: {
    models: async () => ['scripted'],
    chat: async request => {
      const step = steps[asked.length], told = request.messages.findLast(message => message.role === 'tool')?.content
      asked.push(structuredClone(request))
      if (step === undefined) throw new Error('the script has no further step')
      const next = step(told === undefined ? { done: true } : JSON.parse(told), request.messages), took = { generationMs: 1, tokensUsed: { prompt: 1, completion: 1 } }
      return typeof next === 'string' ? { content: next, ...took }
        : { content: '', ...took, toolCalls: [{ id: `call-${asked.length}`, function: { name: next.tool, arguments: next.sent } }] }
    },
  } }
}

test('what an AI looks at of all its person has, and through a session, is sent as the forms say it', async () => {
  const sent: unknown[] = [], tool = use(async message => { sent.push(message); return { done: true, seen: [] } })
  await tool('look', { all: 'mine' })
  await tool('look_at_definitions', { name: 'agent/one/mine#1', session: 'monday' })
  expect(sent).toEqual([{ do: 'look', all: 'mine' }, { do: 'look at definitions', name: 'agent/one/mine#1', session: 'monday' }])
  for (const each of sent) expect(checkMessage(each).faults).toBeUndefined()
})

test('an assistant beside a session takes a role, tells a variable by a look and requests an action', async () => {
  const { session: here, letIn } = await begin(), session = here.name
  await here.pass(8)
  const registry = createToolRegistry()
  registry.registerAll(createSessionTools(letIn))

  let role = '', pump = ''
  const { provider, asked } = scripted([
    () => ({ tool: 'look', sent: { session } }),
    answer => {
      role = (answer as unknown as { seen: { name: string; role: { for: string[] } }[] }).seen.find(seen => seen.role.for.includes('ai'))!.name
      return { tool: 'request', sent: { session, component: role, action: 'take' } }
    },
    () => ({ tool: 'look', sent: { session, from: role, component: '/plant/unit' } }),
    answer => {
      pump = `/plant/unit/${Object.entries((answer as unknown as { seen: { contains: Record<string, { of: string }> } }).seen.contains).find(([, use]) => use.of.startsWith('pwr/pump'))![0]}`
      return { tool: 'look', sent: { session, from: role, component: pump } }
    },
    answer => {
      expect(answer).toMatchObject({ done: true, seen: { variables: { running: true, flow: 40 }, 'may be requested': ['start', 'stop', 'drive'] } })
      return { tool: 'request', sent: { session, from: role, component: pump, action: 'stop', once: 'ada-1' } }
    },
    answer => {
      expect(answer).toMatchObject({ done: true, now: { variables: { running: false } }, was: { variables: { running: true } } })
      return { tool: 'look', sent: { session, from: role, component: pump } }
    },
    answer => {
      const { seen, written } = answer as unknown as { seen: { variables: { running: boolean; flow: number } }; written: { by: string; from: string; action: string }[] }
      const last = written.at(-1)!
      return `The pump ${pump} ${seen.variables.running ? 'runs' : 'is stopped'}. It was requested by ${last.by} from ${last.from}: ${last.action}.`
    },
  ])

  const said = Promise.withResolvers<Decision>()
  const names = [...SESSION_TOOL_NAMES]
  const assistant = createAIAgent({ name: 'ada', model: 'scripted', persona: guideForAI(session), tools: names }, provider, said.resolve, {
    toolExecutor: createToolExecutor(registry, names, caller), toolDefinitions: toolsToDefinitions(registry.list()),
  })
  assistant.receive({ id: 'm1', roomId: 'room-1', senderId: 'one', content: 'What does the pump move? Stop it.', timestamp: 1, type: 'chat' })
  await assistant.whenIdle()

  expect((await said.promise).response).toMatchObject({ action: 'respond', content: 'The pump /plant/unit/rcp-a is stopped. It was requested by ai ada from /instructor: stop.' })
  // The model was given the guide, the session it is beside, and the four tools.
  expect(JSON.stringify([asked[0]!.messages, asked[0]!.systemBlocks])).toContain('You look, and you request.')
  expect(JSON.stringify([asked[0]!.messages, asked[0]!.systemBlocks])).toContain(session)
  expect(asked[0]!.tools!.map(tool => tool.function.name)).toEqual(names)
  // Another agent reads the same line: the name is the one the AI was let in under.
  await here.request('person one', { component: '/instructor', action: 'take' })
  const seen = await here.look('person one', { from: '/instructor', component: pump })
  expect(seen).toMatchObject({ written: [{ by: 'ai ada', from: '/instructor', action: 'stop' }], seen: { variables: { running: false } } })
})

test('each tool sends its message as it was written, and gives the answer unchanged', async () => {
  const sent: unknown[] = []
  const refusal: Answer = { done: false, why: 'The role /guest may not change /plant.', instead: 'Request it from a role that may.', because: 'role', n: 4 }
  const call = use(async message => { sent.push(message); return refusal })
  expect(await call('look_at_definitions', { word: 'pump', after: 'site/plant' })).toEqual({ success: true, data: refusal })
  await call('start', { scenario: 'site/region' })
  await call('look')
  const request = { session: 's', from: '/instructor', component: '/plant', action: 'set', with: { parameters: { capacity: 60 } }, once: 'ada-41', tried: true, reverses: 3 }
  await call('request', request)
  await call('request', { name: 'agent/one/monday#2', action: 'take out' })
  expect(sent).toEqual([
    { do: 'look at definitions', word: 'pump', after: 'site/plant' }, { do: 'start', scenario: 'site/region' }, { do: 'look' },
    { do: 'request', ...request }, { do: 'request', name: 'agent/one/monday#2', action: 'take out' },
  ])
})

test('the AI does not say who it is, and a look stays a look', async () => {
  const tools = createSessionTools((await begin()).letIn)
  const call = async (name: string, sent: Record<string, unknown>) => (await tools.find(tool => tool.name === name)!.execute(sent, caller)).data
  for (const word of ['by', 'agent', 'who']) expect(await call('request', { session: 'try-1', component: '/instructor', action: 'take', [word]: 'person one' })).toMatchObject({ done: false, because: 'message' })
  expect(await call('look', { do: 'request', session: 'try-1', component: '/instructor', action: 'take' })).toMatchObject({ done: false, because: 'message' })
  expect(await call('look', { session: 'try-1', from: '/instructor' })).toMatchObject({ done: false, because: 'role' })
})

test('where no answer came, a request is told as not known, and a look as harmless', async () => {
  const call = use(async () => { throw new Error('the server is away') })
  expect(await call('request', { session: 's', component: '/a', action: 'take' })).toMatchObject({ success: false, error: expect.stringMatching(/the server is away.*not known.*"once"/) })
  expect(await call('look')).toMatchObject({ success: false, error: expect.stringContaining('Nothing was changed') })
})
