// The mind of an AI in a session: the assistant of this app with the four tools, and one conversation in which it remembers what it was
// told and what it said. Which model it is, and what a turn of it costs, is the app's; here it is a port, so that a test gives a script.

import { createAIAgent } from '../agents/ai-agent.ts'
import { createToolExecutor } from '../agents/spawn.ts'
import { codeInWords } from '../conversation/why-not.ts'
import { createRoom } from '../core/rooms/room.ts'
import { createToolRegistry } from '../core/tool-registry.ts'
import type { LLMProvider, ReasoningEffort } from '../core/types/llm.ts'
import { DEFAULT_REASONING_EFFORT } from '../llm/models/catalog.ts'
import { toolsToDefinitions } from '../llm/tool-capability.ts'
import { type Send, SESSION_TOOL_NAMES, createSessionTools } from '../tools/built-in/session-tools.ts'
import { type TellsCost, countsUse } from '../what-turns-cost.ts'

/** What a turn came to: what it said to whoever asked it in, or why it came to nothing. */
export type Said = { readonly said?: string; readonly failed?: string }
export type Mind = {
  /** One turn: it is given a text from somebody, requests what it will, and is done. It asks its model only within this. */
  wake(from: string, told: string, until: AbortSignal): Promise<Said>
  close(): void
}
export type MindGiven = {
  /** The name of the AI, one part: that of the person it comes for is the last in it. And the session it is in. */
  readonly name: string; readonly for: string; readonly session: string
  /** What it is given about where it is, once. */
  readonly persona: string
  /** How its messages are sent. */
  readonly send: Send
}
export type MakeMind = (given: MindGiven) => Mind

/** `effort`: how long the model thinks; left to the provider it would be longer, and dearer. `cost`: told what each turn cost that asked the
 *  model. */
export const assistantMind = (llm: LLMProvider, model: string, { effort = DEFAULT_REASONING_EFFORT, cost }: { readonly effort?: ReasoningEffort; readonly cost?: TellsCost } = {}): MakeMind => ({ name, for: person, session, persona, send }) => {
  const counts = countsUse(llm, model)
  const id = crypto.randomUUID(), names = [...SESSION_TOOL_NAMES], registry = createToolRegistry()
  registry.registerAll(createSessionTools(() => send))
  let ends: ((said: Said) => void) | undefined, failed: string | undefined
  const room = createRoom(
    { id: `in-a-role-${id}`, name: 'in a session', scope: { kind: 'workspace' }, scopeRevision: 1, createdBy: id, createdAt: Date.now() },
    { deliver: (to, message) => { if (to === id) agent.receive(message) } },
  )
  const agent = createAIAgent({ name, model, persona, tools: names, reasoningEffort: effort }, counts.llm, ({ response }) => {
    const said = response.action === 'respond' ? response.content : undefined
    // Its own words go into the conversation, so it remembers them.
    if (said !== undefined) room.post({ senderId: id, content: said, type: 'chat' })
    if (response.action === 'error') failed = codeInWords(response.code)
    ends?.(response.action === 'error' ? { failed: response.message } : said === undefined ? {} : { said })
  }, { toolExecutor: createToolExecutor(registry, names, { callerId: id, callerName: name }), toolDefinitions: toolsToDefinitions(registry.list()) }, id)
  room.addMember(id)
  const isReady = agent.join(room)
  return {
    wake: async (from, told, until) => {
      await isReady
      const { promise, resolve } = Promise.withResolvers<Said>(), began = performance.now()
      failed = undefined
      const stops = (): void => { agent.cancelGeneration(); resolve({ failed: String(until.reason) }) }
      if (until.aborted) return { failed: String(until.reason) }
      until.addEventListener('abort', stops, { once: true })
      ends = resolve
      room.post({ senderId: from, content: told, type: 'chat' })
      const said = await promise
      until.removeEventListener('abort', stops)
      // The turn is over when the assistant is: the next one does not run into this one.
      await agent.whenIdle()
      const used = counts.taken()
      // Who sent it out has a name, and no person's name is written down.
      const why = until.aborted ? 'it was stopped before it was done' : failed
      if (used.calls > 0) await cost?.({ by: 'in a role', name: name.slice(0, -` for ${person}`.length), session, ...used, seconds: Math.round((performance.now() - began) / 100) / 10, ...(why === undefined ? {} : { failed: why }) })
      return said
    },
    close: () => { agent.cancelGeneration(); agent.close() },
  }
}
