import type { OperationalObject } from '../../core/model/index.ts'
import { processPlantPluginId, processPlantUnitPluginDataSchema } from '../../engines/plant/laws/model.ts'
import { pwrReferenceParametersSchema } from '../../engines/plant/laws/assembly/pwr-reference-assembly.ts'
import { processPlantLd01ModelRef, processPlantPwrReferenceModelRef, processPlantPwrFullPowerOperatingPointRef, processPlantPwrReferenceAutomationRef } from '../../engines/plant/laws/plant-definitions.ts'
import { compileProcessPlant } from '../../engines/plant/laws/plant-compiler.ts'
import { processPlantAutomationDigest } from '../../engines/plant/laws/evidence-frame.ts'

/** The one Plant the PWR reference procedures apply to: the four-loop reference model at its standard full-power
 *  operating point, unmodified, with standard I&C. Admission checks a target against it; publication pins its identity. */
export const pwrReferenceProcedureSelection = {
  model: { ref: processPlantPwrReferenceModelRef, parameters: { loopCount: 4 } },
  operatingPoint: { ref: processPlantPwrFullPowerOperatingPointRef },
  automation: { ref: processPlantPwrReferenceAutomationRef },
} as const

/** The model and automation identities of that Plant as the plugin compiles it now: what the published procedures pin. */
export const pwrReferenceProcedureIdentities = (): ReadonlyArray<{ readonly ref: string; readonly digest: string }> => {
  const plant = compileProcessPlant({ id: 'published-procedures', ...pwrReferenceProcedureSelection })
  return [{ ref: plant.modelRef, digest: plant.modelDigest }, { ref: plant.automationRef, digest: processPlantAutomationDigest(plant.automation) }]
}

/** Admission to annotated reference guidance, never proof of qualified criteria. */
export const assertPwrReferenceProcedureTarget = (object: Pick<OperationalObject, 'pluginId' | 'pluginData'>): void => {
  const data = processPlantUnitPluginDataSchema.safeParse(object.pluginData)
  if (object.pluginId !== processPlantPluginId || !data.success) throw new Error('PWR reference procedures require an actual Process Plant target')
  const selection = data.data
  const parameters = pwrReferenceParametersSchema.safeParse(selection.model.parameters)
  const required = pwrReferenceProcedureSelection
  if (selection.model.ref !== required.model.ref || !parameters.success || parameters.data.loopCount !== required.model.parameters.loopCount
    || selection.operatingPoint.ref !== required.operatingPoint.ref
    || selection.automation.ref !== required.automation.ref
    || Object.keys(selection.operatingPoint.parameterOverrides ?? {}).length > 0
    || Object.keys(selection.operatingPoint.valueOverrides ?? {}).length > 0) {
    throw new Error('PWR reference procedures apply only to the unmodified four-loop reference model initialized at its standard full-power operating point with standard I&C; matching that scope does not qualify the manual reference criteria')
  }
}

/** An LD-01 procedure applies only to an LD-01 Plant, whose Plant Model is the compiled LD-01 unit graph; every other
 * target is refused, with no fallback to another graph (PHYS's applicability rule for LD01-E0). */
export const assertLd01ProcedureTarget = (object: Pick<OperationalObject, 'pluginId' | 'pluginData'>): void => {
  const data = processPlantUnitPluginDataSchema.safeParse(object.pluginData)
  if (object.pluginId !== processPlantPluginId || !data.success || data.data.model.ref !== processPlantLd01ModelRef) {
    throw new Error('LD-01 procedures apply only to an LD-01 Plant (the compiled LD-01 unit graph); no other target is admitted')
  }
}
