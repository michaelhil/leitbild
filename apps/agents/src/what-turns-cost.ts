// What the turns of the assistant cost: counted at the model's port, and written down, one line of JSON for each turn. Never what was
// said, and never a person's name. The sum of the day is told in the log after each turn.

import { appendFile, mkdir, readFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { ChatResponse, LLMProvider, StreamChunk } from './core/types/llm.ts'

export type Used = {
  /** Which model answered; where another one took over, all of them. Where none did: the one that was asked. */
  readonly model: string
  /** How often a model was asked, also where no answer came. */
  readonly calls: number
  /** Tokens, as the provider counts them: read, written by the model, and, of the prompt, taken from its cache and written into it. */
  readonly in: number; readonly out: number; readonly cached: number; readonly written: number
  /** What the provider said it billed, and of how many of the calls it said so. Of the others nobody here knows it. */
  readonly dollars: number; readonly reported: number
}
export type Turn = Used & {
  readonly by: 'conversation' | 'in a role'
  /** The name of the conversation, or of the AI without the name of its person. */
  readonly name: string
  readonly session?: string
  readonly seconds: number
  readonly failed?: string
}
/** Told each turn once it is over. It never fails: no answer waits on what it cost. */
export type TellsCost = (turn: Turn) => Promise<void>

type Call = { asked: string; answered?: string; tokens?: ChatResponse['tokensUsed']; dollars?: number }
/** The same model, and what it used since that was last taken. What a call used counts as soon as it is told, so also where the call
 *  fails after it. A call that is cut off before that counts as a call that nobody billed. */
export const countsUse = (llm: LLMProvider, model: string): { readonly llm: LLMProvider; taken(): Used } => {
  let calls: Call[] = []
  const begins = (asked: string): Call => { const call: Call = { asked }; calls.push(call); return call }
  const hears = (call: Call, { model: answered, tokensUsed, billing }: Pick<StreamChunk, 'model' | 'tokensUsed' | 'billing'>): void => {
    if (answered !== undefined) call.answered = answered
    if (tokensUsed !== undefined) call.tokens = tokensUsed
    if (billing?.costUsd !== undefined) call.dollars = billing.costUsd
  }
  const { stream } = llm
  return {
    llm: {
      ...llm,
      chat: async request => { const call = begins(request.model), came = await llm.chat(request); hears(call, came); return came },
      ...(stream === undefined ? {} : {
        stream: async function* (request, until) {
          const call = begins(request.model)
          for await (const part of stream(request, until)) { hears(call, part); yield part }
        },
      }),
    },
    taken: () => {
      const all = calls, sum = (of: (call: Call) => number | undefined): number => all.reduce((sofar, call) => sofar + (of(call) ?? 0), 0)
      const answered = new Set(all.flatMap(call => (call.tokens === undefined ? [] : [call.answered ?? call.asked])))
      calls = []
      return {
        model: answered.size === 0 ? model : [...answered].join(', '), calls: all.length,
        in: sum(({ tokens }) => tokens?.prompt), out: sum(({ tokens }) => tokens?.completion), cached: sum(({ tokens }) => tokens?.cacheRead), written: sum(({ tokens }) => tokens?.cacheCreation),
        dollars: rounded(sum(({ dollars }) => dollars)), reported: all.filter(({ dollars }) => dollars !== undefined).length,
      }
    },
  }
}
/** Sums of small numbers, without what adding them up leaves behind the last digit that says something. */
const rounded = (dollars: number): number => Math.round(dollars * 1e8) / 1e8

type Day = { readonly day: string; readonly turns: number; readonly calls: number; readonly reported: number; readonly dollars: number }
const nothing = (day: string): Day => ({ day, turns: 0, calls: 0, reported: 0, dollars: 0 })
const more = (sum: Day, { calls, reported, dollars }: Pick<Used, 'calls' | 'reported' | 'dollars'>): Day =>
  ({ day: sum.day, turns: sum.turns + 1, calls: sum.calls + calls, reported: sum.reported + reported, dollars: rounded(sum.dollars + dollars) })
/** A day is one of UTC, as `at` says it. */
const dayOf = (at: string): string => at.slice(0, 10)
const failure = (x: unknown): string => (x instanceof Error ? x.message : String(x))

/** Writes into the file, one line after the other. It is read once, here, so that a program started anew goes on with the sum of the day.
 *  One writer for a program: everything that asks a model for the assistant is given the same. */
export const costsWrittenIn = async (file: string, { now = Date.now, tell }: { readonly now?: () => number; readonly tell: (words: string) => void }): Promise<{ readonly wrote: TellsCost; today(): Day }> => {
  const today = (): string => dayOf(new Date(now()).toISOString())
  let sum = nothing(today()), last: Promise<void> = Promise.resolve(), isCut = false
  try {
    const text = await readFile(file, 'utf8')
    // A program that ended hard may have left half a line. It stays, and the next one begins on a line of its own.
    isCut = text !== '' && !text.endsWith('\n')
    let unread = 0
    for (const line of text.split('\n')) {
      if (line.trim() === '') continue
      try {
        const { at, calls, reported, dollars } = JSON.parse(line) as Turn & { readonly at: string }
        if (typeof at !== 'string' || ![calls, reported, dollars].every(Number.isFinite)) unread += 1
        else if (dayOf(at) === sum.day) sum = more(sum, { calls, reported, dollars })
      } catch { unread += 1 }
    }
    if (unread > 0) tell(`${unread} lines of ${file} cannot be read, and are not in the sum of the day`)
  } catch (x) { if ((x as { readonly code?: string }).code !== 'ENOENT') tell(`${file} could not be read, so the sum of the day begins at 0: ${failure(x)}`) }

  const write = async ({ by, name, session, model, calls, in: read, out, cached, written, dollars, reported, seconds, failed }: Turn): Promise<void> => {
    const at = new Date(now()).toISOString()
    if (dayOf(at) !== sum.day) sum = nothing(dayOf(at))
    sum = more(sum, { calls, reported, dollars })
    try {
      await mkdir(dirname(file), { recursive: true })
      // Name by name: nothing is written that is not listed here.
      const line = JSON.stringify({ at, by, name, session, model, calls, in: read, out, cached, written, dollars, reported, seconds, failed })
      await appendFile(file, `${isCut ? '\n' : ''}${line}\n`, { mode: 0o600 })
      isCut = false
    } catch (x) {
      // Part of the line may be there.
      isCut = true
      tell(`what a turn cost was not written down: ${failure(x)}`)
    }
    tell(`${sum.day}: ${sum.turns} turns, ${sum.dollars.toFixed(4)} dollars, as billed for ${sum.reported} of ${sum.calls} calls of a model`)
  }
  return {
    today: () => (sum.day === today() ? sum : nothing(today())),
    wrote: turn => { last = last.then(() => write(turn)); return last },
  }
}
