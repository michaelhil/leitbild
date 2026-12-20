import { z } from 'zod'
import type { SceneId } from '../../../core/model/index.ts'
import { physicalTargetsDigest } from '../../../core/plugins/physical-targets.ts'
import type { PluginPhysicalSceneDescriptor } from '../../../core/plugins/scene.ts'
import { pageObjectsOf } from '../../../core/plugins/page-objects.ts'
import { declarationOf, declaredRefs, valueOf, visibleObject } from '../compose/declared.ts'
import { planElementLeads, readLeads } from '../compose/defaults.ts'
import type { VignetteElement, VignetteSample, VignetteValue } from '../compose/model.ts'
import { sampleVignette, type ViewScene } from '../compose/view.ts'
import type { LayoutSubjectTopology, LayoutSubjectTopologyStructure } from './operation.ts'
import { layoutSubjectTopologies, layoutTopologyRefs } from './topology.ts'

export const layoutReadInputSchema = z.object({
  layoutObjectId: z.string().min(1).max(200),
  expectedRevision: z.string().min(1).max(200),
}).strict()

export interface LayoutSubjectReading {
  readonly elementId: string
  readonly label: string
  readonly values: ReadonlyArray<VignetteValue>
  readonly word: string | null
  readonly devices: ReadonlyArray<VignetteElement>
  readonly topology?: LayoutSubjectTopology
}
export interface LayoutReading {
  readonly scope: {
    readonly sceneId: SceneId
    readonly layoutObjectId: string
    readonly revision: string
    readonly objectId: string
    readonly pluginId: string
    readonly targetsDigest: string
    readonly epoch: string
    readonly sequence: number
  }
  readonly acquiredAt: string
  readonly sample: VignetteSample
  readonly subjects: ReadonlyArray<LayoutSubjectReading>
}

const refuse = (code: string, message: string): never => { throw Object.assign(new Error(message), { code }) }

/** Resolve the retained layout as the caller; never compile geometry or start a simulator. */
export const layoutDescriptorOf = async (scene: ViewScene, input: z.infer<typeof layoutReadInputSchema>): Promise<PluginPhysicalSceneDescriptor> => {
  const object = visibleObject(scene, input.layoutObjectId)
  if (object === undefined) return refuse('layout_unavailable', 'This layout is not available in the current scene view')
  const scenes = scene.plugins.find(candidate => candidate.descriptor.id === object.pluginId)?.physicalScenes
  // The same description a scene page makes, from the same page forms.
  const descriptor = scenes?.describe(scenes.pageObject(object), pageObjectsOf(scene.plugins, scene.objects))
  if (descriptor === null || descriptor === undefined) return refuse('layout_unavailable', 'This object supplies no physical layout')
  if (descriptor.revision !== input.expectedRevision) return refuse('layout_revision_mismatch', 'The layout read names a different retained revision')
  if (!descriptor.locationValid) return refuse('layout_location_mismatch', descriptor.reason ?? 'The layout no longer agrees with its owner location')
  const owner = visibleObject(scene, descriptor.targetObjectId)
  if (owner === undefined) return refuse('layout_owner_unavailable', 'The layout owner is not available in the current scene view')
  const targets = await scene.plugins.find(candidate => candidate.descriptor.id === owner.pluginId)?.physicalTargets?.(owner)
  if (targets === undefined || targets.objectId !== owner.id || physicalTargetsDigest(targets) !== descriptor.targetsDigest) return refuse('layout_model_mismatch', 'The retained layout does not match what it reads of the current owner model')
  const related = descriptor.relatedTargets ?? []
  if (related.length > 64 || new Set(related.map(target => target.objectId)).size !== related.length) return refuse('layout_member_mismatch', 'The layout has an invalid related owner set')
  await Promise.all(related.map(async target => {
    const member = visibleObject(scene, target.objectId)
    if (member === undefined || member.pluginId !== target.pluginId) return refuse('layout_member_unavailable', 'A related layout member is unavailable in the current scene view')
    const description = await scene.plugins.find(plugin => plugin.descriptor.id === member.pluginId)?.physicalTargets?.(member)
    if (description === undefined || description.objectId !== member.id || physicalTargetsDigest(description) !== target.targetsDigest) return refuse('layout_member_mismatch', 'A related layout member no longer satisfies the retained model requirement')
  }))
  const requiredConnections = descriptor.requiredConnections ?? []
  if (requiredConnections.length > 64 || requiredConnections.some(required => scene.connections.filter(connection => connection.system.objectId === required.system.objectId && connection.system.portId === required.system.portId
    && connection.network.objectId === required.network.objectId && connection.network.portId === required.network.portId).length !== 1)) return refuse('layout_connection_mismatch', 'The retained physical routing does not match this scene\'s canonical connections')
  const ids = new Set([...targets.subjects, ...(targets.connections ?? [])].map(subject => subject.id))
  if (descriptor.subjectIds.some(id => !ids.has(id))) return refuse('layout_subject_mismatch', 'The layout contains unsupported owner subjects')
  return descriptor
}

/** One bounded owner read supplies every subject; alerts use the same annunciation as process displays. */
export const readLayout = async (scene: ViewScene, descriptor: PluginPhysicalSceneDescriptor): Promise<Pick<LayoutReading, 'sample' | 'subjects'>> => {
  const port = scene.port
  scene = { ...scene, port: { ...port, read: async request => {
    const result = await port.read(request)
    if (result.refused.length > 0) return refuse('layout_observation_refused', result.refused.map(entry => entry.refused.message).join('; '))
    if (result.unknown.length > 0) return refuse('layout_observation_unknown', 'The owner no longer supplies every requested layout reading')
    return result
  } } }
  const owner = visibleObject(scene, descriptor.targetObjectId)!
  const declaration = await declarationOf(scene, owner.id)
  if (declaration === null) return refuse('layout_not_observed', 'The layout owner supplies no readable observations')
  const elements = descriptor.subjectIds.map(id => declaration.elements.find(element => element.id === id)
    ?? refuse('layout_subject_not_observed', `The owner does not declare layout subject ${id}`))
  const graph = await scene.port.topology(owner.id)
  if (!('refused' in graph) && graph.objectId !== owner.id) return refuse('layout_topology_owner_mismatch', 'The layout topology belongs to another operational owner')
  const topologies: ReadonlyMap<string, LayoutSubjectTopologyStructure> = 'refused' in graph ? new Map() : layoutSubjectTopologies(graph, descriptor.subjectIds)
  const semanticRefs = [...new Set([...topologies.values()].flatMap(layoutTopologyRefs))]
  const plans = await planElementLeads(scene, owner.id, elements.map(element => element.id), 8)
  const reading = await readLeads(scene, plans, semanticRefs)
  // A lead plan may describe its entire ordered pool, while its acquisition is
  // bounded to the requested eight rows. Do not advertise unacquired values as
  // bad-quality readings, or expand a whole-unit read into every owner signal.
  const selected = reading.led.map(lead => lead.refs.slice(0, 8))
  const requiredRefs = [...new Set([...selected.flat(), ...semanticRefs])]
  const declared = await declaredRefs(scene, requiredRefs)
  const acquired = new Set(reading.observations.map(observation => observation.ref))
  if (requiredRefs.some(ref => !declared.has(ref) || !acquired.has(ref))) return refuse('layout_observation_missing', 'The owner did not supply every selected layout reading')
  const sample = await sampleVignette(scene, { title: 'Physical layout', at: { at: new Date().toISOString(), clock: 'wall' }, views: [{ kind: 'alerts', objectIds: [owner.id], rows: 1 }] })
  return {
    sample: { ...sample, observations: reading.observations },
    subjects: elements.map((element, index) => ({
      elementId: element.id, label: element.label,
      values: selected[index]!.map(ref => valueOf(declared.get(ref)!)),
      // A layout does not invent a running state for a casing or a group.
      word: null,
      devices: declaration.elements.filter(candidate => candidate.parent === element.id).map(({ lead: _lead, stopped: _stopped, criteria: _criteria, table: _table, ...device }) => device),
      ...(topologies.has(element.id) ? { topology: { ...topologies.get(element.id)!, values: layoutTopologyRefs(topologies.get(element.id)!).map(ref => valueOf(declared.get(ref)!)) } } : {}),
    })),
  }
}
