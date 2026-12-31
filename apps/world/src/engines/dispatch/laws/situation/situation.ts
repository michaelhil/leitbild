import { capabilityRejection } from '../../../../simulation/capability-rejection.ts'
import { aiByPrefix, chainStepBy, isStandingOrderBy } from '../ids.ts'
import { wordFor, surfaceLexiconKeys } from '../lexicon.ts'
import { refusal, refusalCode } from '../refusal.ts'
import type { PriorityRef } from '../recommendation-schema.ts'
import type { StepKind, StepTarget } from '../steps.ts'
import { assignedTo, coverageOf, freeToHelp } from '../engine/coverage.ts'
import { coverageWithPlanned, plannedStops } from '../engine/planned.ts'
import { priorityOf, priorityRankOf, templateOf, unitTypeOf, type EngineState, type TaskCoverage, type TaskRecord, type UnitRecord } from '../engine/model.ts'
import { committedPhases, isDestroyed, isFree } from '../engine/rules.ts'
import { takesArrivals } from '../engine/delivery.ts'
import type { EngineActor } from '../engine/intents.ts'
import { planUndo } from '../engine/plan-order.ts'
import { byId, countOf } from '../engine/values.ts'
import { loadText, propertyValueText } from '../engine/wording.ts'
import { targetLabel } from '../engine/chain-steps.ts'
import { actorFor, commandsUnit, inPicture, rolesText, unitAuthority, type FieldworkViewer } from '../viewer.ts'
import type { SceneRole } from '../../../../core/model/index.ts'
import { roleCommands } from '../picture.ts'
import { planEstimate } from './estimates.ts'
import { capabilityOf, hasCapability } from '../unit-capabilities.ts'
import type { Situation, SituationCall, SituationSite, SituationUnit, StopVerb, UnitTone } from './schema.ts'

/**
 * `world.fieldwork.situation`: what is running, as the caller sees it, built
 * on each read from the engine state and never stored. It routes nothing
 * and suggests nothing: arrival estimates come from the units' own legs
 * (`estimates.ts`), and who should go from `world.fieldwork.recommend`.
 *
 * Moved here from the Board's pure code, re-expressed over the engine state
 * instead of the browser records: the order of the calls (now priority rank,
 * then creation time), the units grouped by group or type, the sites a unit
 * can use, the coverage counts per need and the lexicon words.
 */

/** A task's priority as the wire names it. */
export const priorityRefOf = (state: EngineState, priorityId: string): PriorityRef => {
  const priority = priorityOf(state.catalog, priorityId)
  return {
    id: priority.id, label: priority.label, code: priority.code, rank: priorityRankOf(state.catalog, priority.id),
    ...(priority.responseTargetS === undefined ? {} : { responseTargetS: priority.responseTargetS }),
  }
}

/**
 * Who gave an order, in words: the roles that gave it in a sided scene, an AI
 * agent, an operator, the scene, the plan going on by itself, or a
 * standing order. `isViewer` holds only where the caller can be told apart:
 * in a sided scene, by its roles. An open scene's query names no caller.
 */
export const actorWords = (by: string, viewer: FieldworkViewer): { readonly label: string; readonly isViewer: boolean } => {
  const isViewer = viewer.roles.length > 0 && by === rolesText(viewer.roles)
  if (by === chainStepBy) return { label: 'Plan', isViewer: false }
  if (isStandingOrderBy(by)) return { label: 'Standing order', isViewer: false }
  if (by === 'scene') return { label: 'Scene', isViewer: false }
  if (by.startsWith(aiByPrefix)) return { label: 'AI agent', isViewer: false }
  if (by.startsWith('actor:')) return { label: 'Operator', isViewer: false }
  return { label: by, isViewer }
}


/**
 * The verb a stop of this kind gives the unit at its target: a task is
 * served, or its waiting load picked up by a carrier; a site takes a
 * delivery or is gone to, as a point is; a track is engaged.
 */
export const stopVerb = (state: EngineState, unit: UnitRecord, kind: StepKind, target: StepTarget): StopVerb => {
  if (kind === 'deliver') return 'deliver'
  if (kind === 'move') return 'go-to'
  if (kind === 'engage') return 'engage'
  const task = 'taskId' in target ? state.tasks.get(target.taskId) : undefined
  const carry = capabilityOf(unitTypeOf(state.catalog, unit), 'carry')
  const picksUp = task !== undefined && carry !== undefined && carry['carry-classes'].some(classId => countOf(task.loads, classId) > 0)
  return picksUp ? 'pick-up' : 'serve'
}

/** Free is the engine's `isFree`, no task and no load: a unit going to a point or a place is free to send, as recommend proposes it. */
const toneOf = (unit: UnitRecord): UnitTone => {
  if (isDestroyed(unit)) return 'out'
  if (unit.alerts.length > 0) return 'attention'
  if (unit.phase === 'returning') return 'returning'
  return isFree(unit) ? 'free' : 'busy'
}

const statusOf = (state: EngineState, unit: UnitRecord) => ({ word: unit.byHand === true ? 'Driven by hand' : unit.held === true ? 'Stopped' : wordFor(state.catalog.config.lexicon, unit.phase, unitTypeOf(state.catalog, unit).lexicon), tone: toneOf(unit) })

const naturalOrder = (a: { readonly label: string; readonly id: string }, b: { readonly label: string; readonly id: string }): number =>
  a.label.localeCompare(b.label, 'en', { numeric: true }) || byId(a, b)

const loadCounts = (state: EngineState, load: UnitRecord['load']) => state.catalog.classes
  .filter(loadClass => countOf(load, loadClass.id) > 0)
  .map(loadClass => ({ classId: loadClass.id, code: loadClass.code, label: loadText(state.catalog, { [loadClass.id]: countOf(load, loadClass.id) }), count: countOf(load, loadClass.id) }))

/** Who commands a unit the caller does not, in role words; null when the caller commands it. */
const commandedByOf = (state: EngineState, viewer: FieldworkViewer, roles: ReadonlyArray<SceneRole>, unit: UnitRecord): string | null => {
  if (commandsUnit(state.catalog, viewer, unit)) return null
  const commanders = roles.filter(role => role.class === 'operator' && roleCommands(role, unit)).map(role => role.label)
  return commanders.length === 0 ? 'No role' : commanders.join(', ')
}

/**
 * Whether `unit.undo` would take back the unit's last command now for this
 * viewer: refused as `unit.undo` refuses a unit the viewer does not command,
 * else the engine's own `planUndo` on this state, never applied. Null while
 * no command changed the unit's plan.
 */
const undoVerdict = (state: EngineState, viewer: FieldworkViewer, roles: ReadonlyArray<SceneRole>, unit: UnitRecord, actor: EngineActor): NonNullable<SituationUnit['lastOrder']>['undo'] => {
  const command = unit.lastCommand
  if (command === undefined) return null
  const authority = unitAuthority(state.catalog, viewer, roles, unit)
  if (authority) return { applies: false, refusal: authority.reason.slice(refusalCode(authority.reason).length + 2) }
  const plan = planUndo(state, { kind: 'undo', unitId: unit.id, commandId: command.id }, actor)
  return plan.ok ? { applies: true } : { applies: false, refusal: plan.reason.slice(refusalCode(plan.reason).length + 2) }
}

const unitRow = (state: EngineState, viewer: FieldworkViewer, roles: ReadonlyArray<SceneRole>, unit: UnitRecord, actor: EngineActor): SituationUnit => {
  const type = unitTypeOf(state.catalog, unit), carry = capabilityOf(type, 'carry')
  const group = unit.group === undefined ? undefined : state.catalog.config.groups.find(entry => entry.id === unit.group)
  const estimate = planEstimate(state, unit)
  const last = unit.lastAction !== undefined && unit.lastAction.verb !== 'create' ? unit.lastAction : undefined
  return {
    id: unit.id,
    label: unit.label,
    icon: type.icon,
    typeLabel: type.label,
    describedBy: type['described-by'],
    travels: capabilityOf(type, 'mobility')?.['mobility-mode'] ?? null,
    group: group === undefined ? null : { id: group.id, label: group.label },
    status: statusOf(state, unit),
    phase: unit.phase,
    stopped: unit.held === true,
    phaseDueInS: unit.phaseDueMs === undefined ? null : Math.max(0, (unit.phaseDueMs - state.timeMs) / 1_000),
    plan: unit.orders.map((step, index) => ({
      id: step.id,
      verb: stopVerb(state, unit, step.kind, step.target),
      target: step.target,
      label: targetLabel(state, step.target),
      state: step.state,
      eta: estimate.stops[index] ?? null,
      by: actorWords(step.by, viewer),
    })),
    predictedDelivery: estimate.delivery === undefined ? null : { siteId: estimate.delivery.site.id, label: estimate.delivery.site.label, eta: estimate.delivery.eta },
    lastOrder: last === undefined ? null : { by: actorWords(last.by, viewer), commandId: unit.lastCommand?.id ?? null, undo: undoVerdict(state, viewer, roles, unit, actor) },
    carry: carry === undefined ? null : { capacity: carry['carry-capacity'], load: loadCounts(state, unit.load) },
    properties: type.properties.filter(property => property.show).map(property => ({ id: property.id, label: property.label, value: propertyValueText(property, unit.values[property.id]!) })),
    commandedBy: commandedByOf(state, viewer, roles, unit),
    states: unit.alerts.map(alert => ({ code: alert.code, text: alert.message })),
  }
}

/** Overdue: waited past its priority's response target with no unit there yet. Undefined when the priority declares no target. */
const overdueOf = (state: EngineState, task: TaskRecord): boolean | undefined => {
  const target = priorityOf(state.catalog, task.priority).responseTargetS
  if (target === undefined) return undefined
  const reached = task.coverage.requirements.some(entry => entry.onTask + entry.completed > 0)
    || Object.keys(task.pickedUp).length > 0
    || assignedTo(state.units.values(), task).some(unit => unit.phase === 'on-task')
  return !reached && (state.timeMs - task.createdAtMs) / 1_000 > target
}

/** How much of a waiting load class a coverage covers; every class the task holds has an entry. */
const coveredIn = (task: TaskRecord, coverage: TaskCoverage, classId: string): number => {
  const entry = coverage.loads.find(other => other.classId === classId)
  if (entry === undefined) throw new Error(`${task.id}: its coverage names no load class ${classId}`)
  return entry.covered
}

const callRow = (state: EngineState, viewer: FieldworkViewer, task: TaskRecord, rows: ReadonlyMap<string, SituationUnit>): SituationCall => {
  const template = templateOf(state.catalog, task)
  const assigned = [...state.units.values()].filter(unit => unit.taskId === task.id && committedPhases.includes(unit.phase)).sort(naturalOrder)
  const overdue = overdueOf(state, task)
  const commandable = (unit: UnitRecord): boolean => commandsUnit(state.catalog, viewer, unit)
  // Unserved: a requirement still short or load not yet covered; a report needs attention, not a unit.
  const needs = task.coverage.requirements.some(entry => entry.enRoute + entry.onTask + entry.completed < entry.count)
    || task.coverage.loads.some(entry => entry.covered < entry.waiting)
  const assignedNow = assignedTo(state.units.values(), task)
  // The units recommend would propose from: free, on the task's side, adding to it.
  const freeCanHelp = [...state.units.values()].some(unit => commandable(unit) && freeToHelp(state, task, assignedNow, unit))
  // Later stops of the units this viewer sees, and what the needs reach once they come up.
  const planned = plannedStops(state, task).filter(entry => rows.has(entry.unit.id))
  const now = coverageOf(state.catalog, task, assignedNow)
  const then = coverageWithPlanned(state, task, planned)
  const reach = (entry: typeof now.requirements[number]): number => Math.min(entry.count, entry.enRoute + entry.onTask + entry.completed)
  const plannedCovers = planned.length > 0
    && then.requirements.every(entry => reach(entry) >= entry.count) && then.loads.every(entry => entry.covered >= entry.waiting)
  return {
    id: task.id,
    label: task.label,
    icon: template.icon,
    templateLabel: template.label,
    priority: priorityRefOf(state, task.priority),
    waitingS: Math.max(0, (state.timeMs - task.createdAtMs) / 1_000),
    ...(overdue === undefined ? {} : { overdue }),
    needs: [
      ...task.coverage.requirements.map((entry, index) => {
        const requirement = template.requires[index]!
        return {
          kind: 'requirement' as const,
          provides: entry.provides,
          label: `${entry.count} ${entry.count === 1 ? requirement.label.one : requirement.label.other}`,
          where: requirement.where.map(condition => {
            const property = state.catalog.config.unitTypes.flatMap(type => type.properties).find(entry => entry.id === condition.property)!
            if ('equals' in condition) return `${property.label} ${propertyValueText(property, condition.equals)}`
            const unit = property.kind === 'number' && property.unit !== undefined ? ` ${property.unit}` : ''
            const atLeast = 'atLeast' in condition ? `≥ ${condition.atLeast}${unit}` : undefined
            const atMost = condition.atMost === undefined ? undefined : `≤ ${condition.atMost}${unit}`
            return `${property.label} ${[atLeast, atMost].filter(part => part !== undefined).join(' and ')}`
          }),
          count: entry.count,
          enRoute: entry.enRoute,
          onTask: entry.onTask,
          completed: entry.completed,
          planned: Math.max(0, reach(then.requirements[index]!) - reach(now.requirements[index]!)),
        }
      }),
      ...task.coverage.loads.map(entry => {
        const loadClass = state.catalog.classes.find(candidate => candidate.id === entry.classId)!
        const later = Math.max(0, coveredIn(task, then, entry.classId) - coveredIn(task, now, entry.classId))
        return { kind: 'load' as const, classId: entry.classId, code: loadClass.code, label: loadText(state.catalog, { [entry.classId]: entry.waiting }), waiting: entry.waiting, covered: entry.covered, planned: later }
      }),
    ],
    assigned: assigned.map(unit => {
      const row = rows.get(unit.id)
      const active = unit.orders[0]
      return {
        unitId: unit.id,
        label: unit.label,
        phase: unit.phase,
        status: statusOf(state, unit),
        eta: row?.plan[0]?.eta ?? null,
        by: actorWords(active?.by ?? unit.lastAction?.by ?? 'scene', viewer),
      }
    }),
    planned: planned.map(entry => ({ unitId: entry.unit.id, label: entry.unit.label, stop: entry.stop, eta: rows.get(entry.unit.id)!.plan[entry.stop - 1]!.eta })),
    ...(task.advice === undefined || template.advice === undefined ? {} : { advice: { text: template.advice.text, shown: task.advice.shownAtMs !== undefined } }),
    ...(template.questions === undefined ? {} : { questions: template.questions.map(question => {
      const asked = task.asked?.find(entry => entry.question === question.id)
      return {
        id: question.id,
        text: question.text,
        ...(asked === undefined ? {} : { askedAt: new Date(asked.askedAtMs).toISOString() }),
        ...(asked?.answeredAtMs === undefined ? {} : { answer: { text: question.answer, at: new Date(asked.answeredAtMs).toISOString() } }),
      }
    }) }),
    ...(task.incident === undefined ? {} : { incidentType: task.incident.type }),
    states: [
      ...task.alerts.map(alert => ({ code: alert.code, text: alert.message })),
      ...(overdue === true ? [{ code: 'overdue', text: `Waiting past its ${priorityOf(state.catalog, task.priority).code} response target` }] : []),
      // Once its later stops cover it, a call needs no free unit.
      ...(needs && !freeCanHelp && !plannedCovers ? [{ code: 'no_free_unit', text: 'No free unit can serve what it still needs' }] : []),
    ],
  }
}

/**
 * A site: a unit of a type that does not move, which units go to (`{siteId}`
 * in an order). One that receives load takes deliveries in its slots while
 * it takes arrivals (`takesArrivals`); any other, such as a depot, an
 * objective or a sensor post, is a place units only go to.
 */
const siteRow = (state: EngineState, site: UnitRecord, units: ReadonlyArray<UnitRecord>, rows: ReadonlyMap<string, SituationUnit>): SituationSite => {
  const type = unitTypeOf(state.catalog, site)
  const receiving = capabilityOf(type, 'receiving')
  const inbound = units.flatMap(unit => {
    const row = rows.get(unit.id)
    if (row === undefined) return []
    const stop = row.plan.find(entry => 'siteId' in entry.target && entry.target.siteId === site.id)
    if (stop !== undefined) return [{ unitId: unit.id, label: unit.label, eta: stop.eta }]
    return row.predictedDelivery?.siteId === site.id ? [{ unitId: unit.id, label: unit.label, eta: row.predictedDelivery.eta }] : []
  })
  const seconds = (eta: typeof inbound[number]['eta']): number => eta === null ? 0 : eta.kind === 'unavailable' ? Number.POSITIVE_INFINITY : eta.seconds
  return {
    id: site.id,
    label: site.label,
    icon: type.icon,
    typeLabel: type.label,
    describedBy: type['described-by'],
    accepting: receiving === undefined ? null : takesArrivals(state, site),
    slots: receiving === undefined ? null : { used: units.filter(unit => unit.siteId === site.id && unit.phase === 'at-site' && unit.phaseDueMs !== undefined).length, total: receiving.slots },
    inbound: inbound.sort((a, b) => seconds(a.eta) - seconds(b.eta) || (a.unitId < b.unitId ? -1 : 1)),
    states: site.alerts.map(alert => ({ code: alert.code, text: alert.message })),
  }
}

/** The situation as the viewer sees it; with `group`, only the units of that declared group. */
export const readSituation = (input: {
  readonly state: EngineState
  readonly viewer: FieldworkViewer
  readonly roles: ReadonlyArray<SceneRole>
  readonly group?: string | undefined
}): Situation => {
  const { state, viewer } = input
  const config = state.catalog.config
  if (input.group !== undefined && !config.groups.some(group => group.id === input.group)) {
    throw capabilityRejection('capability_input_rejected', refusal('unknown_group', `Group "${input.group}" is not declared`))
  }
  const seen = (record: UnitRecord | TaskRecord): boolean => inPicture(state.catalog, viewer, record)
  const groupIndex = (unit: UnitRecord): number => {
    const index = config.groups.findIndex(group => group.id === unit.group)
    return index < 0 ? config.groups.length : index
  }
  const typeIndex = (unit: UnitRecord): number => config.unitTypes.findIndex(type => type.id === unit.unitType)
  // Every unit record is listed once: a unit when its type moves, else a site.
  const allUnits = [...state.units.values()].filter(seen)
  const moves = (unit: UnitRecord): boolean => hasCapability(unitTypeOf(state.catalog, unit), 'mobility')
  const movers = allUnits.filter(moves)
  const listed = movers
    .filter(unit => input.group === undefined || unit.group === input.group)
    .sort((a, b) => (config.groups.length > 0 ? groupIndex(a) - groupIndex(b) : typeIndex(a) - typeIndex(b)) || typeIndex(a) - typeIndex(b) || naturalOrder(a, b))
  // The actor an undo of the viewer's would run as, for the engine's verdict on each unit's last command.
  const actor = actorFor(state.catalog, viewer, 'situation')
  const rows = new Map(movers.map(unit => [unit.id, unitRow(state, viewer, input.roles, unit, actor)]))
  const units = listed.map(unit => rows.get(unit.id)!)
  const calls = [...state.tasks.values()]
    .filter(task => task.closedAtMs === undefined && seen(task))
    .sort((a, b) => priorityRankOf(state.catalog, a.priority) - priorityRankOf(state.catalog, b.priority) || a.createdAtMs - b.createdAtMs || byId(a, b))
    .map(task => callRow(state, viewer, task, rows))
  const sites = allUnits.filter(unit => !moves(unit)).sort(naturalOrder).map(site => siteRow(state, site, movers, rows))
  const receiving = sites.filter(site => site.accepting !== null)
  const types = config.unitTypes
  const shown = types.flatMap(type => type.properties.filter(property => property.show))
  return {
    counts: {
      calls: state.catalog.priorities.map(priority => ({ priorityId: priority.id, code: priority.code, count: calls.filter(call => call.priority.id === priority.id).length })),
      oldestWaitingS: calls.length === 0 ? null : Math.max(...calls.map(call => call.waitingS)),
      freeUnits: listed.filter(isFree).length,
      units: units.length,
      acceptingSites: receiving.filter(site => site.accepting === true).length,
      sites: receiving.length,
    },
    calls,
    units,
    sites,
    words: Object.fromEntries(surfaceLexiconKeys.map(key => [key, wordFor(config.lexicon, key)])) as Situation['words'],
    features: {
      hasCarry: types.some(type => hasCapability(type, 'carry')),
      hasSites: types.some(type => hasCapability(type, 'receiving')),
      hasContacts: types.some(type => hasCapability(type, 'sensor') || hasCapability(type, 'effector')),
      propertyColumns: shown.filter((property, index) => shown.findIndex(entry => entry.id === property.id) === index).map(property => ({ id: property.id, label: property.label })),
      ...(config.incidentTypes === undefined ? {} : { incidentTypes: config.incidentTypes.map(type => ({
        id: type.id,
        label: type.label,
        package: type.package.map(entry => ({ type: entry.type, label: state.catalog.types.get(entry.type)!.label, count: entry.count })),
      })) }),
      ...(config.scriptedAdvice === true ? { scriptedAdvice: true as const } : {}),
      ...(config.needsHidden === true ? { needsHidden: true as const } : {}),
      ...(config.placeSets === undefined ? {} : { placeSets: config.placeSets }),
    },
  }
}
