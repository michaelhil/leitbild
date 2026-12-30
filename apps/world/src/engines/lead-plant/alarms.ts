// The alarms and trips of a unit: what the plant's own rules hold, as variables of a component for each, and what can be requested of
// them. Which come, what follows from which and when a trip can be reset is the plant's own code, which this file only calls.
import type { Data, Named } from '@leitbild/scenario'
import { mixesForH } from './laws/between.ts'
import { followsFrom } from './laws/plant/automation.ts'
import { saysNow } from './laws/plant/said.ts'
import { createProtection, type CompiledPlant, type ProtectionSnapshot, type Rule, type VariablePath } from './laws/plant-kit.ts'
import { followersOf } from './laws/projection.ts'
import { lfrRuntimeId } from './laws/sim/constants.ts'
import type { LfrUnit } from './laws/sim/unit.ts'
import standing from './standing-times.json'

/** The alarms that every ordinary trip brings, by their rules, and for how many seconds each stands at most, or that it stays: measured (tools/write-standing-times.ts). */
const STOOD: Named<unknown> = standing.stood

export const ALARM = 'lead-plant/alarm', TRIP = 'lead-plant/trip', LIST = 'lead-plant/alarms', PROTECTION = 'lead-plant/protection'
type Protection = LfrUnit['instance']['protection']
type Lifecycle = ProtectionSnapshot['alarms'][number]
/** What is requested of the alarms, as it waits until time next passes: one acknowledged, or the trips reset by their rules. */
export type Acknowledged = { readonly alarm: string; readonly from?: string }
export type Reset = { readonly reset: readonly string[] }
export type Answered = Acknowledged | Reset

const EPOCH = '1970-01-01T00:00:00.000Z' as never
export const isTrip = (rule: Rule): boolean => rule.effects.some(effect => effect.type === 'trip.enter')
/** The rules that tell of themselves when they act: each is one alarm, or one trip. */
export const alarmRules = (plant: CompiledPlant): readonly Rule[] => plant.automation.rules.filter(rule => rule.enabled && rule.effects.some(effect => effect.type !== 'writeSignal'))

export const alarmsOf = (unit: LfrUnit, id: string, secondOf: (elapsedMs: number) => number, acknowledgedFrom: ReadonlyMap<string, string>) => {
  /** From which role each was acknowledged last: the plant's own code does not hold that. */
  const from = new Map(acknowledgedFrom)
  const { instance } = unit, { plant, runtime } = instance
  const read = (path: string): number => Number(runtime.readVariable(path as VariablePath))
  const acting = () => ({ sceneId: id as never, sourceRuntimeId: lfrRuntimeId, elapsedMs: runtime.elapsedMs() })
  /** Each rule tells one thing, so each has one alarm or trip. */
  const eachOf = (of: ProtectionSnapshot): ReadonlyMap<string, Lifecycle> => new Map([...of.trips, ...of.alarms].map(one => [String(one.ruleId), one]))
  const asks = (one: Lifecycle | undefined): boolean => one !== undefined && one.occurrenceCount > 0 && !one.acknowledged

  /** Carries out in a protection what was requested, and notes from which role each was seen. With a cause goes what stands under it, as the plant says it. */
  const putIn = (into: Protection, wait: Answered, roles: Map<string, string> = from): void => {
    if ('reset' in wait) { for (const ruleId of wait.reset) into.resetActuation({ ...acting(), ruleId: ruleId as never }); return }
    const before = into.snapshot(), all = eachOf(before), one = all.get(wait.alarm)!, rules = new Map([...before.trips, ...before.alarms].map(each => [each.id, String(each.ruleId)]))
    const seen = [...(asks(one) ? [one.id] : []), ...followersOf(id, { ...instance, protection: into }, one.id, EPOCH)]
    for (const lifecycle of seen) {
      into.applyLifecycleAction({ ...acting(), id: lifecycle as never, action: 'acknowledge' })
      if (wait.from === undefined) roles.delete(rules.get(lifecycle)!); else roles.set(rules.get(lifecycle)!, wait.from)
    }
  }

  return {
    rules: new Map(alarmRules(plant).map(rule => [String(rule.id), rule])), putIn,
    /** The protection as it will be with what waits, and from which role each alarm was then seen. What waits is put into a copy: the
     *  plant's own is changed when time next passes. */
    with: (waiting: readonly Answered[]): { readonly protection: Protection; readonly roles: ReadonlyMap<string, string> } => {
      if (waiting.length === 0) return { protection: instance.protection, roles: from }
      const copy = createProtection({ system: plant, protection: plant.automation, restoredSnapshot: structuredClone(instance.protection.snapshot()) }), roles = new Map(from)
      for (const one of waiting) putIn(copy, one, roles)
      return { protection: copy, roles }
    },
    /** Those that came and that nobody has acknowledged. */
    unseen: (protection: Protection): readonly string[] => [...eachOf(protection.snapshot())].filter(([, one]) => asks(one)).map(([rule]) => rule),
    /** Every alarm and trip as it is with what waits. "follows from" is the plant's name of the cause: the engine says its component.
     *  One without a cause of its own that every ordinary trip brings follows from the first trip while that stands, if it came within half an hour after it and
     *  stands no longer than in such a trip: else it is news. */
    each: ({ protection, roles }: { readonly protection: Protection; readonly roles: ReadonlyMap<string, string> }): ReadonlyMap<string, Named<Data>> => {
      const all = eachOf(protection.snapshot()), stands = (rule: string): boolean => all.get(rule)?.active === true
      /** The alarm that stands and that this one follows from, the first of them where one follows from another. */
      const causeOf = (rule: string): string | undefined => {
        let cause = (followsFrom.get(rule) ?? []).find(stands)
        for (let next = cause, far = 0; next !== undefined && far < 8; far++) { cause = next; next = (followsFrom.get(next) ?? []).find(stands) }
        return cause
      }
      const first = protection.snapshot().trips.find(trip => trip.active && trip.firstOut), trippedMs = first?.lastActiveElapsedMs
      const expectedAfter = (rule: string, cameMs: number | undefined): string | undefined => {
        const most = Object.hasOwn(STOOD, rule) ? STOOD[rule] : undefined, after = cameMs === undefined || trippedMs === undefined ? -1 : cameMs - trippedMs
        return first === undefined || most === undefined || after < 0 || after > mixesForH * 3_600_000 || (typeof most === 'number' && runtime.elapsedMs() - cameMs! > most * 1_000) ? undefined : String(first.ruleId)
      }
      return new Map([...all].map(([rule, one]) => {
        const came = one.occurrenceCount > 0, acknowledged = !came || one.acknowledged, cause = one.active ? causeOf(rule) ?? expectedAfter(rule, one.lastActiveElapsedMs) : undefined
        return [rule, {
          standing: one.active, acknowledged, 'acknowledged from': came && acknowledged ? roles.get(rule) ?? null : null, why: came ? saysNow(rule, one.message, read) : '',
          since: one.lastActiveElapsedMs === undefined ? null : secondOf(one.lastActiveElapsedMs),
          'gone at': one.active || one.lastClearedElapsedMs === undefined ? null : secondOf(one.lastClearedElapsedMs),
          times: one.occurrenceCount, 'follows from': cause ?? null, ...(one.kind === 'trip' ? { 'came first': one.active && one.firstOut } : {}),
        }]
      }))
    },
  }
}
