import { createHash } from 'node:crypto'
import { engineeringCaptureInputSchema, engineeringInputBasisSchema, engineeringQualifyInputSchema, type EngineeringInputBasis, type EngineeringProfile } from '@leitbild/contracts'
import { engineeringOwnerBasisSchema, engineeringOwnerOutputSchema } from '../../simulation/engineering-inputs.ts'
import type { PackRuntimeQuery } from '../../simulation/protocol.ts'
import type { ScenarioDefinition } from '../scenarios/definition.ts'
import { builtinScenario, worldForm } from '../../scenarios/definitions.ts'
import type { SimulationRunRegistry } from '../simulation-runs/registry.ts'
import type { SimulationRunId } from '../model/ids.ts'
import type { SimulationRunStateSnapshot } from '../simulation-runs/state-store.ts'
import { arrangementOf, compiledScenarioDigest, storedSceneOf } from '../scenes/stored.ts'

export const engineeringDigest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export const engineeringSourceRef = (registry: SimulationRunRegistry, id: SimulationRunId) => ({ workspaceId: registry.workspaceId, moduleId: 'world' as never, type: 'world.simulation-run' as never, id })
export const engineeringRefusal = (code = 'engineering_source_unavailable', reason = 'This source is outside the shared engineering research profile'): never => {
  throw Object.assign(new Error(reason), { code, status: 409 })
}
const profiles = {
  'plant-thermal': { definition: builtinScenario('engineering-thermal'), subjectId: 'plant:engineering-thermal', capabilityId: 'world.process-plant.engineering-basis' },
  'plant-maintenance': { definition: builtinScenario('nuclear-maintenance-planning'), subjectId: 'plant:maintenance', capabilityId: 'world.process-plant.engineering-basis' },
  'grid-balance': { definition: builtinScenario('engineering-grid'), subjectId: 'grid:engineering', capabilityId: 'world.electric-grid.engineering-basis' },
} as const

/**
 * A scene's name is no part of its configuration: a renamed scene is the same source. Maintenance admits read-only
 * pump observations at the Run's own observed time,
 * not a private continuation. Presentation and the absolute clock origin do not
 * define that Plant configuration. Keep every other authored field, including
 * Pack/model/operating-point choices, timeline, connections and
 * access scope. The receipt still binds the complete original compiled Scenario
 * digest and its own simulation time; no retained document is rewritten.
 */
const engineeringConfiguration = (definition: ScenarioDefinition, profile: EngineeringProfile) => {
  if (profile !== 'plant-maintenance') { const { title: _title, ...named } = definition; return named }
  const { title: _title, description: _description, objectives: _objectives, view: _view, guide: _guide, world, ...scope } = definition
  const { startsAt: _startsAt, ...worldScope } = world
  return { ...scope, world: worldScope }
}

export const engineeringSourceContext = async (registry: SimulationRunRegistry, id: SimulationRunId, profile: EngineeringProfile, subjectId: string) => {
  const selected = profiles[profile]
  const runtime = await registry.load(id)
  const arrangement = await registry.arrangement(id)
  const epoch = await registry.sourceEpoch(id)
  const snapshot = runtime.snapshot()
  const restrictions = snapshot.scenario?.agentRestrictions
  // Compared as both are stored: the profile's prepared scene read through the form, as a scene made from it is.
  if (!arrangement || !Bun.deepEquals(engineeringConfiguration(arrangement, profile), engineeringConfiguration(arrangementOf(storedSceneOf(selected.definition, worldForm), worldForm), profile)) || epoch === null || runtime.roles() !== null
    || subjectId !== selected.subjectId || !snapshot.objects.some(object => object.id === subjectId)
    || restrictions?.operationIds.length || restrictions?.objects.some(item => item.deny.length > 0)
    || snapshot.procedures?.runs.some(run => run.status === 'active' || run.status === 'transferred')) return engineeringRefusal()
  const compiled = registry.loadedCompiledScenario(id)
  if (snapshot.objects.length !== compiled.initialObjects.length || snapshot.objects.some(object => !compiled.initialObjects.some(original => original.id === object.id))) return engineeringRefusal()
  const scenarioDigest = compiledScenarioDigest(compiled)
  const readPolicy = runtime.inspectionPolicy({ id: 'actor:engineering' as never, label: 'Engineering research', role: 'ai_agent' })
  const query = (purpose: 'capture' | 'qualify'): PackRuntimeQuery => ({ capabilityId: selected.capabilityId, input: { profile, subjectId, purpose }, readPolicy })
  return { runtime, epoch, scenarioDigest, revision: restrictions?.revision ?? 0, query, snapshot, compiled }
}

export const engineeringBasis = (registry: SimulationRunRegistry, id: SimulationRunId, input: { profile: EngineeringProfile; subjectId: string }, context: Awaited<ReturnType<typeof engineeringSourceContext>>, snapshot: Pick<SimulationRunStateSnapshot, 'seq'>, rawOwner: unknown): EngineeringInputBasis => {
  const owner = engineeringOwnerBasisSchema.parse(rawOwner)
  const values = { profile: input.profile, subjectId: input.subjectId, source: engineeringSourceRef(registry, id), profileRevision: 'engineering-research-1' as const,
    frame: { epoch: context.epoch, scenarioDigest: context.scenarioDigest, restrictionRevision: context.revision,
      sequence: snapshot.seq, simulationAt: new Date(Date.parse(context.compiled.world.startsAt) + owner.modelElapsedMs).toISOString(), observedAt: new Date().toISOString() },
    quantities: owner.quantities,
  }
  return engineeringInputBasisSchema.parse({ ...values, digest: engineeringDigest(values) })
}
export const captureEngineeringInputs = async (registry: SimulationRunRegistry, id: SimulationRunId, raw: unknown) => {
  const input = engineeringCaptureInputSchema.parse(raw)
  const context = await engineeringSourceContext(registry, id, input.profile, input.subjectId)
  const owner = await context.runtime.readAtBoundary(context.query('capture'))
  // Recheck the whole current profile, not only sequence: roles, restrictions,
  // active procedures and exact authored/runtime scope remain admissible.
  const after = await engineeringSourceContext(registry, id, input.profile, input.subjectId)
  if (after.snapshot.seq !== context.snapshot.seq || after.epoch !== context.epoch || after.revision !== context.revision || after.scenarioDigest !== context.scenarioDigest) return engineeringRefusal('engineering_source_changed', 'Source changed during capture; pause or capture again')
  return engineeringBasis(registry, id, input, context, after.snapshot, owner)
}
export const qualifyEngineeringInputs = async (registry: SimulationRunRegistry, id: SimulationRunId, raw: unknown) => {
  const input = engineeringQualifyInputSchema.parse(raw)
  try {
    const context = await engineeringSourceContext(registry, id, input.profile, input.subjectId)
    if (context.epoch !== input.frame.epoch || context.scenarioDigest !== input.frame.scenarioDigest || context.revision !== input.frame.restrictionRevision) return { allowed: false, code: 'engineering_source_changed', reason: 'The original source qualification has changed' }
    const owner = engineeringOwnerOutputSchema.parse(await context.runtime.readAtBoundary(context.query('qualify')))
    const after = await engineeringSourceContext(registry, id, input.profile, input.subjectId)
    if (!('allowed' in owner) || !owner.allowed || after.epoch !== context.epoch || after.revision !== context.revision || after.scenarioDigest !== context.scenarioDigest) return { allowed: false, code: 'engineering_source_changed', reason: 'The original source qualification has changed' }
    return { allowed: true }
  } catch {
    // No protected owner diagnostic is returned by qualification.
    return { allowed: false, code: 'engineering_source_unavailable', reason: 'The original source is unavailable to this research profile' }
  }
}
