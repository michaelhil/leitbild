// When a unit will be at each stop of its plan, as things are. Where it goes now the law tells itself; the way to each stop after that is asked of
// what tells the ways on the roads, once for as long as the plan is the same, and is laid behind what the unit does before it: turning out, its time
// at a call, handing over. Where one of these has no end that can be told, the stops after it have no time.
import type { GeoJsonPoint } from '../../core/model/index.ts'
import type { RoutingAdapter } from '../../routing/protocol.ts'
import { setRouteImpacts } from '../../plugins/fieldwork/engine/engine.ts'
import { arrivalInS, legUnderWay } from '../../plugins/fieldwork/engine/estimates.ts'
import { motionOf, unitTypeOf, type EngineState, type UnitRecord } from '../../plugins/fieldwork/engine/model.ts'
import { paceOf } from '../../plugins/fieldwork/engine/movement.ts'
import { patch } from '../../plugins/fieldwork/engine/values.ts'
import { etasFrom } from '../../plugins/fieldwork/eta.ts'
import { stopPoint } from '../../plugins/fieldwork/situation/estimates.ts'
import { capabilityOf } from '../../plugins/fieldwork/unit-capabilities.ts'
import type { Run, Trips } from './run.ts'
import { signOf } from './setup.ts'

type Step = UnitRecord['orders'][number]
type Known = readonly [unit: string, trips: Trips]
/** After so many seconds of the session a way that could not be told is asked for again. */
const AGAIN_AFTER = 60

/** For each stop the two ends of the way to it; nothing for the one it goes to now, and for one that moves it nowhere. */
const endsOf = (law: EngineState, unit: UnitRecord): readonly ({ readonly from: GeoJsonPoint; readonly to: GeoJsonPoint } | undefined)[] => {
  let from = motionOf(law, unit.id).point
  return unit.orders.map((step, at) => {
    const to = stopPoint(law, step.target), ends = to === undefined || (at === 0 && step.state === 'active') ? undefined : { from, to }
    from = to ?? from
    return ends
  })
}
/** The run with the time of each way between the stops that wait, at full speed. Of a plan that is the same nothing is asked again. */
export const timed = async (run: Run, routing: RoutingAdapter): Promise<Run> => {
  const { law } = run
  const all = await Promise.all([...law.units.values()].flatMap((unit): readonly (Known | Promise<Known>)[] => {
    if (!unit.orders.some(({ state }) => state === 'queued') || capabilityOf(unitTypeOf(law.catalog, unit), 'mobility') === undefined) return []
    const ends = endsOf(law, unit), sign = signOf([unit.unitType, unit.values, ends]), has = run.trips[unit.id]
    if (has?.sign === sign && (has.again === undefined || law.timeMs < has.again)) return [[unit.id, has]]
    // What slows it, and whether it stands, is another every moment: that is laid over it where the times are told.
    const free = patch(unit, { held: undefined }), full = setRouteImpacts(law, unit.id, [])
    return [(async (): Promise<Known> => {
      const seconds = await Promise.all(ends.map(async one => {
        const eta = one === undefined ? undefined : (await etasFrom(full, free, one.from, [{ point: one.to, turnoutS: 0 }], routing))[0]
        return eta === undefined || eta.kind === 'unavailable' ? null : eta.seconds
      }))
      return [unit.id, { sign, seconds, ...(ends.some((one, at) => one !== undefined && seconds[at] === null) ? { again: law.timeMs + AGAIN_AFTER * 1_000 } : {}) }]
    })()]
  }))
  return all.length === Object.keys(run.trips).length && all.every(([id, one]) => run.trips[id] === one) ? run : { ...run, trips: Object.fromEntries(all) }
}

/** The seconds until it is done at a stop that it reaches in so many. Not told: it has no end that can be told, or the desk is to find out for
 *  itself what a call needs, and a time would say that this unit is of use there. */
const doneIn = (law: EngineState, unit: UnitRecord, { kind, target }: Step, there: number): number | undefined => {
  if ('taskId' in target) return law.catalog.config.needsHidden === true ? undefined : there + (capabilityOf(unitTypeOf(law.catalog, unit), 'service')?.['on-scene-time'] ?? 0)
  if ('trackId' in target) return undefined
  const site = kind === 'deliver' && 'siteId' in target ? law.units.get(target.siteId) : undefined
  return there + (site === undefined ? 0 : capabilityOf(unitTypeOf(law.catalog, site), 'receiving')?.['handover-time'] ?? 0)
}
/** The seconds until it is done where it is now: at a call or handing over, when that phase ends. */
const leftHere = (law: EngineState, unit: UnitRecord, step: Step): number | undefined => {
  if (unit.phase !== 'on-task' && unit.phase !== 'at-site') return doneIn(law, unit, step, 0) === undefined ? undefined : 0
  if (unit.phaseDueMs === undefined || (unit.phase === 'on-task' && law.catalog.config.needsHidden === true)) return undefined
  return Math.max(0, (unit.phaseDueMs - law.timeMs) / 1_000)
}
/** For each stop of its plan the seconds until the unit is there, as things are. Not set: it is there, or nobody can tell. */
export const arrivalsOf = ({ law, trips }: Pick<Run, 'law' | 'trips'>, unit: UnitRecord): readonly (number | undefined)[] => {
  const ways = trips[unit.id]?.seconds ?? [], pace = paceOf(unit, motionOf(law, unit.id).impacts), turnsOut = capabilityOf(unitTypeOf(law.catalog, unit), 'mobility')?.['mobilize-time'] ?? 0
  let free: number | undefined = 0
  return unit.orders.map((step, at) => {
    if (at === 0 && step.state === 'active') {
      const there = legUnderWay(unit) ? arrivalInS(law, unit) : undefined
      free = !legUnderWay(unit) ? leftHere(law, unit, step) : there === undefined ? undefined : doneIn(law, unit, step, there)
      return there
    }
    const way = ways.length === unit.orders.length ? ways[at] : undefined, there = free === undefined || typeof way !== 'number' || pace === 0 ? undefined : free + ('taskId' in step.target ? turnsOut : 0) + way / pace
    free = there === undefined ? undefined : doneIn(law, unit, step, there)
    return there
  })
}
