// The part of a plugin's runtime that follows the scene's clock, for one that steps a law at a fixed pace: it looks at the clock ten times a
// second, steps until the law is there but never for long at a time, tells about it once a second, and saves every ten seconds.
import { nowIso, type IsoTimestamp, type SimulationClockState } from '../core/model/index.ts'
import type { PluginRuntimeHealth, PluginRuntimeStateStore } from './protocol.ts'
import { createRuntimeStateWriter } from './runtime-state-writer.ts'

/** ms: how often it looks at the scene's clock, how long one round of steps may take before the server goes on, how often it tells, and how often it saves. */
const LOOK_MS = 100, ROUND_MS = 25, TELL_MS = 1_000, SAVE_MS = 10_000

export interface SceneStepper {
  /** Saves where it begins, so that a scene opened again before anything has happened finds its beginning, and follows the clock from here on. */
  readonly begin: () => Promise<void>
  /** Steps to the moment of a clock that is set by hand, and tells. */
  readonly advanceTo: (to: SimulationClockState) => Promise<void>
  readonly save: () => Promise<void>
  /** Why it has stopped, when a step or a save has failed: it steps no more. */
  readonly failed: () => string | undefined
  readonly health: () => ReadonlyArray<PluginRuntimeHealth>
  readonly close: () => Promise<void>
}

export const createSceneStepper = <T>(config: {
  readonly runtimeId: string
  /** What stopped, in the log and the health report: "The vessels". */
  readonly label: string
  readonly clock: { readonly read: () => SimulationClockState }
  readonly startsAt: IsoTimestamp
  readonly stepMs: number
  /** ms since the scene began that the law has reached; `step` takes it `stepMs` on. */
  readonly reachedMs: () => number
  readonly step: () => void
  /** Called when it has moved, once a second at most, and once when it has failed. */
  readonly tell: () => void
  readonly store?: PluginRuntimeStateStore
  /** The state as plain data of its own: it is written after the law has gone on. */
  readonly readState: () => T
}): SceneStepper => {
  const beganAtMs = Date.parse(config.startsAt), sinceBegin = (clock: SimulationClockState): number => Date.parse(clock.currentTime) - beganAtMs
  let failed: string | undefined, lastGoodAt = nowIso(), toldAt = 0, closed = false, interval: ReturnType<typeof setInterval> | undefined
  const fail = (error: unknown): void => {
    if (failed !== undefined) return
    failed = error instanceof Error ? error.message : String(error)
    console.error(`${config.label}:`, error)
    config.tell()
  }
  const writer = createRuntimeStateWriter({ ...(config.store === undefined ? {} : { store: config.store }), readState: config.readState, delayMs: SAVE_MS, label: config.label, onError: fail })
  /** Steps towards a moment for one round; whether it is there. */
  const round = (targetMs: number): boolean => {
    const until = performance.now() + ROUND_MS
    while (config.reachedMs() + config.stepMs <= targetMs && performance.now() < until) config.step()
    return config.reachedMs() + config.stepMs > targetMs
  }
  const look = (): void => {
    if (closed || failed !== undefined) return
    try {
      const before = config.reachedMs()
      round(sinceBegin(config.clock.read()))
      if (config.reachedMs() !== before) {
        writer.scheduleSave()
        if (Date.now() - toldAt >= TELL_MS) { toldAt = Date.now(); config.tell() }
      }
      lastGoodAt = nowIso()
    } catch (error) { fail(error) }
  }
  return {
    begin: async () => { await writer.saveNow(); interval = setInterval(look, LOOK_MS) },
    advanceTo: async to => {
      const targetMs = sinceBegin(to)
      try { while (!closed && failed === undefined && !round(targetMs)) await new Promise(resolve => setTimeout(resolve, 0)) } catch (error) { fail(error) }
      if (!closed && failed === undefined) config.tell()
    },
    save: writer.saveNow,
    failed: () => failed,
    health: () => [{
      runtimeId: config.runtimeId, state: failed === undefined ? 'ready' : 'failed', failureCount: failed === undefined ? 0 : 1, lastSuccessfulInteractionAt: lastGoodAt,
      ...(failed === undefined ? {} : { lastFailure: { at: lastGoodAt, operation: config.label, message: failed } }),
    }],
    close: async () => { closed = true; clearInterval(interval); await writer.close() },
  }
}
