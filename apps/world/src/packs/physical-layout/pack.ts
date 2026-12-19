import { z } from 'zod'
import { objectIdSchema, packIdSchema, type OperationalObject } from '../../core/model/index.ts'
import type { PackRole, PackSceneThing, PackScenarioExpansionContext, PackScenarioItemContribution, WorldPack } from '../../core/packs/protocol.ts'
import { emptyPackScenarioConfigSchema } from '../../core/packs/protocol.ts'
import { currentPhysicalDesignRef, pwrShutdownCoolingUnitPhysicalDesignRef, resolvePhysicalDesign } from './design.ts'
import { isCurrentPhysicalDesign, physicalDesignRefSchema, physicalLayoutDataSchema, physicalLayoutPackId } from './model.ts'
import { physicalLayoutPackView } from './ui-pack.ts'
import { physicalCoverageIssues } from './coverage.ts'
import { validatePhysicalConnections } from './connections.ts'
import { physicalLayoutDependencyFacts, physicalLayoutDependencyFailure } from './dependencies.ts'
import { physicalDesignTargets } from './targets.ts'
import { physicalLayoutWorkspaceCapabilities } from './workspace-capabilities.ts'
import { physicalTargetsDigest } from '../../core/packs/physical-targets.ts'
import { thingSchema } from '../../core/scenes/words.ts'

export const physicalLayoutScenarioItemSchema = z.object({
  pack: z.literal(physicalLayoutPackId), type: z.literal('site-layout'), id: objectIdSchema,
  // The drawing by its id: the Scenario takes the library's current release of it when it begins.
  label: z.string().min(1).max(300), design: physicalDesignRefSchema.pick({ id: true }).strict(),
  members: z.record(z.string().min(1).max(200), objectIdSchema).refine(members => Object.keys(members).length <= 65, 'Design member roles must be bounded'),
  bearing: z.number().finite().min(-360).max(360),
}).strict()

/** A site layout made from its item: the drawing it names, admitted against the owner and members it binds. */
export const expandPhysicalLayout = async (spec: unknown, context: PackScenarioExpansionContext): Promise<PackScenarioItemContribution> => {
  const item = physicalLayoutScenarioItemSchema.parse(spec)
  const retained = await resolvePhysicalDesign(currentPhysicalDesignRef(item.design.id))
  const requirements = retained.requirements
  const roles = [requirements.ownerRole, ...requirements.relatedMembers.map(member => member.role)]
  if (Object.keys(item.members).length !== roles.length || roles.some(role => item.members[role] === undefined)) throw new Error('Physical layout members must match the exact Design roles')
  const ownerId = item.members[requirements.ownerRole]!
  const owner = context.objectById(ownerId)
  if (!owner?.spatial?.position) throw new Error(`Physical layout owner has no admitted point: ${ownerId}`)
  if (!context.physicalTargetsFor) throw new Error('Physical-layout admission requires owner target description')
  const targetsFor = context.physicalTargetsFor
  const targets = await targetsFor(ownerId)
  // Admitted by the digest of what the layout reads of the owner's model (core/packs/physical-targets.ts), not by the
  // model's whole digest: a solver number it does not read admits it, a subject, connection or location it reads refuses it.
  const targetsDigest = physicalTargetsDigest(targets)
  if (owner.packId !== requirements.ownerPackId || targets.objectId !== owner.id || targets.modelRef !== retained.modelRequirement.modelRef || targetsDigest !== retained.modelRequirement.targetsDigest) throw new Error(`Physical-layout owner model mismatch: ${owner.id}`)
  const point = owner.spatial.position.point.coordinates
  const distance = (a: readonly number[], b: readonly number[]): number => Math.hypot((a[0]! - b[0]!) * Math.cos(b[1]! * Math.PI / 180), a[1]! - b[1]!) * 111_320
  if (requirements.placement) {
    const expected = requirements.placement
    const graphLocation = targets.subjects.find(subject => subject.id === expected.subjectId)?.location
    if (distance(point, expected.anchor) >= 0.5 || item.bearing !== expected.bearing || graphLocation === undefined || distance(graphLocation, expected.anchor) >= 0.5) throw new Error('Physical site geography differs from the owner graph or authored placement')
  }
  const resolvedMembers = await Promise.all(requirements.relatedMembers.map(async requirement => {
    const objectId = item.members[requirement.role]!, object = context.objectById(objectId)
    if (!object?.spatial?.position || object.packId !== requirement.packId || distance(object.spatial.position.point.coordinates, requirement.anchor) >= 0.5) throw new Error(`Physical site member geography mismatch: ${requirement.role}`)
    const description = await targetsFor(objectId)
    if (description.objectId !== objectId || description.modelRef !== requirement.modelRef || physicalTargetsDigest(description) !== requirement.targetsDigest) throw new Error(`Physical site member model mismatch: ${requirement.role}`)
    return { ...requirement, objectId }
  }))
  const memberObjects = [owner, ...resolvedMembers.map(member => context.objectById(member.objectId)!)]
  const restricted = memberObjects.flatMap(member => member.audience === undefined || member.audience === 'public' ? [] : [member.audience])
  const audience = restricted.length === 0 ? owner.audience : restricted[0]!.filter(side => restricted.every(sides => sides.includes(side)))
  if (audience?.length === 0) throw new Error('Physical layout members have no shared audience')
  const targetSubjects = physicalDesignTargets(targets, requirements.includeGraphConnections === true)
  const subjectIds = new Set(targetSubjects.map(subject => subject.id))
  const representedSubjectIds = [...new Set(retained.bindings.map(binding => binding.elementId))].sort()
  for (const id of representedSubjectIds) if (!subjectIds.has(id)) throw new Error(`Physical-layout correspondence names an unknown owner subject: ${id}`)
  const physicalIds = [...retained.source.elements.map(element => element.id), ...(retained.source.routing?.connections.map(connection => connection.id) ?? [])]
  const issues = physicalCoverageIssues({ evidence: retained.coverageEvidence, physicalIds, ownerSubjectIds: targetSubjects.map(subject => subject.id), bindings: retained.bindings })
  if (issues.length) throw new Error(`Physical coverage admission failed: ${issues.join('; ')}`)
  if (retained.source.routing) {
    const terminals = new Map(retained.source.routing.terminals.map(terminal => [terminal.id, terminal]))
    for (const route of retained.source.routing.connections) {
      const edge = targets.connections?.find(connection => connection.id === route.graphConnectionId), from = terminals.get(route.from)!, to = terminals.get(route.to)!
      if (!edge || edge.from.subjectId !== from.subjectId || edge.from.port !== from.port || edge.to.subjectId !== to.subjectId || edge.to.port !== to.port) throw new Error(`Physical route endpoint differs from its owner graph: ${route.id}`)
      if (!retained.bindings.some(binding => binding.physicalElementId === route.id && binding.elementId === edge.id)) throw new Error(`Physical route has no exact graph correspondence: ${route.id}`)
    }
  }
  const data = physicalLayoutDataSchema.parse({
    type: physicalLayoutPackId, design: retained.design, sourceDigest: retained.sourceDigest, bindingDigest: retained.bindingDigest,
    compiler: retained.compiler, source: retained.source, bindings: retained.bindings,
    owner: { objectId: owner.id, packId: owner.packId, modelRef: targets.modelRef, targetsDigest },
    placement: { anchor: [point[0], point[1]], bearing: item.bearing }, bounds: retained.bounds,
    coverage: { representedSubjectIds, unplacedSubjectIds: targetSubjects.filter(subject => !representedSubjectIds.includes(subject.id)).map(subject => subject.id).sort(), totalSubjects: targetSubjects.length },
    coverageDigest: retained.coverageDigest, coverageEvidence: retained.coverageEvidence, requirements, relatedMembers: resolvedMembers,
    physicalApplicability: retained.physicalApplicability, presentation: retained.presentation, presentationDigest: retained.presentationDigest,
  })
  const object: OperationalObject = {
    id: item.id, label: item.label, kind: 'facility', packId: packIdSchema.parse(physicalLayoutPackId), lifecycle: 'active', revision: 0,
    spatial: { frame: { kind: 'wgs84' } },
    operational: { status: 'available', priority: 'normal', mode: 'simulated' },
    alerts: [], provenance: { source: 'import', externalId: retained.design.digest },
    ...(audience === undefined ? {} : { audience }),
    timestamps: { createdAt: context.at, updatedAt: context.at }, packData: data,
  }
  return { objects: [object] }
}

/** What a layout's places join (its setting `joins`, which its component offers): for each member role of its drawing,
 *  the thing of the scene that plays it. */
const joinsSchema = z.record(z.string().min(1).max(200), thingSchema)

/** The role it plays, with the schema it checks a layout with. It has no place of its own: it stands where what it draws
 *  does. */
const plays: Readonly<Record<string, PackRole>> = { 'site-layout': { as: 'site-layout', settings: z.object({ joins: joinsSchema.optional() }).strict() } }

/** A layout of a scene as the item its drawing is admitted from: the drawing is its component, and the things it joins
 *  are its members; a building of a unit stands in the unit, which owns it. A drawing is never turned. */
const layoutItem = (thing: PackSceneThing): Record<string, unknown> => ({
  type: 'site-layout', id: thing.id, label: thing.label, design: { id: thing.is },
  members: thing.in !== undefined ? { unit: thing.in } : Object.fromEntries(Object.entries(joinsSchema.parse(thing.inForce.joins ?? {})).map(([role, joined]) => [role, joined.to])),
  bearing: 0,
})

export const physicalLayoutPack: WorldPack = {
  inspectionReferences: object => { const data = physicalLayoutDataSchema.parse(object.packData); return [data.owner.objectId, ...data.relatedMembers.map(member => member.objectId)] },
  // The whole retained layout, as every read of the Run parses it (page-object.ts): a layout this World no longer
  // reads, of a retired Design or another compiler, refuses the Run before a read would fail.
  validateRetainedObjects: objects => {
    for (const object of objects) {
      const retained = physicalLayoutDataSchema.safeParse(object.packData)
      if (!retained.success || !isCurrentPhysicalDesign(retained.data.design)) {
        throw Object.assign(new Error('This Run uses an unavailable Physical Design. Start a fresh Run from a current Physical Design.'), { code: 'simulation_run_failed' })
      }
    }
  },
  ...physicalLayoutPackView,
  scenarioConfigSchema: emptyPackScenarioConfigSchema,
  workspaceCapabilities: physicalLayoutWorkspaceCapabilities,
  knowledge: { wikiRefs: [{ name: 'Physical layouts', url: '/wiki?path=world%2Fphysical-layouts%2Findex.md' }] },
  authoring: {
    configuration: {
      beforeStart: "A layout is a part of a drawing's component: a campus, or the buildings of a unit. A unit's buildings are a part of its plant; a campus sets joins, for each member its drawing requires the thing that plays it ({ to: \"<thing>\" }), each of the component that member requires. world.physical-layout.designs.list and design.describe give the drawings and what each requires. A scene takes a drawing's current revision when it begins.",
      liveChanges: "Nothing of a layout changes while the scene plays: looking at it and drawing it read the drawing it began with and the plant it stands in.",
      needsArranging: "Changing a layout's component, what it joins or where it stands changes the scene's arrangement and takes effect when it begins again. A drawing World does not hold is refused.",
    }, itemTypes: [{
    id: 'site-layout', label: 'Physical site layout',
    description: 'A physical Design, named by id, bound to its declared owner and related member roles. The Run retains the revision admitted when it began.',
    idPrefix: 'layout', defaultItem: { design: { id: pwrShutdownCoolingUnitPhysicalDesignRef.id }, members: {}, bearing: 0 },
    fields: [{ path: ['members', 'unit'], label: 'Owner unit', description: 'Required by a unit Design. Exact member roles are checked when the Scenario is admitted.', control: { kind: 'reference', itemTypes: ['plant'] } }, { path: ['bearing'], label: 'Local north bearing (degrees)', control: { kind: 'number', min: -360, max: 360 } }],
  }] },
  // A site layout is a thing of a drawing's component: a campus, or the buildings of a unit.
  plays,
  scenario: {
    validateInitialObjects: (objects, _config, _at, _sides, connections) => {
      const layouts = objects.filter(object => object.packId === physicalLayoutPackId).map(object => ({ object, data: physicalLayoutDataSchema.parse(object.packData) }))
      const facts = layouts.map(({ object, data }) => ({ object, data: physicalLayoutDependencyFacts(data) }))
      for (const { object, data } of layouts) {
        const twin = layouts.find(other => other.object.id !== object.id && other.data.design.id === data.design.id && other.data.owner.objectId === data.owner.objectId)
        if (twin !== undefined) throw new Error(`Physical layout ${twin.object.id}: ${data.owner.objectId} has this drawing already, ${object.id}`)
        validatePhysicalConnections(data, connections)
        const failure = physicalLayoutDependencyFailure(physicalLayoutDependencyFacts(data), facts)
        if (failure !== null) throw new Error(failure)
      }
    },
    itemSchemas: { 'site-layout': physicalLayoutScenarioItemSchema },
    make: (thing, context) => expandPhysicalLayout({ ...layoutItem(thing), pack: physicalLayoutPackId }, context),
  },
}
