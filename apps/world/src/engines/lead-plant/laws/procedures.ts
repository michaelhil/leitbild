import type { OperationalObject } from '../../../core/model/index.ts'
import type { PluginProcedureContribution } from '../../../core/plugins/protocol.ts'
import { lfrPluginId, lfrProjectionOf } from './model.ts'

// What Leitbild's procedures need of an LFR-01 unit. The page and the server share this file, so it imports nothing of
// the plant's runtime.

/** The procedure source that holds them (procedure-sources.ts). */
export const lfrProcedureSourceId = 'leitbild-lfr01'
export const lfrProcedureQueryIds = {
  signals: 'world.lfr-1.procedure.signals',
  tags: 'world.lfr-1.procedure.tags',
  assessments: 'world.lfr-1.procedure.assessments',
} as const

/** Procedures that lead on to the one named by their own last step or by a way out: whoever still works one of them goes on there first. */
const leadOnTo: Readonly<Record<string, ReadonlyArray<string>>> = { 'LFR01-TRIP': ['LFR01-PUMPS', 'LFR01-NOPOWER'], 'LFR01-START': ['LFR01-TRIP', 'LFR01-PUMPS', 'LFR01-NOPOWER'] }
/** The procedure the button opens: the one that fits, or the one still being worked that leads to it. */
export const procedureToOpen = (fits: string, running: ReadonlyArray<string>): string => running.includes(fits) ? fits : running.find(id => leadOnTo[fits]?.includes(id) === true) ?? fits

/** LFR-01's procedures are written for this plant and for no other. */
export const assertLfrProcedureTarget = (object: OperationalObject): void => {
  if (lfrProjectionOf(object) === null) throw new Error(`LFR-01 procedures apply only to an LFR-01 unit, not to one of ${object.pluginId ?? lfrPluginId}`)
}

/** A tag of these procedures is the path of the signal itself, so there is no second list of names. */
export const lfrProcedures: PluginProcedureContribution = {
  sourceId: lfrProcedureSourceId,
  scopeIdForObject: object => lfrProjectionOf(object) === null ? null : String(object.id),
  signalReadQuery: (plantId, tags) => ({
    capabilityId: lfrProcedureQueryIds.signals,
    input: { plantId, signals: tags.map(tag => ({ tagId: tag.id, ...(tag.units === undefined ? {} : { requestedUnit: tag.units }) })) },
  }),
  tagValidationQuery: (plantId, tags) => ({
    capabilityId: lfrProcedureQueryIds.tags,
    input: { plantId, tags: tags.map(tag => ({ id: tag.id, ...(tag.units === undefined ? {} : { units: tag.units }) })) },
  }),
  assessmentsQuery: (plantId, assessmentIds) => ({ capabilityId: lfrProcedureQueryIds.assessments, input: { plantId, assessmentIds } }),
}
