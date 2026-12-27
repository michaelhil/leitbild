// The mind of an AI in a session: the assistant of this app with the four tools, and one conversation in which it remembers what it was
// told and what it said. Which model it is, and what a turn of it costs, is the app's; here it is a port, so that a test gives a script.

import { type AIAgentOptions, createAIAgent } from '../agents/ai-agent.ts'
import { createToolExecutor } from '../agents/spawn.ts'
import { createRoom } from '../core/rooms/room.ts'
import { createToolRegistry } from '../core/tool-registry.ts'
import type { LLMProvider } from '../core/types/llm.ts'
import { toolsToDefinitions } from '../llm/tool-capability.ts'
import { type Send, SESSION_TOOL_NAMES, createSessionTools } from '../tools/built-in/session-tools.ts'

/** What a turn came to: what it said to whoever asked it in, or why it came to nothing. */
export type Said = { readonly said?: string; readonly failed?: string }
export type Mind = {
  /** One turn: it is given a text from somebody, requests what it will, and is done. It asks its model only within this. */
  wake(from: string, told: string, until: AbortSignal): Promise<Said>
  close(): void
}
export type MindGiven = {
  /** The name of the AI, one part. */
  readonly name: string
  /** What it is given about where it is, once. */
  readonly persona: string
  /** How its messages are sent. */
  readonly send: Send
}
export type MakeMind = (given: MindGiven) => Mind

/** `more`: what the app gives its assistants beside this, such as where costs and turns are written down. */
export const assistantMind = (llm: LLMProvider, model: string, more: AIAgentOptions = {}): MakeMind => ({ name, persona, send }) => {
  const id = crypto.randomUUID(), names = [...SESSION_TOOL_NAMES], registry = createToolRegistry()
  registry.registerAll(createSessionTools(() => send))
  let ends: ((said: Said) => void) | undefined
  const room = createRoom(
    { id: `in-a-role-${id}`, name: 'in a session', scope: { kind: 'workspace' }, scopeRevision: 1, createdBy: id, createdAt: Date.now() },
    { deliver: (to, message) => { if (to === id) agent.receive(message) } },
  )
  const agent = createAIAgent({ name, model, persona, tools: names }, llm, ({ response }) => {
    const said = response.action === 'respond' ? response.content : undefined
    // Its own words go into the conversation, so it remembers them.
    if (said !== undefined) room.post({ senderId: id, content: said, type: 'chat' })
    ends?.(response.action === 'error' ? { failed: response.message } : said === undefined ? {} : { said })
  }, { ...more, toolExecutor: createToolExecutor(registry, names, { callerId: id, callerName: name }), toolDefinitions: toolsToDefinitions(registry.list()) }, id)
  room.addMember(id)
  const isReady = agent.join(room)
  return {
    wake: async (from, told, until) => {
      await isReady
      const { promise, resolve } = Promise.withResolvers<Said>()
      const stops = (): void => { agent.cancelGeneration(); resolve({ failed: String(until.reason) }) }
      if (until.aborted) return { failed: String(until.reason) }
      until.addEventListener('abort', stops, { once: true })
      ends = resolve
      room.post({ senderId: from, content: told, type: 'chat' })
      const said = await promise
      until.removeEventListener('abort', stops)
      // The turn is over when the assistant is: the next one does not run into this one.
      await agent.whenIdle()
      return said
    },
    close: () => { agent.cancelGeneration(); agent.close() },
  }
}
