// The alarms and trips of a unit: what the plant's protection holds, as variables of a component for each, and what can be requested of
// them. Which come, when one can be reset and what it holds is the plant's own code, which this file only calls.
import type { Data, Named, Refusal } from '@leitbild/scenario'
import { expectedAfterGroup } from '../../plugins/process-plant/ic/alarm-philosophy.ts'
import type { CompiledProcessPlant } from '../../plugins/process-plant/plant-compiler.ts'
import { resetContextFor } from '../../plugins/process-plant/operations/instance-ports.ts'
import { actuationResets, resetRefusal } from '../../plugins/process-plant/operations/actuation-reset.ts'
import { createProcessPlantProtectionRunner, type ProcessPlantIcRule, type ProcessPlantIcSnapshot, type ProcessPlantProtectionRunner, type ProcessPlantRuntime } from '../../plugins/process-plant/runtime/index.ts'
import type { ProcessPlantRuntimeInstance } from '../../plugins/process-plant/runtime-instance.ts'
import standing from './standing-times.json'

/** For how many seconds an alarm that is expected after a trip stands at most in an ordinary one, by its rule, or that it stays: measured (tools/write-standing-times.ts). */
const STOOD: Named<unknown> = standing.stood

export const ALARM = 'plant/alarm', TRIP = 'plant/trip'
type Lifecycle = ProcessPlantIcSnapshot['alarms'][number]
/** What is requested of an alarm, as it waits until time next passes. */
export type Answered = { readonly alarm: string; readonly does: 'acknowledge' | 'reset' | 'shelve' | 'unshelve'; readonly seconds?: number; readonly from?: string }

const tellsOf = (rule: ProcessPlantIcRule) => rule.effects.flatMap(effect => (effect.type === 'writeSignal' ? [] : [effect]))
export const isTrip = (rule: ProcessPlantIcRule): boolean => tellsOf(rule).some(effect => effect.type === 'trip.enter')
/** The rules of the plant's protection that tell of themselves when they act: each is one alarm, or one trip. */
export const alarmRules = (plant: CompiledProcessPlant): readonly ProcessPlantIcRule[] => plant.automation.rules.filter(rule => rule.enabled && tellsOf(rule).length > 0)

/** Why something is so, by the variable that says so: the first trip of its group that stood when it became so. */
export const CAUSES: { readonly [definition: string]: { readonly variable: string; readonly so: string; readonly group: string } } = {
  'plant/reactor': { variable: 'tripped-by', so: 'tripped', group: 'reactor-trip' },
  'plant/steam': { variable: 'turbine-tripped-by', so: 'turbine-tripped', group: 'turbine-trip' },
  'plant/safety': { variable: 'started-by', so: 'safety-injection', group: 'safety-injection' },
}
const NO_TRIP = 'No trip of the protection: it was ordered, or it failed.'

const no = (why: string, instead: string): Refusal => ({ done: false, why, instead })

export const alarmsOf = (unit: ProcessPlantRuntimeInstance, secondOf: (elapsedMs: number) => number, acknowledgedFrom: ReadonlyMap<string, string>) => {
  /** From which role each was acknowledged last: the plant's own code does not hold that. */
  const from = new Map(acknowledgedFrom)
  const { plant, runtime } = unit, rules = new Map(alarmRules(plant).map(rule => [String(rule.id), rule]))
  const eachOf = (of: ProcessPlantIcSnapshot): ReadonlyMap<string, readonly Lifecycle[]> => {
    const out = new Map<string, Lifecycle[]>()
    for (const one of [...of.trips, ...of.alarms]) { const all = out.get(one.ruleId); if (all === undefined) out.set(one.ruleId, [one]); else all.push(one) }
    return out
  }
  const came = (one: Lifecycle): boolean => one.occurrenceCount > 0
  const latest = (times: readonly (number | undefined)[]): Data => { const said = times.filter(time => time !== undefined); return said.length === 0 ? null : secondOf(Math.max(...said)) }

  /** Carries out in a protection what was requested of an alarm. */
  const putIn = (into: ProcessPlantProtectionRunner, { alarm, does, seconds, from: role }: Answered): void => {
    if (into === unit.protection && (does === 'acknowledge' || does === 'shelve')) { if (role === undefined) from.delete(alarm); else from.set(alarm, role) }
    const now = { elapsedMs: runtime.elapsedMs(), sceneId: unit.plant.id as never, sourceRuntimeId: unit.plant.id }
    if (does === 'reset') { into.resetActuation({ ...now, ruleId: alarm }); return }
    for (const one of eachOf(into.snapshot()).get(alarm)!) if (does !== 'acknowledge' || (came(one) && !one.acknowledged))
      into.applyLifecycleAction({ ...now, id: one.id, action: does, ...(seconds === undefined ? {} : { shelveDurationMs: seconds * 1_000 }) })
  }

  return {
    rules, putIn,
    /** The protection as it will be with what waits. What waits is put into a copy: the plant's own is changed when time next passes. */
    with: (waiting: readonly Answered[]): ProcessPlantProtectionRunner => {
      if (waiting.length === 0) return unit.protection!
      const copy = createProcessPlantProtectionRunner({ system: plant, protection: plant.automation, restoredSnapshot: structuredClone(unit.protection!.snapshot()) })
      for (const one of waiting) putIn(copy, one)
      return copy
    },
    /** Those that came and that nobody has acknowledged. */
    unseen: (protection: ProcessPlantProtectionRunner): readonly string[] =>
      [...eachOf(protection.snapshot())].filter(([, all]) => all.some(one => came(one) && !one.acknowledged)).map(([rule]) => rule),
    /** Why it cannot be done now, or nothing. `now`: the plant as it will be with the orders that wait. */
    refusal: ({ alarm, does }: Answered, protection: ProcessPlantProtectionRunner, now: ProcessPlantRuntime): Refusal | undefined => {
      const rule = rules.get(alarm)!, snapshot = protection.snapshot(), all = eachOf(snapshot).get(alarm)!
      if (does === 'acknowledge') return all.some(one => came(one) && !one.acknowledged) ? undefined : no('There is nothing to acknowledge: it has not come, or it was acknowledged.', 'Look at it: "standing" and "since" say how it is.')
      if (does === 'unshelve') return all.some(one => one.shelved) ? undefined : no('It is not shelved.', 'Look at it: "shelved until" says until when it is.')
      if (does === 'shelve') return undefined
      if (isTrip(rule)) { const why = resetRefusal(plant, snapshot, alarm, resetContextFor({ ...unit, runtime: now, protection })); return why === null ? undefined : no(why, 'Remove first what the reason names, and look at "can be reset".') }
      if (!rule.latch) return no('It needs no reset: it goes when what raised it is gone.', 'Request "acknowledge" of it.')
      return all.some(one => one.resettable) ? undefined : no(all.some(one => one.active) ? 'What raised it still holds.' : 'It does not stand: there is nothing to reset.', 'Look at "can be reset".')
    },
    /** Every alarm and trip as it is with what waits. "follows from" is the plant's name of the trip that brings it in as a rule, where it came last within
     *  the time in which the plant's own rule expects it to come: it stays with that trip while the trip stands, whether it stands itself or has gone. One
     *  that comes again later is news. So is one that stands longer than in an ordinary trip, or that no ordinary trip brings and that stands when the
     *  time of the plant's rule is over: it follows from nothing then, and "expected after" names the trip. The engine says its component. */
    each: (waiting: readonly Answered[], protection: ProcessPlantProtectionRunner): ReadonlyMap<string, Named<Data>> => {
      const roles = new Map<string, string | undefined>([...from, ...waiting.filter(one => one.does === 'acknowledge' || one.does === 'shelve').map(one => [one.alarm, one.from] as const)])
      const snapshot = protection.snapshot(), resets = new Map(actuationResets(plant, snapshot, resetContextFor({ ...unit, protection })).map(one => [one.ruleId, one]))
      const lifecycles = [...snapshot.trips, ...snapshot.alarms]
      const causeOf = (id: string, counted: readonly Lifecycle[], at?: number): string | null => {
        const groups = new Set(counted.map(one => expectedAfterGroup(plant, one, lifecycles, at ?? one.lastActiveElapsedMs ?? 0)?.id)), [group] = groups
        if (groups.size !== 1 || group === undefined) return null
        const cause = snapshot.trips.find(one => one.active && one.firstOut && one.annunciator?.firstOutGroup === group)?.ruleId
        return cause === undefined || cause === id ? null : cause
      }
      const now = runtime.elapsedMs()
      /** It stands, and for longer than is expected of it after that trip. */
      const isLate = (id: string, standing: readonly Lifecycle[]): boolean => {
        const most = Object.hasOwn(STOOD, id) ? STOOD[id] : undefined
        if (standing.length === 0 || most === 'stays') return false
        return typeof most === 'number' ? now - Math.max(...standing.map(one => one.lastActiveElapsedMs ?? now)) > most * 1_000 : causeOf(id, standing, now) === null
      }
      return new Map([...eachOf(snapshot)].map(([id, all]) => {
        const standing = all.filter(one => one.active), counted = standing.length > 0 ? standing : all.filter(came), reset = resets.get(id), shelved = all.find(one => one.shelved)
        const cause = causeOf(id, counted), late = cause !== null && isLate(id, standing)
        // One that never came asks for nothing: it counts as acknowledged.
        const acknowledged = counted.every(one => one.acknowledged)
        return [id, {
          standing: standing.length > 0, acknowledged, 'acknowledged from': counted.length > 0 && acknowledged ? roles.get(id) ?? null : null, why: counted[0]?.message ?? '',
          since: latest(all.map(one => one.lastActiveElapsedMs)), 'gone at': standing.length > 0 ? null : latest(all.map(one => one.lastClearedElapsedMs)), times: Math.max(...all.map(one => one.occurrenceCount)),
          'came first': standing.some(one => one.firstOut), 'follows from': late ? null : cause, 'expected after': late ? cause : null, 'shelved until': shelved?.shelvedUntilElapsedMs === undefined ? null : secondOf(shelved.shelvedUntilElapsedMs),
          'can be reset': isTrip(rules.get(id)!) ? reset?.offered === true : all.some(one => one.resettable), ...(isTrip(rules.get(id)!) ? { 'not reset because': reset?.reason ?? null } : {}),
        }]
      }))
    },
    /** Why something became so just now: the trip of the group that stood first, or the last of those that stand. */
    cause: (group: string): string => {
      const standing = unit.protection!.snapshot().trips.filter(one => one.active && one.annunciator?.firstOutGroup === group)
      const one = standing.find(trip => trip.firstOut) ?? standing.sort((a, b) => b.lastActiveElapsedMs! - a.lastActiveElapsedMs!)[0]
      return one === undefined ? NO_TRIP : `${one.title}: ${one.message}`
    },
  }
}
