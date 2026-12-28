import { z } from 'zod'
import { isoTimestampSchema } from '../../../../core/model/index.ts'
import { pathSchema, protectionSnapshotSchema, valueSchema } from '../plant-kit.ts'
import { stateLayout } from './physics/contract.ts'
import { physicsStateSchema } from './physics/state.ts'

// What an LFR-01 scene saves of each unit: everything the unit remembers and nothing that can be worked out from it.
// Strict: a save with a field too many or too few, of another layout or another plant is refused with the reason.

const ordersSchema = z.array(z.object({ path: pathSchema, value: valueSchema }).strict())
/** A unit that stands still: where its calculation could not go on. */
export const haltSchema = z.object({ at: isoTimestampSchema, elapsedMs: z.number().nonnegative(), /** In words, without a full stop. */ why: z.string().min(1) }).strict()
export type UnitHalt = z.infer<typeof haltSchema>

/** One thing that people or AI agents did to the unit, in the words of its button. */
export const operationSchema = z.object({
  id: z.string().min(1), at: isoTimestampSchema, by: z.enum(['person', 'ai']), equipment: z.string().min(1), action: z.string().min(1),
}).strict()
export type Operation = z.infer<typeof operationSchema>
/** What stands as the equipment where an instructor let something happen. The unit keeps it with what was done to it, and only the instructor's window shows it (queries.ts). */
export const byInstructor = 'Instructor'
/** So many the operations log keeps, as the other plants' does. */
export const operationsKept = 64

/** One line of the log sheet, begun each hour while the reactor is shut down: the coldest and the hottest lead from then until the next line, and the rest as it stood when it was begun. */
export const sheetLineSchema = z.object({
  elapsedMs: z.number().int().nonnegative(), coldestC: z.number(), hottestC: z.number(), damperPercent: z.number(), decayKw: z.number(), waterKw: z.number(), airKw: z.number(), heaterKw: z.number(),
}).strict()
export type SheetLine = z.infer<typeof sheetLineSchema>
/** Five days of them. */
export const sheetLinesKept = 120

export const unitSaveSchema = z.object({
  plantId: z.string().min(1),
  layout: z.literal(stateLayout),
  /** The plant it is of: its calculation and its rules (sim/version.ts). */
  plantVersion: z.string().regex(/^[a-f0-9]{64}$/u),
  elapsedMs: z.number().int().nonnegative(),
  /** Scene time that has passed since the last whole step. */
  remainderMs: z.number().nonnegative(),
  orders: ordersSchema,
  /** Orders given since the last step, in turn. */
  waiting: ordersSchema,
  physics: physicsStateSchema,
  protection: protectionSnapshotSchema,
  /** The latest last. */
  operations: z.array(operationSchema).max(operationsKept),
  /** The latest last. */
  sheet: z.array(sheetLineSchema).max(sheetLinesKept),
  halt: haltSchema.optional(),
}).strict()
export type UnitSave = z.infer<typeof unitSaveSchema>

/** What a save meets that this plant cannot run on from. */
export const anotherVersion = 'This save is of another version of LFR-01, so it cannot run on. Start the scene anew.'

export const lfrStateSchema = z.object({ schemaVersion: z.literal(1), units: z.array(unitSaveSchema) }).strict()
export type LfrState = z.infer<typeof lfrStateSchema>
