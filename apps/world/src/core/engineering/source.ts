import { createHash } from 'node:crypto'
import { engineeringCaptureInputSchema, engineeringInputBasisSchema, engineeringQualifyInputSchema, type EngineeringInputBasis, type EngineeringProfile } from '@leitbild/contracts'
import { engineeringOwnerBasisSchema, engineeringOwnerOutputSchema } from '../../simulation/engineering-inputs.ts'
import type { PackRuntimeQuery } from '../../simulation/protocol.ts'
import { builtinScenes } from '../../scenarios/definitions.ts'
import type { SimulationRunRegistry } from '../simulation-runs/registry.ts'
import type { SimulationRunId } from '../model/ids.ts'
import type { SimulationRunStateSnapshot } from '../simulation-runs/state-store.ts'
import { compiledScenarioDigest, textsOf, type StoredScene } from '../scenes/stored.ts'

export const engineeringDigest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
export const engineeringSourceRef = (registry: SimulationRunRegistry, id: SimulationRunId) => ({ workspaceId: registry.workspaceId, moduleId: 'world' as never, type: 'world.simulation-run' as never, id })
export const engineeringRefusal = (code = 'engineering_source_unavailable', reason = 'This source is outside the shared engineering research profile'): never => {
  throw Object.assign(new Error(reason), { code, status: 409 })
}
/** A prepared scene as stored, by its id. */
const prepared = (id: string): StoredScene => {
  const found = builtinScenes.find(scene => scene.arranged.id === id)
  if (found === undefined) throw new Error(`no prepared scene ${id}`)
  return found
}
const profiles = {
  'plant-thermal': { scene: prepared('engineering-thermal'), subjectId: 'plant:engineering-thermal', capabilityId: 'world.process-plant.engineering-basis' },
  'plant-maintenance': { scene: prepared('nuclear-maintenance-planning'), subjectId: 'plant:maintenance', capabilityId: 'world.process-plant.engineering-basis' },
  'grid-balance': { scene: prepared('engineering-grid'), subjectId: 'grid:engineering', capabilityId: 'world.electric-grid.engineering-basis' },
} as const

/**
 * A stored scene's configuration, compared as it is stored. Its label is no part of it: a renamed scene is the same
 * source. Nor is where it began (`from`): a scene made from another as it stood is the same source, as one that has run
 * on is. Nor is the record's version. Maintenance admits read-only pump observations at the Run's own observed time,
 * not a private continuation: presentation (what it is about, its objectives and guide, where its map opens) and the
 * absolute clock origin (its date) do not define that Plant configuration. Every other word is kept, including its
 * parts and their settings, kept settings, events and what is said at them, connections, roles and sides. The receipt
 * still binds the complete original compiled Scenario digest and its own simulation time; no retained document is
 * rewritten.
 */
const engineeringConfiguration = (stored: StoredScene, profile: EngineeringProfile) => {
  const { label: _label, from: _from, ...named } = stored.arranged, texts = textsOf(stored)
  if (profile !== 'plant-maintenance') return { arranged: named, texts }
  const { about: _about, opens: _opens, conditions: { date: _date, ...conditions }, ...scope } = named
  const { objectives: _objectives, guide: _guide, ...said } = texts
  return { arranged: { ...scope, conditions }, texts: said }
}

export const engineeringSourceContext = async (registry: SimulationRunRegistry, id: SimulationRunId, profile: EngineeringProfile, subjectId: string) => {
  const selected = profiles[profile]
  const runtime = await registry.load(id)
  const stored = await registry.storedScene(id)
  const epoch = await registry.sourceEpoch(id)
  const snapshot = runtime.snapshot()
  const restrictions = snapshot.scenario?.agentRestrictions
  // Compared as both are stored: the scene and the profile's prepared scene.
  if (!stored || !Bun.deepEquals(engineeringConfiguration(stored, profile), engineeringConfiguration(selected.scene, profile)) || epoch === null || runtime.roles() !== null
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
