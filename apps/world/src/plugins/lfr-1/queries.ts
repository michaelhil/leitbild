import { objectIdSchema, type IsoTimestamp, type ObjectId, type OperationalObject } from '../../core/model/index.ts'
import { observationShapes, type ObservationDeclaration } from '../../core/observation/capabilities.ts'
import type { Observation } from '../../core/observation/model.ts'
import type { TopologyGraph } from '../../core/observation/topology.ts'
import { rejectCapability, rejectCapabilityTarget } from '../../simulation/capability-rejection.ts'
import type { PluginRuntimeQuery, PluginRuntimeRecordedHistory } from '../../simulation/protocol.ts'
import {
  lfrAcknowledgeId, lfrAlarmsStatusId, lfrObservationIds, plantInputSchema, procedureAssessmentsInputSchema, procedureSignalsInputSchema, procedureTagsInputSchema, signalsReadInputSchema,
 } from './capabilities.ts'
import { lfrEventsLogId, lfrLogSheetId, lfrOperationsLogId, lfrProjectionOf, lfrSignalsReadId, lfrStatusId, lfrStatusLabel } from '../../engines/lead-plant/laws/model.ts'
import { answerPlantObservation, answerPlantSignals, plantObservationIds, readableSignal, signalQuality } from '../../engines/lead-plant/laws/plant-kit.ts'
import { lfrProcedureQueryIds } from '../../engines/lead-plant/laws/procedures.ts'
import { haltSentence, leadSignals, unitAlerts } from '../../engines/lead-plant/laws/projection.ts'
import { declareOnScreen, drawOnScreen } from '../../engines/lead-plant/laws/screen.ts'
import { asShown } from '../../engines/lead-plant/laws/sim/meters.ts'
import { byInstructor, type SheetLine, type UnitHalt } from '../../engines/lead-plant/laws/sim/saves.ts'
import type { LfrUnit } from '../../engines/lead-plant/laws/sim/unit.ts'

/** A person acknowledges an alarm on a display through this plugin's own command. */
const acknowledge = { capabilityId: lfrAcknowledgeId, input: {}, objectField: 'plantId', alertField: 'lifecycleId' }
/** A line of the log sheet with the digits the page writes. */
const sheetAsShown = (now: number, { elapsedMs, coldestC, hottestC, damperPercent, ...kw }: SheetLine) => ({
  hoursAgo: (now - elapsedMs) / 3_600_000, coldestC: asShown(coldestC, 'degC', false), hottestC: asShown(hottestC, 'degC', false), damperPercent: asShown(damperPercent, 'percent', false),
  decayKw: asShown(kw.decayKw, 'kW', false), waterKw: asShown(kw.waterKw, 'kW', false), airKw: asShown(kw.airKw, 'kW', false), heaterKw: asShown(kw.heaterKw, 'kW', false),
})
/** What a reading gives a person or an agent: nothing where it measures nothing. The last number beside it would be taken for one. */
const given = <T>(status: string, value: T): T | null => status === 'unavailable' ? null : value
/** How good a reading is where the unit may have stopped: its last values are old, but what measured nothing then has none. */
const standing = <Quality extends { readonly status: string; readonly reason?: string }>(quality: Quality, halt: UnitHalt | undefined): { readonly status: string; readonly reason?: string } =>
  halt === undefined || quality.status === 'unavailable' ? quality : { status: 'stale', reason: haltSentence(halt) }
type ProcedureRow = { readonly signal: object; readonly variable: { readonly value: unknown; readonly canonicalValue: unknown }; readonly valueView?: { readonly value: unknown }; readonly quality: { readonly status: string; readonly reason?: string } }
type Read = { readonly observations: ReadonlyArray<Observation>; readonly unknown: ReadonlyArray<string> }
type Declared = { readonly declarations: ReadonlyArray<ObservationDeclaration | { readonly unchanged: true }> }

export const answerLfrQuery = (config: {
  readonly request: PluginRuntimeQuery
  readonly units: ReadonlyMap<string, LfrUnit>
  readonly objects: ReadonlyMap<ObjectId, OperationalObject>
  readonly simulationTime: IsoTimestamp
  readonly recording: { readonly seriesIds: ReadonlySet<string>; readonly intervalMs: number } | null
  readonly recordedHistory?: PluginRuntimeRecordedHistory
}): unknown => {
  const { capabilityId, input } = config.request
  const unitOf = (plantId: string): LfrUnit => config.units.get(plantId) ?? rejectCapabilityTarget(`No LFR-01 unit ${plantId} in this scene`)
  if (capabilityId === lfrStatusId) {
    const { plantId } = plantInputSchema.parse(input)
    const object = config.objects.get(objectIdSchema.parse(plantId))
    const projection = object === undefined ? null : lfrProjectionOf(object)
    return projection === null ? rejectCapabilityTarget(`No LFR-01 unit ${plantId} in this scene`) : { plantId, status: lfrStatusLabel(projection), ...projection }
  }
  if (capabilityId === lfrAlarmsStatusId) {
    const { plantId } = plantInputSchema.parse(input)
    const unit = unitOf(plantId)
    return { plantId, alarms: unitAlerts(plantId, unit.instance, (unit.halt()?.at as IsoTimestamp | undefined) ?? config.simulationTime) }
  }
  if (capabilityId === lfrSignalsReadId) {
    const { plantId, signals } = signalsReadInputSchema.parse(input)
    const unit = unitOf(plantId), { plant, runtime } = unit.meters, halt = unit.halt()
    return { plantId, signals: signals.map(reference => {
      const binding = readableSignal(plant.graph, reference)
      const variable = runtime.readVariableSnapshot(binding.path)
      const { status, reason } = standing(signalQuality(variable, { system: plant, runtime }), halt)
      return { path: String(binding.path), label: binding.label, unit: binding.unit, value: given(status, variable.value), quality: String(status), ...(reason === undefined ? {} : { reason }) }
    }) }
  }
  if (capabilityId === lfrLogSheetId) {
    const { plantId } = plantInputSchema.parse(input), unit = unitOf(plantId), now = unit.instance.runtime.elapsedMs()
    return { plantId, lines: unit.sheet().map(line => sheetAsShown(now, line)).reverse() }
  }
  if (capabilityId === lfrOperationsLogId) {
    const { plantId } = plantInputSchema.parse(input)
    // The crew reads this log. That an instructor did something would tell it that a fault is there to be found.
    return { plantId, operations: unitOf(plantId).operations().filter(({ equipment }) => equipment !== byInstructor).reverse() }
  }
  if (capabilityId === lfrEventsLogId) {
    const { plantId } = plantInputSchema.parse(input)
    if (config.request.viewer?.class === 'operator') return rejectCapability('capability_persons_only', 'What the instructor let happen is for whoever controls the scene, not for its crew')
    return { plantId, events: unitOf(plantId).operations().filter(({ equipment }) => equipment === byInstructor).reverse().map(({ id, at, action }) => ({ id, at, label: action })) }
  }
  if (capabilityId === lfrProcedureQueryIds.signals) {
    const { plantId, signals } = procedureSignalsInputSchema.parse(input)
    const unit = unitOf(plantId), halt = unit.halt()
    const answer = answerPlantSignals({
      request: { ...config.request, capabilityId: 'world.process-plant.signals.read', input: { plantId, evidence: true, signals: signals.map(({ tagId, requestedUnit }) => ({ path: tagId, ...(requestedUnit === undefined ? {} : { requestedUnit }) })) } },
      plants: new Map([[plantId, unit.meters]]), simulationTime: config.simulationTime,
    }) as { readonly signals: ReadonlyArray<ProcedureRow> }
    // The last values of a unit that stands still say nothing of now: no limit is judged on them.
    return { ...answer, signals: answer.signals.map((row, index) => ({
      ...row, signal: { ...row.signal, tagId: signals[index]!.tagId }, quality: standing(row.quality, halt),
      variable: { ...row.variable, value: given(row.quality.status, row.variable.value), canonicalValue: given(row.quality.status, row.variable.canonicalValue) },
      ...(row.valueView === undefined ? {} : { valueView: { ...row.valueView, value: given(row.quality.status, row.valueView.value) } }),
    })) }
  }
  if (capabilityId === lfrProcedureQueryIds.tags) {
    const { plantId, tags } = procedureTagsInputSchema.parse(input), { graph } = unitOf(plantId).instance.plant
    return { plantId, tags: tags.map(({ id, units }) => {
      const binding = graph.signalBindings.find(({ path }) => String(path) === id)
      if (binding === undefined) return { id, status: 'missing', warnings: [] }
      const signal = { tagId: id, path: id, label: binding.label, unit: binding.unit, quantity: binding.quantity }
      return units === undefined || units === binding.unit ? { id, status: 'resolved', signal, warnings: [] } : { id, status: 'resolved-with-warnings', signal, warnings: [`${id} is in ${binding.unit}, not in ${units}`] }
    }) }
  }
  if (capabilityId === lfrProcedureQueryIds.assessments) {
    const { plantId } = procedureAssessmentsInputSchema.parse(input)
    unitOf(plantId)
    return { plantId, assessments: [] }
  }
  const kind = (['declarations', 'read', 'topology'] as const).find(candidate => lfrObservationIds[candidate] === capabilityId)
  if (kind === undefined) throw new Error(`LFR-01 answers no ${capabilityId}`)
  const plants = new Map([...config.units].map(([id, unit]) => [id, unit.meters]))
  const observe = (asked: unknown) => answerPlantObservation({
    request: { ...config.request, capabilityId: plantObservationIds[kind], input: asked },
    plants,
    simulationTime: config.simulationTime,
    recording: config.recording,
    ...(config.recordedHistory === undefined ? {} : { recordedHistory: config.recordedHistory }),
  })
  if (kind === 'read') {
    const { refs, lead } = observationShapes.read.input.parse(input)
    const valuesOf = (asked: ReadonlyArray<string>): Read => {
      if (asked.length === 0) return { observations: [], unknown: [] }
      const answer = observe({ refs: asked }) as Read
      // A unit that stands still gives its last values, marked uncertain, with the reason.
      return { ...answer, observations: answer.observations.map(observation => {
        const halt = config.units.get(observation.ref.split('#')[0]!)?.halt()
        return observation.quality !== 'good' || halt === undefined ? observation : { ...observation, quality: 'uncertain', why: haltSentence(halt), at: halt.at as IsoTimestamp }
      }) }
    }
    const read = valuesOf(refs)
    if (lead === undefined) return read
    const led = valuesOf(leadSignals(unitOf(lead.objectId).instance).slice(0, lead.count).map(({ path }) => `${lead.objectId}#${path}`)).observations
    return { ...read, observations: [...read.observations, ...led.filter(({ ref }) => !refs.includes(ref))], lead: led.map(({ ref }) => ref) }
  }
  if (kind === 'topology') {
    const drawn = observe(input) as TopologyGraph | { readonly unchanged: true }
    return 'unchanged' in drawn ? drawn : drawOnScreen(drawn)
  }
  const { elementIds, ...whole } = observationShapes.declarations.input.parse(input)
  return { declarations: (observe(whole) as Declared).declarations.map(declaration => {
    if ('unchanged' in declaration) return declaration
    const shown = declareOnScreen(declaration, unitOf(declaration.objectId).instance.plant, elementIds)
    return shown.annunciation === undefined ? shown : { ...shown, annunciation: { ...shown.annunciation, acknowledge } }
  }) }
}
