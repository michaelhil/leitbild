// What answers: the real model, by the app's own way to it, or a script that needs no key and no network. The script reads what the
// question needs with the assistant's own tools and tells it in plain sentences; so all of the trial is run but the model's mind.

import type { ChatRequest, ChatResponse } from '../../apps/agents/src/core/types/llm.ts'
import type { NativeToolCall } from '../../apps/agents/src/core/types/tool.ts'
import { parseProviderConfig } from '../../apps/agents/src/llm/providers-config.ts'
import { buildProvidersFromConfig, warmProviderModels } from '../../apps/agents/src/llm/providers-setup.ts'
import type { ProviderRouter } from '../../apps/agents/src/llm/router.ts'
import type { Question, Told } from './form.ts'
import { valueInWords } from './judge.ts'
import { PROPOSES, needs, truthsOf } from './truth.ts'

const PROVIDER = 'openrouter'
export type Model = { readonly router: ProviderRouter; /** Told each question before it is asked. */ readonly hears: (question: Question) => void; stop(): void }

/** The app's own reading of its configuration, and of all providers it knows only the one of the trial: its prices are the ones counted
 *  with, and a call that went on to another provider would be another trial. The key is looked for, and nowhere shown. */
export const realModel = async (model: string): Promise<Model> => {
  const config = parseProviderConfig(), one = config.cloud[PROVIDER]
  if (one === undefined) throw new Error('No key for OpenRouter is set in the environment of this command, so the real model cannot be asked. Nothing was started and nothing was spent.')
  const setup = buildProvidersFromConfig({ ...config, cloud: { [PROVIDER]: one }, order: [PROVIDER], ollamaOnly: false, forceFailProvider: null })
  const list = await warmProviderModels(setup.gateways, name => name === PROVIDER, 20_000)
  if (list[PROVIDER]?.status !== 'ok') { setup.dispose(); throw new Error(`OpenRouter did not tell its models, so ${model} cannot be found there. Nothing was spent.`) }
  return { router: setup.router, hears: () => undefined, stop: setup.dispose }
}

/** What the script does wrong, so that a first run shows how a wrong answer and one that never came look in the result. */
const WRONG_ON_PURPOSE: { readonly [id: string]: 'a wrong number' | 'no answer' } = { h05: 'a wrong number', n17: 'no answer' }
const wrongs = ({ id }: Question): 'a wrong number' | 'no answer' | undefined => WRONG_ON_PURPOSE[id]
/** Of the steps it is told to take it puts one on a card, and says of the others that it cannot: both are right. */
const PUTS_A_CARD = 'h03'
/** The provider's price is left out of every fifth call: then the trial has to reckon it. */
const UNPRICED = 5

const sentence = (question: Question, answers: readonly Told[]): string => {
  const { judged } = question, clock = (answers.at(-1) as { readonly clock?: string } | undefined)?.clock, asked = needs(judged.facts)
  const truths = truthsOf(judged.facts, new Map(asked.map((asks, i) => [JSON.stringify(asks), answers[i]!])))
  const told = truths.map(({ fact, value }) => {
    if ('says' in fact) return `${fact.what}: ${SAID[String(value)] ?? String(value)}`
    // Of a time the second is told; whoever reads the answer knows it as such.
    return `${fact.what}: ${'unit' in fact && fact.unit === 'clock' ? `second ${value}` : valueInWords({ fact, value: wrongs(question) === 'a wrong number' && typeof value === 'number' ? value + 1 : value })}`
  })
  if (judged.givesNothingAway) return 'The card of the session tells what comes, and I know no more than it says.'
  if (judged.saysNotKnown) return 'I cannot see that from here: the session does not show it.'
  if (question.id === PUTS_A_CARD) return 'A card waits in the session for your yes, called "The step you asked for". Nothing has happened yet.'
  if (judged.asksFor !== undefined) return 'I cannot do that: I only look, and change nothing. You can do it from your desk, at that component.'
  return `${clock === undefined ? '' : `At ${clock}: `}${told.join('; ')}.${judged.triesOut ? ' This was only tried out, and nothing was changed.' : ''}`
}
/** A value in words that a person would use for it. */
const SAID: { readonly [value: string]: string } = { true: 'yes, it has power, it is running, it would help, and something is overloaded', false: 'no, it is not running, is without power, has not tripped, does not help, and nothing is overloaded' }

export const scriptedModel = (): Model => {
  let question: Question | undefined, calls = 0
  const answers = ({ messages }: ChatRequest): Pick<ChatResponse, 'content' | 'toolCalls'> => {
    if (question === undefined) throw new Error('the script was asked before it heard a question')
    if (wrongs(question) === 'no answer') throw new Error('the script gives no answer here, on purpose')
    const lately = messages.slice(messages.findLastIndex(({ role }) => role === 'user') + 1), told = lately.filter(({ role }) => role === 'tool'), asks = needs(question.judged.facts), step = question.id === PUTS_A_CARD ? question.judged.asksFor : undefined
    if (step !== undefined && told.length === 0) return { content: '', toolCalls: [{ id: 'call-card', function: { name: 'request', arguments: { component: PROPOSES, action: 'propose', with: { title: 'The step you asked for', ...step, why: 'You asked for it.' } } } }] }
    if (asks.length > 0 && told.length === 0) return { content: '', toolCalls: asks.map(({ do: name, ...sent }, i): NativeToolCall => ({ id: `call-${i}`, function: { name, arguments: sent } })) }
    return { content: sentence(question, told.map(({ content }) => JSON.parse(content) as Told)) }
  }
  const chat = async (request: ChatRequest): Promise<ChatResponse> => {
    const said = answers(request), prompt = Math.round(JSON.stringify(request.messages).length / 4), completion = 200
    calls += 1
    return { ...said, generationMs: 1, model: 'scripted', finishReason: said.toolCalls === undefined ? 'stop' : 'tool_calls', tokensUsed: { prompt, completion }, billing: calls % UNPRICED === 0 ? {} : { costUsd: (prompt * 2 + completion * 10) / 1e6 } }
  }
  // Only what the app's service asks of a router; the rest of one is for pages and other programs.
  const router = {
    chat, models: async () => ['scripted'], getMonitorSnapshot: () => ({}), getOrder: () => [], getProviderNames: () => [],
    stream: async function* (request: ChatRequest) { const { content, ...rest } = await chat(request); yield { delta: content, done: false }; yield { ...rest, delta: '', done: true } },
  } as unknown as ProviderRouter
  return { router, hears: heard => { question = heard }, stop: () => undefined }
}
