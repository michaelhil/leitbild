import { z } from 'zod'
import {
  idSchema,
  electricalPortDefinitionSchema,
  isoTimestampSchema,
  type IsoTimestamp,
  type OperationalObject,
} from '../../../core/model/index.ts'
import {
  processPlantAutomationSelectionSchema,
  processPlantModelSelectionSchema,
  processPlantOperatingPointSelectionSchema,
} from './config.ts'

export const processPlantPluginId = 'process-plant' as const
/** The procedure source written for its units (procedure-sources.ts). */
export const processPlantProcedureSourceId = 'leitbild' as const

export const processPlantUnitProjectionFieldSchema = z.object({
  key: idSchema,
  label: z.string().min(1),
  value: z.string().min(1),
}).strict()
export type ProcessPlantUnitProjectionField = z.infer<typeof processPlantUnitProjectionFieldSchema>

/**
 * A rate the Plant's model declares on an energy source or sink, as read at
 * a scene time. The projection's `updatedAt` is wall time; `simulationTime` is
 * the scene time the historian records the same variable at, so a trend can
 * continue its recorded series with these readings.
 */
export const processPlantUnitEnergyReadingSchema = z.object({
  /** The rate's variable path, which also names its recorded series (recordingSeriesIdFor). */
  path: z.string().min(1),
  label: z.string().min(1),
  /** A source puts energy into the Plant; a sink takes it out. */
  role: z.enum(['source', 'sink']),
  /** In the variable's native unit; null where it reads no finite number. */
  value: z.number().finite().nullable(),
  unit: z.string(),
  simulationTime: isoTimestampSchema,
}).strict()
export type ProcessPlantUnitEnergyReading = z.infer<typeof processPlantUnitEnergyReadingSchema>

/** A critical safety function as its status tree judges it (safety-functions.ts). */
export const processPlantUnitSafetyFunctionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  shortLabel: z.string().min(1),
  status: z.enum(['red', 'orange', 'yellow', 'green', 'unknown', 'not-monitored']),
  /** The function restoration procedure its colour sends operators to. */
  procedure: z.string().min(1).optional(),
  /** What its status means, or why it is unknown or not judged. */
  meaning: z.string().min(1),
}).strict()
export type ProcessPlantUnitSafetyFunction = z.infer<typeof processPlantUnitSafetyFunctionSchema>

export const processPlantUnitProjectionSchema = z.object({
  schemaVersion: z.literal(1),
  summary: z.string().min(1),
  statusTone: z.enum(['ready', 'working', 'error', 'idle']),
  statusLabel: z.string().min(1),
  highestSeverity: z.enum(['info', 'notice', 'warning', 'critical']).optional(),
  /** The label of the operating mode the Plant is in; absent where its model declares none or none holds. */
  modeLabel: z.string().min(1).optional(),
  /**
   * Present while a trip of a first-out group the model declares as its
   * reactor trip is active and annunciated; other trips (an auxiliary feed
   * start, a turbine trip) leave it absent.
   */
  reactorTripped: z.literal(true).optional(),
  activeAlarmCount: z.number().int().nonnegative(),
  activeTripCount: z.number().int().nonnegative(),
  /** The rates of the energy sources and sinks its model declares, in declaration order, as `summary` words them; empty until its runtime runs. */
  energy: z.array(processPlantUnitEnergyReadingSchema),
  /**
   * Its most challenged critical safety function now (worstSafetyFunction);
   * absent where its model declares none or its runtime has not started.
   */
  worstSafetyFunction: processPlantUnitSafetyFunctionSchema.optional(),
  fields: z.array(processPlantUnitProjectionFieldSchema),
  updatedAt: isoTimestampSchema,
}).strict()
export type ProcessPlantUnitProjection = z.infer<typeof processPlantUnitProjectionSchema>

export const processPlantUnitPluginDataSchema = z.object({
  type: z.literal('process-plant'),
  schemaVersion: z.literal(1),
  model: processPlantModelSelectionSchema,
  operatingPoint: processPlantOperatingPointSelectionSchema,
  automation: processPlantAutomationSelectionSchema,
  coolingWater: z.string().min(1).optional(),
  /** Direct validated AI operation by default; an authored propose policy requires review outside a driven procedure. */
  aiOperation: z.enum(['direct', 'propose']).optional(),
  electricalPorts: z.array(electricalPortDefinitionSchema),
  projection: processPlantUnitProjectionSchema.optional(),
}).strict()
export type ProcessPlantUnitPluginData = z.infer<typeof processPlantUnitPluginDataSchema>

export const processPlantIdForObject = (
  object: Pick<OperationalObject, 'id' | 'pluginId' | 'pluginData'>,
): string | null => object.pluginId === processPlantPluginId
  && processPlantUnitPluginDataSchema.safeParse(object.pluginData).success
    ? String(object.id)
    : null

export const processPlantField = (
  key: string,
  label: string,
  value: string,
): ProcessPlantUnitProjectionField => ({
  key,
  label,
  value,
})

export const emptyProcessPlantProjection = (at: IsoTimestamp): ProcessPlantUnitProjection => ({
  schemaVersion: 1,
  summary: 'Process runtime pending',
  statusTone: 'idle',
  statusLabel: 'Runtime pending',
  activeAlarmCount: 0,
  activeTripCount: 0,
  energy: [],
  fields: [
    processPlantField('runtime', 'Runtime', 'pending'),
  ],
  updatedAt: at,
})
