import { routeDistanceMeters } from '../../../../core/model/index.ts'
import { handLostBy } from '../ids.ts'
import { putUnit, setMotion, unitIn } from './draft.ts'
import { actionBy, immobile, notInPicture, refused } from './intent-support.ts'
import type { EngineActor, IntentOf, Plan, RouteNeed } from './intents.ts'
import { motionOf, type EngineState, type UnitRecord } from './model.ts'
import { legEnd, offWay } from './movement.ts'
import { patch } from './values.ts'
import { phaseWord } from './wording.ts'

/**
 * Stopping a unit where it is, letting it go on, and putting a stopped one
 * where a person drives it. A stopped unit is `held`: it keeps its plan,
 * task, load, turnout and leg, moves at no pace, and no standing order runs
 * on it. An order or recall that starts it lets it go too. Neither is an
 * order: the unit's last one (`lastAction`) and what Undo takes back stay.
 * One a person stopped to drive it (`byHand`) and left goes on by itself,
 * which its `lastAction` says; one that was only stopped stays stopped.
 */

/** The furthest one place may lie from the last, in metres: what the unit can have driven since, a slow connection included. */
export const placeLimitM = 1_000

type Planned = Extract<Plan, { ok: true }>

const unchanged = (note: string): Planned => ({ ok: true, routes: [], notes: [note], apply: () => {} })

/** Lets a held unit go on: along its leg when it stands on it, else by a new way from there to the leg's end; without a leg it is only free again. */
export const planGoOn = (state: EngineState, unit: UnitRecord, left?: EngineActor): Planned => {
  const motion = motionOf(state, unit.id)
  const routes: RouteNeed[] = unit.leg !== undefined && offWay(unit, motion) ? [{ unitId: unit.id, from: motion.point, to: legEnd(unit.leg) }] : []
  return {
    ok: true, routes, notes: [],
    apply: (draft, legs) => {
      const leg = legs.get(unit.id)
      setMotion(draft, unit.id, { speedMps: undefined, ...(leg === undefined ? {} : { progressMs: 0 }) })
      const current = unitIn(draft, unit.id)
      putUnit(draft, patch(current, {
        held: undefined, byHand: undefined,
        ...(left === undefined ? {} : { lastAction: actionBy(draft, left, 'resume', undefined, 'No word from whoever drove it by hand') }),
        ...(leg === undefined ? {} : { leg }),
        // An idle unit's time until it returns by itself counts from now.
        ...(current.phase === 'available' ? { phaseSinceMs: draft.timeMs } : {}),
      }))
    },
  }
}

export const planUnitHalt = (state: EngineState, intent: IntentOf<'unit.halt'>, actor: EngineActor): Plan => {
  const unit = state.units.get(intent.unitId)
  if (unit === undefined) return notInPicture()
  const cannotMove = immobile(state, unit)
  if (cannotMove) return cannotMove
  if (!intent.halted) return unit.held === undefined ? unchanged(`${unit.label} is not stopped`) : planGoOn(state, unit, actor.by === handLostBy ? actor : undefined)
  // Stopped while somebody drives it: from now on it stays stopped.
  if (unit.byHand !== undefined && intent.byHand === undefined) return { ok: true, routes: [], notes: [], apply: draft => { putUnit(draft, patch(unitIn(draft, unit.id), { byHand: undefined })) } }
  if (unit.held !== undefined) return unchanged(`${unit.label} is already stopped`)
  if (unit.phase === 'on-task' || unit.phase === 'at-site') return refused('unit_committed', `${unit.label} is ${phaseWord(state.catalog, unit)}: it can be stopped once it moves on`)
  return {
    ok: true, routes: [], notes: [],
    apply: draft => {
      setMotion(draft, unit.id, { speedMps: undefined })
      putUnit(draft, patch(unitIn(draft, unit.id), { held: true, byHand: intent.byHand }))
    },
  }
}

export const planUnitPlace = (state: EngineState, intent: IntentOf<'unit.place'>): Plan => {
  const unit = state.units.get(intent.unitId)
  if (unit === undefined) return notInPicture()
  const cannotMove = immobile(state, unit)
  if (cannotMove) return cannotMove
  if (unit.held === undefined) return refused('unit_not_stopped', `${unit.label} is not stopped, so it goes its own way`)
  const distanceM = routeDistanceMeters(motionOf(state, unit.id).point, intent.at)
  if (distanceM > placeLimitM) return refused('place_too_far', `${unit.label} cannot have driven ${Math.round(distanceM)} m since its last place`)
  return {
    ok: true, routes: [], notes: [],
    apply: draft => {
      setMotion(draft, unit.id, { point: intent.at, speedMps: intent.speedMps })
      // Driven away, it is no longer at its base: the only lasting change a place makes.
      putUnit(draft, patch(unitIn(draft, unit.id), { atBase: false }))
    },
  }
}
