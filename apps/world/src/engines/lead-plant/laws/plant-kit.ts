// The one file of this plugin that imports from the process-plant plugin (tests/lfr-1-plugin.test.ts holds this): the
// general machinery LFR-01 runs on, which works from what a plant's graph and rules declare. No component of another
// plant passes here: no kind, drawing, faceplate, number or law. A new line needs its reason to be machinery.

// The graph and what its parts are, and the compiler that checks both.
export { component, connect, plantGraph } from '../../../plugins/process-plant/graph/builder.ts'
export { defineComponent, variable } from '../../../plugins/process-plant/graph/component-definition-helpers.ts'
export type {
  CompiledPlantGraph, ComponentDefinition, ComponentKind, ComponentVariableDescriptor, PlantGraphSpec, PortDefinition, ProcessQuantity, ProcessUnit, ProcessVariableValue, VariablePath,
} from '../../../plugins/process-plant/graph/index.ts'
export { aspect, fixedSemantics, type ComponentSemantics, type RatioMeasurand } from '../../../plugins/process-plant/graph/semantics.ts'
export { compileResolvedProcessPlant as compilePlant, type CompiledProcessPlant as CompiledPlant } from '../../../plugins/process-plant/plant-compiler.ts'
// The rules: alarms, trips and what they write, and the runner that judges them.
export type { ProcessPlantIcCondition as Condition, ProcessPlantIcRule as Rule } from '../../../plugins/process-plant/runtime/ic/control-protection-model.ts'
export { processPlantIcConfigSchema as rulesSchema } from '../../../plugins/process-plant/runtime/ic/control-protection-model.ts'
export { createProcessPlantProtectionRunner as createProtection } from '../../../plugins/process-plant/runtime/ic/control-protection.ts'
export { evaluateProcessPlantIcCondition as evaluateCondition } from '../../../plugins/process-plant/runtime/ic/control-protection-conditions.ts'
export { processPlantOperatingMode as operatingMode } from '../../../plugins/process-plant/runtime/ic/control-protection.ts'
// The fingerprint of a plant's rules, as the plant's own of its graph: a save is of one version of both.
export { processPlantAutomationDigest as rulesDigest } from '../../../plugins/process-plant/evidence-frame.ts'
// The running plant around a calculation: its table of values, its alarm list, and what a save holds of both.
export { createProcessPlantVariableTable as createValueTable } from '../../../plugins/process-plant/runtime/variable-table.ts'
export { createProcessPlantRampRunner as createRamps } from '../../../plugins/process-plant/runtime/ramps.ts'
export { processPlantProtectionSnapshotSchema as protectionSnapshotSchema, type ProcessPlantProtectionSnapshot as ProtectionSnapshot } from '../../../plugins/process-plant/runtime/ic/control-protection-model.ts'
export type { ProcessPlantRuntime as PlantRuntime } from '../../../plugins/process-plant/runtime/model.ts'
export { createProcessPlantRuntimePerformance as createPerformance, type ProcessPlantRuntimeInstance as PlantInstance } from '../../../plugins/process-plant/runtime-instance.ts'
export { toCanonicalProcessValue as canonicalOf } from '../../../plugins/process-plant/runtime/units.ts'
export { processVariableValueSchema as valueSchema, variablePathSchema as pathSchema } from '../../../plugins/process-plant/graph/index.ts'
// The alarm list as an object carries it, the check of a write, and what the general displays read.
export { alertsOf as plantAlerts } from '../../../plugins/process-plant/projection.ts'
export { validateOperatorWrite as validatePlantWrite } from '../../../plugins/process-plant/operations/command-guard.ts'
export { answerProcessPlantObservationQuery as answerPlantObservation, processPlantObservationCapabilityIds as plantObservationIds } from '../../../plugins/process-plant/observation/query.ts'
export { answerProcessPlantSignalQuery as answerPlantSignals } from '../../../plugins/process-plant/queries/signal-query.ts'
export { formatQuantity } from '../../../plugins/process-plant/quantity-text.ts'
export {
  processPlantSignalQuality as signalQuality,
  processPlantSignalReferenceSchema as signalReferenceSchema,
  readableProcessPlantSignalBinding as readableSignal,
} from '../../../plugins/process-plant/signals.ts'
// The recording of declared readings.
export { createProcessPlantRecordingPlan as createPlantRecordingPlan, processPlantRecordingProfiles as plantRecordingProfiles, recordedPlantVariables } from '../../../plugins/process-plant/recording.ts'
