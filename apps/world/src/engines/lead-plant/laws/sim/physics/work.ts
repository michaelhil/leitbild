import { z } from 'zod'
import { minutesLeft, repairs, type RepairId } from '../../plant/repairs.ts'
import { valueOf } from '../../plant/values.ts'
import type { Orders, Readings } from './contract.ts'

// People sent out into the plant (plant/repairs.ts): for each piece of work, the seconds until it is done. The work
// itself is not calculated. When its time is over, the unit sets right what was wrong (unit.ts), full bottles
// stand in the store, and water runs into the tank of make-up water (plant.ts).

const oneSchema = z.object({
  /** Seconds until the people are done; nought while nobody is at it. */
  leftS: z.number().nonnegative(),
  /** Whether what they mend was wrong at the last step. An instructor who takes it back meanwhile ends the work at once. */
  wrong: z.boolean(),
}).strict()
export const workSchema = z.object({
  argonSupply: oneSchema, argonBottles: oneSchema, moistureMeter: oneSchema, steamValve: oneSchema, seal: oneSchema, oxygenSensor: oneSchema, seaIntake: oneSchema, seaPump: oneSchema, condensatePump: oneSchema, makeUpPump: oneSchema, makeUpTank: oneSchema, outletThermometer: oneSchema, inletThermometer: oneSchema,
} satisfies Record<RepairId, typeof oneSchema>).strict()
export type WorkState = z.infer<typeof workSchema>

/** Nobody is out. */
export const startWork = (): WorkState => Object.fromEntries(repairs.map(({ id }) => [id, { leftS: 0, wrong: false }])) as WorkState

/** One step: an order sends people where none are yet, and those who are out come a step nearer to done. The step that takes the order in is the first of their time. */
export const stepWork = (state: WorkState, orders: Orders, seconds: number): WorkState => Object.fromEntries(repairs.map(({ id, order, minutes, faults }) => {
  const { leftS, wrong: was } = state[id], wrong = faults.some(path => orders(path) === true)
  const from = leftS > 0 ? leftS : orders(order) === true ? 60 * valueOf(minutes) : 0
  // Thousandths, so that tenths of a second add up to the whole time and to no step more.
  const then = from === 0 || leftS > 0 && was && !wrong ? 0 : Math.max(0, Math.round(1_000 * (from - seconds)) / 1_000)
  return [id, { leftS: then, wrong }]
})) as WorkState

/** The work that this step ended. */
export const doneIn = (before: WorkState, after: WorkState): ReadonlyArray<RepairId> => repairs.flatMap(({ id }) => before[id].leftS > 0 && after[id].leftS === 0 ? [id] : [])

export const readWork = (state: WorkState): Readings => Object.fromEntries(repairs.map(({ id, left }) => [left, minutesLeft(state[id].leftS)]))
