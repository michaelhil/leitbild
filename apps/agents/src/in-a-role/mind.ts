// The mind of an AI in a session: a model with the four tools, and one conversation in which it remembers what it was told and what it
// said. A turn of it is a turn of the assistant (conversation/turn.ts). Which model it is, and what a turn of it costs, is the app's;
// here it is a port, so that a test gives a script.

import { takeTurn } from '../conversation/turn.ts'
import { inFull, inWords } from '../conversation/why-not.ts'
import type { ChatRequest, LLMProvider, ReasoningEffort } from '../core/types/llm.ts'
import { DEFAULT_REASONING_EFFORT } from '../llm/models/catalog.ts'
import { type Send, createSessionTools } from '../tools/built-in/session-tools.ts'
import { type TellsCost, countsUse } from '../what-turns-cost.ts'
import { LIMITS, type Limits } from './limits.ts'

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
type Remembered = ChatRequest['messages'][number]
type Options = {
  /** How long the model thinks; left to the provider it would be longer, and dearer. */
  readonly effort?: ReasoningEffort
  /** Told what each turn cost that asked the model. */
  readonly cost?: TellsCost
  readonly limits?: Pick<Limits, 'sends' | 'remembers'>
  /** Told in full, for the log, why a turn came to nothing. */
  readonly tell?: (words: string) => void
}

/** The newest of it, whole texts of so many signs together. What it was told last is always there. */
const newest = (all: readonly Remembered[], most: number): readonly Remembered[] => {
  let signs = 0
  const from = all.findLastIndex((one, i) => { signs += one.content.length; return signs > most && i < all.length - 1 })
  return all.slice(from + 1)
}

export const assistantMind = (llm: LLMProvider, model: string, { effort = DEFAULT_REASONING_EFFORT, cost, limits = LIMITS, tell }: Options = {}): MakeMind => ({ name, for: person, session, persona, send }) => {
  const counts = countsUse(llm, model), tools = createSessionTools(() => send), closed = new AbortController()
  // Who sent it out has a name, and no person's name is written down.
  const itself = name.slice(0, -` for ${person}`.length)
  let remembers: readonly Remembered[] = []
  return {
    wake: async (from, told, until) => {
      if (until.aborted) return { failed: String(until.reason) }
      const stops = AbortSignal.any([until, closed.signal]), began = performance.now()
      remembers = newest([...remembers, { role: 'user', content: `[${from}]: ${told}` }], limits.remembers)
      let came: Said, why: string | undefined
      try {
        // It is held to so many messages, and is asked once more after the first that is refused for that, and once for its last words.
        const said = await takeTurn({ llm: counts.llm, model, effort, instructions: persona, said: remembers, tools, name, most: limits.sends + 2, until: stops })
        remembers = [...remembers, { role: 'assistant', content: said }]
        came = { said }
      } catch (x) {
        came = { failed: stops.aborted ? String(stops.reason) : inWords(x) }
        why = stops.aborted ? 'it was stopped before it was done' : inWords(x)
        if (!stops.aborted) tell?.(`a turn of ${itself} in ${session} came to nothing: ${inFull(x)}`)
      }
      const used = counts.taken()
      if (used.calls > 0) await cost?.({ by: 'in a role', name: itself, session, ...used, seconds: Math.round((performance.now() - began) / 100) / 10, ...(why === undefined ? {} : { failed: why }) })
      return came
    },
    close: () => closed.abort('it is over'),
  }
}
