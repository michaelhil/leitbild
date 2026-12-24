import { assignedTo } from './coverage.ts'
import { stageTask, taskIn, type Draft } from './draft.ts'
import { notInPicture, refused } from './intent-support.ts'
import type { EngineActor, IntentOf, Plan } from './intents.ts'
import { templateOf, type Catalog, type EngineState, type TaskRecord } from './model.ts'
import { patch } from './values.ts'

/**
 * What the desk keeps on a call beside its work, each a transition of the
 * call's record at the scene time it happened.
 *
 * Scripted advice (`scriptedAdvice`, and a template's `advice`): the scene
 * says it so long after the call came in (`saidAtMs`); the desk reports the
 * first time it showed it to a person (`shownAtMs`); the first order that
 * then sends units to the call is recorded (`orderedAtMs`), and with it and
 * every later one what then stands committed to the call by unit type
 * (`sent`) and, where the advice names units, whether that is exactly them
 * (`followed`). A person may send them one by one: the last order says how
 * it ended, and the record's history keeps each.
 *
 * Questions (a template's `questions`): a person asks one, once (`asked`,
 * with who and when); the scene's answer comes so long after (`dueMs`), and
 * the record says when it came (`answeredAtMs`).
 *
 * Incident type (the scene's `incidentTypes`): a person gives the call one
 * and may change it; the record keeps the type and every change, with the
 * old and the new one. The type's package is a proposal read elsewhere
 * (`recommend.ts`): nothing here is judged by it.
 */

const unchanged = (note: string): Plan => ({ ok: true, routes: [], notes: [note], apply: () => undefined })
const applied = (apply: (draft: Draft) => void): Plan => ({ ok: true, routes: [], notes: [], apply: draft => apply(draft) })

/** When the scene says a call's scripted advice; undefined where it scripts none for it or shows none. */
const adviceDueMs = (catalog: Catalog, task: TaskRecord): number | undefined => {
  const advice = catalog.config.scriptedAdvice === true ? templateOf(catalog, task).advice : undefined
  return advice === undefined ? undefined : Math.ceil(task.createdAtMs + advice.after * 1_000)
}

type Asked = NonNullable<TaskRecord['asked']>[number]
const unanswered = (entry: Asked): boolean => entry.answeredAtMs === undefined

/** The next scene time the desk has something to say on an open call, its advice or an answer; undefined while nothing is pending. */
export const nextDeskMs = (catalog: Catalog, task: TaskRecord): number | undefined => {
  if (task.closedAtMs !== undefined) return undefined
  const advice = task.advice === undefined ? adviceDueMs(catalog, task) : undefined
  const times = [...(advice === undefined ? [] : [advice]), ...(task.asked ?? []).filter(unanswered).map(entry => entry.dueMs)]
  return times.length === 0 ? undefined : Math.min(...times)
}

/** An open call with everything said that the desk has to say on it by `timeMs`. */
export const deskDue = (catalog: Catalog, task: TaskRecord, timeMs: number): TaskRecord => {
  const adviceDue = task.advice === undefined ? adviceDueMs(catalog, task) : undefined
  const said = adviceDue !== undefined && adviceDue <= timeMs
  const due = (entry: Asked): boolean => unanswered(entry) && entry.dueMs <= timeMs
  const asked = task.asked?.some(due) === true ? task.asked.map(entry => due(entry) ? { ...entry, answeredAtMs: timeMs } : entry) : undefined
  if (!said && asked === undefined) return task
  return { ...task, ...(said ? { advice: { saidAtMs: timeMs } } : {}), ...(asked === undefined ? {} : { asked }) }
}

/** The desk showed a call's advice to a person. The record keeps the first time; a repeat changes nothing. */
export const planAdviceShown = (state: EngineState, intent: IntentOf<'advice.shown'>): Plan => {
  const task = state.tasks.get(intent.taskId)
  if (task === undefined) return notInPicture()
  if (task.closedAtMs !== undefined) return refused('task_closed', `${task.label} is closed`)
  if (task.advice === undefined) return refused('no_advice', `${task.label} has no advice to show`)
  if (task.advice.shownAtMs !== undefined) return unchanged(`${task.label}: its advice was shown before`)
  return applied(draft => {
    const current = taskIn(draft, task.id)
    stageTask(draft, patch(current, { advice: { ...current.advice!, shownAtMs: draft.timeMs } }))
  })
}

/** A person asks one of the questions a call's kind states. Each is asked once; the scene's answer comes its delay later, at once where that is none. */
export const planQuestionAsk = (state: EngineState, intent: IntentOf<'question.ask'>, actor: EngineActor): Plan => {
  const task = state.tasks.get(intent.taskId)
  if (task === undefined) return notInPicture()
  if (task.closedAtMs !== undefined) return refused('task_closed', `${task.label} is closed`)
  const question = templateOf(state.catalog, task).questions?.find(entry => entry.id === intent.question)
  if (question === undefined) return refused('unknown_question', `${task.label} has no question "${intent.question}"`)
  if (task.asked?.some(entry => entry.question === question.id) === true) return refused('already_asked', `That was already asked on ${task.label}`)
  return applied(draft => {
    const current = taskIn(draft, task.id)
    const asked: Asked = { question: question.id, askedAtMs: draft.timeMs, dueMs: Math.ceil(draft.timeMs + question.delay * 1_000), by: actor.by }
    stageTask(draft, patch(current, { asked: [...current.asked ?? [], asked] }))
  })
}

/** A person gives a call an incident type, or another one. The same type again changes nothing. */
export const planIncidentSet = (state: EngineState, intent: IntentOf<'incident.set'>, actor: EngineActor): Plan => {
  const task = state.tasks.get(intent.taskId)
  if (task === undefined) return notInPicture()
  if (task.closedAtMs !== undefined) return refused('task_closed', `${task.label} is closed`)
  const type = state.catalog.config.incidentTypes?.find(entry => entry.id === intent.type)
  if (type === undefined) return refused('unknown_incident_type', `Incident type "${intent.type}" is not declared`)
  if (task.incident?.type === type.id) return unchanged(`${task.label} is ${type.label} already`)
  return applied(draft => {
    const current = taskIn(draft, task.id)
    const from = current.incident?.type
    const change = { atMs: draft.timeMs, ...(from === undefined ? {} : { from }), to: type.id, by: actor.by }
    stageTask(draft, patch(current, {
      incident: { type: type.id, changes: [...current.incident?.changes ?? [], change] },
      presentation: patch(current.presentation, { typeLabel: type.label, untyped: undefined }),
    }))
  })
}

/**
 * An order has just sent units to a call. Where its advice has been shown,
 * the record says when the first such order came, what now stands committed
 * to the call by unit type, and, where the advice names units, whether that
 * is exactly them.
 */
export const adviceOrdered = (draft: Draft, taskId: string): void => {
  const task = taskIn(draft, taskId)
  const said = task.advice
  if (said?.shownAtMs === undefined) return
  const sent: Record<string, number> = {}
  for (const unit of assignedTo(draft.units.values(), task)) sent[unit.unitType] = (sent[unit.unitType] ?? 0) + 1
  const proposed = templateOf(draft.catalog, task).advice?.units
  const followed = proposed === undefined ? undefined : proposed.length === Object.keys(sent).length && proposed.every(entry => sent[entry.type] === entry.count)
  stageTask(draft, patch(task, { advice: { ...said, orderedAtMs: said.orderedAtMs ?? draft.timeMs, sent, ...(followed === undefined ? {} : { followed }) } }))
}
