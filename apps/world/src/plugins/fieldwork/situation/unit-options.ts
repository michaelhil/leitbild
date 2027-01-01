import { capabilityRejection } from '../../../simulation/capability-rejection.ts'
import { etasFrom, turnoutFor, type TablePort } from '../../../engines/dispatch/laws/eta.ts'
import { loadAfter } from '../../../engines/dispatch/laws/engine/chain.ts'
import { planIntent } from '../../../engines/dispatch/laws/engine/engine.ts'
import { freeInS } from '../../../engines/dispatch/laws/engine/estimates.ts'
import type { EngineActor } from '../../../engines/dispatch/laws/engine/intents.ts'
import { taskIn } from '../../../engines/dispatch/laws/engine/draft.ts'
import { motionOf, priorityOf, unitTypeOf, type EngineState } from '../../../engines/dispatch/laws/engine/model.ts'
import { isBusy } from '../../../engines/dispatch/laws/engine/plan-order.ts'
import { hasLoad, isDestroyed } from '../../../engines/dispatch/laws/engine/rules.ts'
import { total } from '../../../engines/dispatch/laws/engine/values.ts'
import { refusal, refusalCode } from '../../../engines/dispatch/laws/refusal.ts'
import type { StepTarget } from '../../../engines/dispatch/laws/steps.ts'
import { heldText, targetLabel } from '../../../engines/dispatch/laws/engine/chain-steps.ts'
import { needsHidden } from '../../../engines/dispatch/laws/engine/orders.ts'
import { plannedWarning } from '../../../engines/dispatch/laws/engine/planned.ts'
import { stepKindFor } from '../../../engines/dispatch/laws/steps.ts'
import { inPicture, unitAuthority, type FieldworkViewer } from '../../../engines/dispatch/laws/viewer.ts'
import type { SceneRole } from '../../../core/model/index.ts'
import { stopPoint } from '../../../engines/dispatch/laws/situation/estimates.ts'
import { hasCapability } from '../../../engines/dispatch/laws/unit-capabilities.ts'
import type { UnitOptions } from '../../../engines/dispatch/laws/situation/schema.ts'
import { stopVerb } from '../../../engines/dispatch/laws/situation/situation.ts'

/**
 * `world.fieldwork.unit.options`: where one unit may be ordered, nearest
 * first, and where not and why. Every candidate is judged by the engine's
 * own order validation on the current state, so a target listed as valid is
 * one `world.fieldwork.unit.order` accepts, unless the scene moves on meanwhile.
 * Each target has independent verdicts for starting now or adding to the
 * queue. A target the unit's plan already holds, active or queued, is
 * judged by adding it only: an order "now" to it would send the unit where
 * its plan already leads, so its replace verdict is not offered and the
 * answer says where the plan holds it. A call another unit's plan holds as
 * a later stop that already covers what this unit would add carries that
 * warning (`planned`): an order is still accepted; where the scene hides
 * what calls need, there is no such warning. A busy unit names its
 * current job once, with its priority code.
 * ETAs are routed for road units in one router request, as an
 * order would route them; a target the router cannot reach is refused with
 * that refusal. Points on open ground are not listed: any may be named.
 */

const messageOf = (reason: string): string => reason.slice(refusalCode(reason).length + 2)

/** Whether two stops lead to the same task, site or track. A candidate is never a point. */
const sameObject = (a: StepTarget, b: StepTarget): boolean =>
  'taskId' in a ? 'taskId' in b && a.taskId === b.taskId
    : 'siteId' in a ? 'siteId' in b && a.siteId === b.siteId
      : 'trackId' in a && 'trackId' in b && a.trackId === b.trackId

export const readUnitOptions = async (input: {
  readonly state: EngineState
  readonly viewer: FieldworkViewer
  readonly roles: ReadonlyArray<SceneRole>
  readonly actor: EngineActor
  readonly unitId: string
  readonly routing: TablePort
}): Promise<UnitOptions> => {
  const { state, viewer } = input
  const unit = state.units.get(input.unitId)
  if (unit === undefined) throw capabilityRejection('capability_target_not_found', refusal('not_in_picture', 'Not in your picture'))
  const unauthorized = unitAuthority(state.catalog, viewer, input.roles, unit)
  if (unauthorized) throw capabilityRejection(unauthorized.reason.startsWith('not_in_picture') ? 'capability_target_not_found' : 'capability_input_rejected', unauthorized.reason)
  const type = unitTypeOf(state.catalog, unit)
  const busyTask = isBusy(unit) ? taskIn(state, unit.taskId!) : undefined
  const busy = busyTask === undefined ? null : { taskId: busyTask.id, label: busyTask.label, code: priorityOf(state.catalog, busyTask.priority).code, freeInS: freeInS(state, unit) ?? null }
  const plan = unit.orders.map(({ id, state }) => ({ id, state }))
  if (!hasCapability(type, 'mobility') && !hasCapability(type, 'effector')) return { unitId: unit.id, plan, busy, targets: [], refused: [] }

  const candidates: StepTarget[] = [
    ...[...state.tasks.values()].filter(task => task.closedAtMs === undefined && inPicture(state.catalog, viewer, task)).map(task => ({ taskId: task.id })),
    ...[...state.units.values()].filter(other => other.id !== unit.id && !isDestroyed(other) && !hasCapability(unitTypeOf(state.catalog, other), 'mobility') && inPicture(state.catalog, viewer, other)).map(site => ({ siteId: site.id })),
    ...(!hasCapability(type, 'effector') ? [] : [...state.combat.tracks.values()].filter(track => track.side === unit.side && track.tier === 'identified').map(track => ({ trackId: track.id }))),
  ]
  const verdict = (target: StepTarget, when: 'now' | 'after' | undefined) => planIntent(state, {
    kind: 'order', units: [unit.id], stops: [target], expectedPlan: plan,
    ...(when === undefined ? {} : { when }),
    ...(when === 'now' && busyTask !== undefined ? { drops: busyTask.id } : {}),
  }, input.actor)
  const replaceWhen = plan.length === 0 ? undefined : 'now'
  const judged = candidates.map(target => {
    const held = unit.orders.findIndex(step => sameObject(step.target, target))
    const replace = held >= 0 ? undefined : verdict(target, replaceWhen)
    // With no plan, an order to add starts immediately and has the same verdict.
    const add = plan.length === 0 && replace !== undefined ? replace : verdict(target, 'after')
    const canReplace = replace?.ok === true
    return {
      target, canReplace, add, held: held >= 0,
      replaceRefusal: replace === undefined ? heldText(state, unit, held) : replace.ok ? undefined : messageOf(replace.reason),
      refusal: canReplace || add.ok ? undefined : add.reason,
    }
  })
  const accepted = judged.filter(entry => entry.refusal === undefined)
  const from = !hasCapability(type, 'mobility') ? undefined : motionOf(state, unit.id).point
  const moving = accepted.filter(entry => !('trackId' in entry.target))
  const etas = from === undefined ? [] : await etasFrom(state, unit, from, moving.map(entry => ({ point: stopPoint(state, entry.target)!, turnoutS: turnoutFor(state, unit, 'taskId' in entry.target) })), input.routing)
  const etaOf = new Map(moving.map((entry, index) => [entry, etas[index]!]))
  const targets: Array<UnitOptions['targets'][number]> = []
  const refused: Array<UnitOptions['refused'][number]> = judged.flatMap(entry => entry.refusal === undefined ? [] : [{
    target: entry.target, label: targetLabel(state, entry.target), code: refusalCode(entry.refusal), text: messageOf(entry.refusal),
  }])
  for (const entry of accepted) {
    const eta = etaOf.get(entry)
    if (eta !== undefined && eta.kind === 'unavailable') {
      refused.push({ target: entry.target, label: targetLabel(state, entry.target), code: refusalCode(eta.reason), text: messageOf(eta.reason) })
      continue
    }
    const planned = entry.held || needsHidden(state) ? undefined : 'taskId' in entry.target ? plannedWarning(state, taskIn(state, entry.target.taskId), unit) : undefined
    targets.push({
      target: entry.target,
      // Only "after" takes it: the verb is the one the stop gets once the plan is done, as the engine queues it.
      verb: stopVerb(state, unit, stepKindFor(entry.target, entry.canReplace ? hasLoad(unit) : total(loadAfter(state, unit)) > 0), entry.target),
      label: targetLabel(state, entry.target),
      afterOnly: !entry.canReplace,
      canReplace: entry.canReplace,
      canAdd: entry.add.ok,
      ...(entry.replaceRefusal === undefined ? {} : { replaceRefusal: entry.replaceRefusal }),
      ...(!entry.add.ok ? { addRefusal: messageOf(entry.add.reason) } : {}),
      ...(planned === undefined ? {} : { planned }),
      etaS: eta === undefined ? 0 : eta.seconds,
    })
  }
  targets.sort((a, b) => a.etaS - b.etaS || a.label.localeCompare(b.label, 'en', { numeric: true }))
  // Named targets do not cover open ground. Check that order separately
  // before reporting that Dispatch has nowhere to send the unit.
  const point = from === undefined || targets.length > 0 ? undefined : verdict({ point: from }, replaceWhen)
  return { unitId: unit.id, plan, busy, targets, refused, ...(point?.ok === false ? { moveRefusal: messageOf(point.reason) } : {}) }
}
