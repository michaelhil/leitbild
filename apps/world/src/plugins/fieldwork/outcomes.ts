import { z } from 'zod'
import { idSchema } from '../../core/model/index.ts'
import { configIdSchema } from '../../engines/dispatch/laws/config-schema.ts'
import { priorityOf, type EngineState } from '../../engines/dispatch/laws/engine/model.ts'
import { inPicture, type FieldworkViewer } from '../../engines/dispatch/laws/viewer.ts'

/**
 * How a play went, in seconds of scene time from when the scene began: every call the viewer sees, open or closed, by the
 * name the scene gave it, with when it came, when each unit reached it, when it closed, and the response target its
 * priority declares; and the totals. A call the scene deleted is gone from it.
 */

const seconds = z.number().finite().nonnegative()
const count = z.number().int().nonnegative()

export const outcomesSchema = z.object({
  calls: z.array(z.object({
    name: idSchema.describe('The call\'s name, as the scene names it.'),
    priority: configIdSchema.describe('Its priority id.'),
    createdS: seconds.describe('When it came.'),
    arrivedS: z.array(seconds).describe('When each unit reached it, in order; empty while none has.'),
    closedS: seconds.optional().describe('When it closed; absent while it is open.'),
    targetS: seconds.optional().describe('How long its priority lets it wait for a first unit (responseTargetS); absent when the priority declares none.'),
  }).strict()).describe('Every call, open and closed, in the order they came.'),
  totals: z.object({
    calls: count,
    closed: count,
    neverReached: count.describe('Calls no unit has reached.'),
    ordersRefused: count.describe('Unit orders refused since the scene began.'),
  }).strict(),
}).strict()
export type Outcomes = z.output<typeof outcomesSchema>

export const readOutcomes = (input: {
  readonly state: EngineState
  readonly viewer: FieldworkViewer
  /** When the scene began, in ms. */
  readonly beganMs: number
  readonly ordersRefused: number
}): Outcomes => {
  const { state, viewer, beganMs } = input, s = (ms: number) => (ms - beganMs) / 1_000
  const calls = [...state.tasks.values()].filter(task => inPicture(state.catalog, viewer, task))
    .sort((a, b) => a.createdAtMs - b.createdAtMs || (a.id < b.id ? -1 : 1))
    .map(task => {
      const targetS = priorityOf(state.catalog, task.priority).responseTargetS
      return {
        name: task.id, priority: task.priority, createdS: s(task.createdAtMs), arrivedS: (task.arrivedAtMs ?? []).map(s),
        ...(task.closedAtMs === undefined ? {} : { closedS: s(task.closedAtMs) }),
        ...(targetS === undefined ? {} : { targetS }),
      }
    })
  return {
    calls,
    totals: {
      calls: calls.length,
      closed: calls.filter(call => call.closedS !== undefined).length,
      neverReached: calls.filter(call => call.arrivedS.length === 0).length,
      ordersRefused: input.ordersRefused,
    },
  }
}
