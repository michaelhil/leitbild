// One turn of the assistant: the model is asked, uses tools, is told what came of them, and is asked again until it answers in words.

import type { ChatRequest, LLMProvider, ReasoningEffort } from '../core/types/llm.ts'
import type { NativeToolCall, Tool, ToolResult } from '../core/types/tool.ts'
import { toolsToDefinitions } from '../llm/tool-capability.ts'
import { ofTheModel, plainly } from './why-not.ts'

type Message = ChatRequest['messages'][number]
/** Which model answers, and how it is reached. */
export type Asked = { readonly llm: LLMProvider; readonly model: string; readonly effort?: ReasoningEffort }
export type TurnGiven = Asked & {
  readonly instructions: string
  readonly said: readonly Message[]
  readonly tools: readonly Tool[]
  /** Who uses the tools, as they are told it. */
  readonly name: string
  /** How often the model may be asked in this turn. The last time it is told to answer with what it has. */
  readonly most: number
  readonly until: AbortSignal
}
/** How much of what one tool gave the model reads, in signs. */
const RESULT = 60_000
const LAST = 'This was the last use of a tool in this turn. Answer now in words with what you have, and say what is still open.'

const inTime = <T>(does: Promise<T>, until: AbortSignal): Promise<T> => {
  const { promise, reject } = Promise.withResolvers<never>(), stops = (): void => reject(until.reason)
  if (until.aborted) stops(); else until.addEventListener('abort', stops, { once: true })
  return Promise.race([does, promise]).finally(() => until.removeEventListener('abort', stops))
}

type Came = Pick<Message, 'content' | 'continuation' | 'toolCalls'>
const ask = async (llm: LLMProvider, request: ChatRequest, until: AbortSignal): Promise<Came> => {
  let content = '', toolCalls: readonly NativeToolCall[] | undefined, continuation: Message['continuation'], ends: string | undefined
  try {
    if (llm.stream === undefined) ({ content, toolCalls, continuation, finishReason: ends } = await llm.chat(request))
    else for await (const part of llm.stream(request, until)) {
      content += part.delta
      if (part.done) toolCalls = part.toolCalls, continuation = part.continuation, ends = part.finishReason
    }
  } catch (x) { throw ofTheModel(x) }
  if (ends === 'length' || ends === 'error' || ends === 'content_filter') throw plainly('the model stopped before its answer was whole; ask again, or ask for less at once', ends)
  return { content, ...(toolCalls === undefined || toolCalls.length === 0 ? {} : { toolCalls }), ...(continuation === undefined ? {} : { continuation }) }
}

const use = async (tools: readonly Tool[], name: string, call: NativeToolCall, until: AbortSignal): Promise<ToolResult> => {
  const tool = tools.find(one => one.name === call.function.name)
  if (tool === undefined) return { success: false, error: `There is no tool ${call.function.name}. There are: ${tools.map(one => one.name).join(', ')}.` }
  try { return await inTime(tool.execute(call.function.arguments, { callerId: name, callerName: name, signal: until }), until) }
  catch (x) { until.throwIfAborted(); return { success: false, error: x instanceof Error ? x.message : String(x) } }
}
const asText = ({ success, data, error }: ToolResult): string => {
  const text = success ? JSON.stringify(data ?? null) : JSON.stringify({ error, ...(data === undefined ? {} : { data }) })
  return text.length <= RESULT ? text : `${text.slice(0, RESULT)}\n(Cut here, after ${RESULT} of ${text.length} signs. Ask for less.)`
}

/** What the assistant says at the end of the turn. It fails where no answer came. */
export const takeTurn = async ({ llm, model, effort, instructions, said, tools, name, most, until }: TurnGiven): Promise<string> => {
  const messages: Message[] = [...said], definitions = toolsToDefinitions([...tools])
  for (let asked = 1; ; asked += 1) {
    until.throwIfAborted()
    // What a model keeps for itself between two answers goes only to the same model again.
    const kept = messages.findLast(one => one.continuation !== undefined)?.continuation
    const came = await inTime(ask(llm, {
      model: kept === undefined ? model : `${kept.provider}:${kept.model}`, messages, tools: definitions, systemBlocks: [{ text: instructions, cacheable: true }],
      ...(effort === undefined ? {} : { reasoningEffort: effort }),
    }, until), until)
    if (came.toolCalls === undefined || asked >= most) {
      if (came.content.trim() === '') throw plainly(came.toolCalls === undefined ? 'the model said nothing; ask again' : `it looked ${most} times and had no answer yet; ask for less at once`)
      return came.content.trim()
    }
    messages.push({ role: 'assistant', ...came })
    // One after the other, in the order they were written: a request may stand on the one before it.
    for (const call of came.toolCalls) messages.push({ role: 'tool', content: asText(await use(tools, name, call, until)), ...(call.id === undefined ? {} : { toolCallId: call.id }), name: call.function.name })
    if (asked === most - 1) messages.push({ role: 'user', content: LAST })
  }
}
