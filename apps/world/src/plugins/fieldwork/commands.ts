import { z } from 'zod'
import type { CommandId, SceneRole } from '../../core/model/index.ts'
import { commandInputSchemas, fieldworkCommandIds, type CommandInput, type FieldworkCommandId } from './capabilities.ts'
import { notInPicture, refused, type Refused } from '../../engines/dispatch/laws/engine/intent-support.ts'
import type { EngineActor, Intent } from '../../engines/dispatch/laws/engine/intents.ts'
import type { EngineState } from '../../engines/dispatch/laws/engine/model.ts'
import type { StepTarget } from '../../engines/dispatch/laws/steps.ts'
import { actorFor, controllerOnly, inPicture, taskAuthority, unitAuthority, type FieldworkViewer } from '../../engines/dispatch/laws/viewer.ts'

/**
 * A command as the engine runs it: the intent and the actor. Who may ask is
 * checked here, through the viewer; whether the state allows it is checked by
 * the engine when the intent commits.
 */

export interface CommandContext {
  readonly state: EngineState
  readonly viewer: FieldworkViewer
  /** Every role the scene declares, to name those that command a unit the viewer does not; none in open mode. */
  readonly roles: ReadonlyArray<SceneRole>
  /** Attribution written to `lastAction.by`: the held roles' labels, or the core actor in open mode and for the timeline. */
  readonly by: string
  /** An id no object of the scene holds, for the record a create adds. */
  readonly newId: (kind: 'unit' | 'task') => string
  /** The command being run: the steps it gives and the units it orders name it, for `unit.undo`. */
  readonly commandId?: CommandId
}

export type PreparedCommand = { readonly ok: true; readonly intent: Intent; readonly actor: EngineActor } | Refused

const firstRefusal = (...checks: ReadonlyArray<Refused | undefined>): Refused | undefined => checks.find(check => check !== undefined)

/** Refused unless the viewer commands the unit; an id the state does not hold is left to the engine, which refuses it without echoing it. */
const commanded = (context: CommandContext, unitId: string): Refused | undefined => {
  const unit = context.state.units.get(unitId)
  return unit === undefined ? undefined : unitAuthority(context.state.catalog, context.viewer, context.roles, unit)
}

/**
 * Refused unless the record is in the viewer's picture. An order's target
 * need not be in the viewer's queue: a role may order its own units to any
 * task it sees, and the units it orders stay under its authority.
 */
const seen = (context: CommandContext, id: string): Refused | undefined => {
  const record = context.state.units.get(id) ?? context.state.tasks.get(id)
  return record === undefined || inPicture(context.state.catalog, context.viewer, record) ? undefined : notInPicture()
}

/** Refused unless the track is one of a side the viewer sees; an id the state does not hold is left to the engine. */
const trackSeen = (context: CommandContext, trackId: string): Refused | undefined => {
  const track = context.state.combat.tracks.get(trackId)
  return track === undefined || context.viewer.sees === 'all' || context.viewer.sees.includes(track.side) ? undefined : notInPicture()
}

/**
 * Refused unless the task is in the viewer's queue. Closing a task releases
 * every unit on it, whoever commands them, so only a role whose work it is
 * may close it; other roles see it read-only. An id the state does not hold
 * is left to the engine, which refuses it without echoing it.
 */
const queued = (context: CommandContext, taskId: string): Refused | undefined => {
  const task = context.state.tasks.get(taskId)
  return task === undefined ? undefined : taskAuthority(context.state, context.viewer, task)
}

/** Refused unless a target is in the viewer's picture: its task, site or track. A point is open ground. */
const targetSeen = (context: CommandContext, to: StepTarget): Refused | undefined =>
  'taskId' in to ? seen(context, to.taskId) : 'siteId' in to ? seen(context, to.siteId) : 'trackId' in to ? trackSeen(context, to.trackId) : undefined

/**
 * A label for a unit created without one: the type's label and the next
 * number no unit of the scene carries. An undeclared type keeps its id; the
 * engine refuses it.
 */
const unitLabel = (state: EngineState, typeId: string): string => {
  const type = state.catalog.types.get(typeId)
  if (type === undefined) return typeId
  const labels = new Set([...state.units.values()].map(unit => unit.label))
  let number = [...state.units.values()].filter(unit => unit.unitType === typeId).length + 1
  while (labels.has(`${type.label} ${number}`)) number += 1
  return `${type.label} ${number}`
}

const intentFor = (context: CommandContext, kind: FieldworkCommandId, payload: unknown): { readonly ok: true; readonly intent: Intent } | Refused => {
  const parse = <K extends FieldworkCommandId>(id: K): CommandInput<K> => commandInputSchemas[id].parse(payload) as CommandInput<K>
  const ok = (intent: Intent, ...checks: ReadonlyArray<Refused | undefined>) => firstRefusal(...checks) ?? { ok: true as const, intent }
  switch (kind) {
    case fieldworkCommandIds.order: {
      const input = parse(fieldworkCommandIds.order)
      return ok({ kind: 'order', ...input },
        ...input.units.map(unitId => commanded(context, unitId)),
        ...input.stops.map(stop => targetSeen(context, stop)),
        input.drops === undefined ? undefined : seen(context, input.drops))
    }
    case fieldworkCommandIds.stopRemove: {
      const input = parse(fieldworkCommandIds.stopRemove)
      return ok({ kind: 'stop.remove', ...input }, commanded(context, input.unitId))
    }
    case fieldworkCommandIds.undo: {
      const input = parse(fieldworkCommandIds.undo)
      return ok({ kind: 'undo', ...input }, commanded(context, input.unitId))
    }
    case fieldworkCommandIds.recall: {
      const input = parse(fieldworkCommandIds.recall)
      return ok({ kind: 'recall', ...input }, commanded(context, input.unitId))
    }
    case fieldworkCommandIds.unitCreate: {
      const input = parse(fieldworkCommandIds.unitCreate)
      const only = controllerOnly(context.viewer, 'Creating a unit')
      if (only) return only
      return ok({ kind: 'unit.create', ...input, id: context.newId('unit'), label: input.label ?? unitLabel(context.state, input.type) })
    }
    case fieldworkCommandIds.unitAdjust: {
      const input = parse(fieldworkCommandIds.unitAdjust)
      return ok({ kind: 'unit.adjust', ...input }, controllerOnly(context.viewer, 'Adjusting a unit'), commanded(context, input.unitId))
    }
    case fieldworkCommandIds.taskCreate: {
      const input = parse(fieldworkCommandIds.taskCreate)
      const only = controllerOnly(context.viewer, 'Creating a task')
      if (only) return only
      return ok({ kind: 'task.create', ...input, id: input.id ?? context.newId('task') })
    }
    case fieldworkCommandIds.taskClose: {
      const input = parse(fieldworkCommandIds.taskClose)
      return ok({ kind: 'task.close', ...input }, queued(context, input.taskId))
    }
    case fieldworkCommandIds.adviceShown: {
      const input = parse(fieldworkCommandIds.adviceShown)
      return ok({ kind: 'advice.shown', ...input }, queued(context, input.taskId))
    }
    case fieldworkCommandIds.ask: {
      const input = parse(fieldworkCommandIds.ask)
      return ok({ kind: 'question.ask', ...input }, queued(context, input.taskId))
    }
    case fieldworkCommandIds.typeSet: {
      const input = parse(fieldworkCommandIds.typeSet)
      return ok({ kind: 'incident.set', ...input }, queued(context, input.taskId))
    }
    case fieldworkCommandIds.siteSet: {
      const input = parse(fieldworkCommandIds.siteSet)
      return ok({ kind: 'site.set', ...input }, commanded(context, input.siteId))
    }
    case fieldworkCommandIds.halt: {
      const input = parse(fieldworkCommandIds.halt)
      return ok({ kind: 'unit.halt', ...input }, commanded(context, input.unitId))
    }
    case fieldworkCommandIds.place: {
      const input = parse(fieldworkCommandIds.place)
      return ok({ kind: 'unit.place', ...input }, commanded(context, input.unitId))
    }
    case fieldworkCommandIds.setRoe: {
      const input = parse(fieldworkCommandIds.setRoe)
      return ok({ kind: 'set-roe', ...input }, commanded(context, input.unitId))
    }
    case fieldworkCommandIds.engage: {
      const input = parse(fieldworkCommandIds.engage)
      return ok({ kind: 'engage', ...input }, commanded(context, input.unitId), trackSeen(context, input.trackId))
    }
  }
}

/** A payload that does not parse is the caller's mistake, refused `invalid_input` with the schema's own words. */
const inputIssues = (error: z.ZodError): Refused =>
  refused('invalid_input', error.issues.map(issue => `${issue.path.join('.') || 'input'}: ${issue.message}`).join('; '))

/** Parses a command's payload, checks the viewer may ask for it, and names the intent and actor the engine runs. */
export const prepareCommand = (context: CommandContext, kind: FieldworkCommandId, payload: unknown): PreparedCommand => {
  const parsed = commandInputSchemas[kind].safeParse(payload)
  if (!parsed.success) return inputIssues(parsed.error)
  const prepared = intentFor(context, kind, parsed.data)
  if (!prepared.ok) return prepared
  const actor = actorFor(context.state.catalog, context.viewer, context.by)
  return { ok: true, intent: prepared.intent, actor: context.commandId === undefined ? actor : { ...actor, commandId: context.commandId } }
}
