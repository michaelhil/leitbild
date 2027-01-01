// The one file of this engine that imports the laws of the plant engine (tests/lfr-1-plugin.test.ts holds this): the
// general machinery LFR-01 runs on, which works from what a plant's graph and rules declare. No component of another
// plant passes here: no kind, drawing, faceplate, number or law. A new line needs its reason to be machinery.

// The graph and what its parts are, and the compiler that checks both.
export { component, connect, plantGraph } from '../../plant/laws/graph/builder.ts'
export { defineComponent, variable } from '../../plant/laws/graph/component-definition-helpers.ts'
export type {
  CompiledPlantGraph, ComponentDefinition, ComponentKind, ComponentVariableDescriptor, PlantGraphSpec, PortDefinition, ProcessQuantity, ProcessUnit, ProcessVariableValue, VariablePath,
} from '../../plant/laws/graph/index.ts'
export { aspect, fixedSemantics, type ComponentSemantics, type RatioMeasurand } from '../../plant/laws/graph/semantics.ts'
export { compileResolvedProcessPlant as compilePlant, type CompiledProcessPlant as CompiledPlant } from '../../plant/laws/plant-compiler.ts'
// The rules: alarms, trips and what they write, and the runner that judges them.
export type { ProcessPlantIcCondition as Condition, ProcessPlantIcRule as Rule } from '../../plant/laws/runtime/ic/control-protection-model.ts'
export { processPlantIcConfigSchema as rulesSchema } from '../../plant/laws/runtime/ic/control-protection-model.ts'
export { createProcessPlantProtectionRunner as createProtection } from '../../plant/laws/runtime/ic/control-protection.ts'
export { evaluateProcessPlantIcCondition as evaluateCondition } from '../../plant/laws/runtime/ic/control-protection-conditions.ts'
export { processPlantOperatingMode as operatingMode } from '../../plant/laws/runtime/ic/control-protection.ts'
// The fingerprint of a plant's rules, as the plant's own of its graph: a save is of one version of both.
export { processPlantAutomationDigest as rulesDigest } from '../../plant/laws/evidence-frame.ts'
// The running plant around a calculation: its table of values, its alarm list, and what a save holds of both.
export { createProcessPlantVariableTable as createValueTable } from '../../plant/laws/runtime/variable-table.ts'
export { createProcessPlantRampRunner as createRamps } from '../../plant/laws/runtime/ramps.ts'
export { processPlantProtectionSnapshotSchema as protectionSnapshotSchema, type ProcessPlantProtectionSnapshot as ProtectionSnapshot } from '../../plant/laws/runtime/ic/control-protection-model.ts'
export type { ProcessPlantRuntime as PlantRuntime } from '../../plant/laws/runtime/model.ts'
export { createProcessPlantRuntimePerformance as createPerformance, type ProcessPlantRuntimeInstance as PlantInstance } from '../../plant/laws/runtime-instance.ts'
export { toCanonicalProcessValue as canonicalOf } from '../../plant/laws/runtime/units.ts'
export { processVariableValueSchema as valueSchema, variablePathSchema as pathSchema } from '../../plant/laws/graph/index.ts'
// The alarm list as an object carries it, the check of a write, and what the general displays read.
export { alertsOf as plantAlerts } from '../../plant/laws/projection.ts'
export { validateOperatorWrite as validatePlantWrite } from '../../plant/laws/operations/command-guard.ts'
export { answerProcessPlantObservationQuery as answerPlantObservation, processPlantObservationCapabilityIds as plantObservationIds } from '../../plant/laws/observation/query.ts'
export { answerProcessPlantSignalQuery as answerPlantSignals } from '../../plant/laws/queries/signal-query.ts'
export { formatQuantity } from '../../plant/laws/quantity-text.ts'
export {
  processPlantSignalQuality as signalQuality,
  processPlantSignalReferenceSchema as signalReferenceSchema,
  readableProcessPlantSignalBinding as readableSignal,
} from '../../plant/laws/signals.ts'
// The recording of declared readings.
export { createProcessPlantRecordingPlan as createPlantRecordingPlan, processPlantRecordingProfiles as plantRecordingProfiles, recordedPlantVariables } from '../../plant/laws/recording.ts'
