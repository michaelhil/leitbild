// The AIs in sessions as this program runs them: with real time, the Host, the server of the sessions and the assistant's model.

import { checkingKey, whoIs } from '@leitbild/scenario'
import { type AIs, createAIs } from './all.ts'
import { createAsking, lettingInAt } from './asking.ts'
import { LIMITS } from './limits.ts'
import type { MakeMind } from './mind.ts'
import type { Clock } from './one.ts'
import { wayTo } from './way.ts'
import { writtenIn } from './written-down.ts'

const real: Clock = {
  now: () => performance.now() / 1000,
  after: (seconds, does) => { const waits = setTimeout(does, seconds * 1000); return () => clearTimeout(waits) },
}
export type HereGiven = {
  /** Where the Host lets an AI in, and where the server of the sessions takes messages. */
  readonly host: string; readonly messages: string
  /** The key proofs are checked with, as the server of the sessions has it. */
  readonly checking: string
  readonly makeMind: MakeMind
  /** The file in which is written which AI has which role. */
  readonly file: string
  readonly tell: (words: string) => void
}
/** `answers` is to be asked for every request that comes; `stop` before the program ends, so that no role stays taken. */
export const runAIs = async ({ host, messages, checking, makeMind, file, tell }: HereGiven): Promise<{ readonly answers: (request: Request) => Promise<Response | undefined>; stop(): Promise<void> }> => {
  const key = await checkingKey(checking), ais: AIs = createAIs({ clock: real, limits: LIMITS, makeMind, written: await writtenIn(file), tell }), ticks = setInterval(() => void ais.tick(), 1000)
  return {
    answers: createAsking({ ais, whoIs: request => whoIs(request, key, Date.now()), letIn: lettingInAt(host, messages, real.now), wayOf: proof => wayTo(messages, proof) }),
    stop: async () => { clearInterval(ticks); await ais.stop() },
  }
}
