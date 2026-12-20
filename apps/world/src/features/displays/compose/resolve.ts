/**
 * Names to what they name, as the caller (architecture A2), by these rules in order, never by a guess: a plugin id is
 * refused with its categories; a scene connection id is a connection; an object id an object; `objectId#x` an exact
 * ref its plugin reads, else an element by id or label, else a device its topology draws, by id or label (an element
 * whose id is its node's), else a qualified name; anything else a search match of class 3
 * or better, else refused with the nearest names. A collection names one category by id, label or "Label (plugin)".
 */
import { observableRefSchema, refObjectId } from '../../../core/model/alerts.ts'
import type { ElectricalConnectionDefinition, ObjectId, SimulationClockState } from '../../../core/model/index.ts'
import type { Selector } from '../../../core/observation/spec.ts'
import { observationProviderFor } from '../observation/port.ts'
import { resolveName, searchObservables, type SearchMatch, type SearchScene } from '../observation/search.ts'
import { declarationOf, same, visibleObject } from './declared.ts'
import type { Collection, ComposeIssue } from './model.ts'
import { topologyOf } from './topology.ts'

export interface ComposeScene extends SearchScene {
  readonly clock: SimulationClockState | undefined
  readonly connections: ReadonlyArray<ElectricalConnectionDefinition>
}

export type Subject =
  | { readonly kind: 'object'; readonly objectId: ObjectId; readonly observed: boolean }
  | { readonly kind: 'element'; readonly objectId: ObjectId; readonly elementId: string }
  | { readonly kind: 'observable'; readonly objectId: ObjectId; readonly ref: string }
  | { readonly kind: 'connection'; readonly connection: ElectricalConnectionDefinition }
  | { readonly kind: 'collection'; readonly of: Collection }

export const isIssue = (value: unknown): value is ComposeIssue => typeof value === 'object' && value !== null && 'code' in value && 'path' in value

const objectSubject = (scene: ComposeScene, objectId: ObjectId): Subject => {
  const object = scene.objects.find(candidate => candidate.id === objectId)!
  return { kind: 'object', objectId, observed: observationProviderFor(scene.plugins)(object) !== undefined }
}

/** A name by the rules above; `within`: objects a free name is searched in first (a view's subjects). */
export const resolveSubject = async (scene: ComposeScene, name: string | { readonly of: Selector }, path: string, within: ReadonlyArray<ObjectId> = []): Promise<Subject | ComposeIssue> => {
  if (typeof name !== 'string') return resolveCollection(scene, name.of, path)
  const plugin = scene.plugins.find(candidate => candidate.descriptor.id === name)
  if (plugin !== undefined) {
    return { path, code: 'plugin_is_not_an_object', message: `${name} is a plugin; name one of its objects, or a category with {of: {category}}`,
      didYouMean: [{ plugin: name, suggestions: plugin.presentation.categories.map(category => category.id) }] }
  }
  const connection = scene.connections.find(candidate => candidate.id === name)
  if (connection !== undefined) return { kind: 'connection', connection }
  if (scene.objects.some(object => object.id === name)) return objectSubject(scene, name as ObjectId)
  const hash = name.indexOf('#')
  const objectId = hash > 0 ? name.slice(0, hash) : undefined
  if (objectId !== undefined && scene.objects.some(object => object.id === objectId)) {
    const id = objectId as ObjectId
    if (observableRefSchema.safeParse(name).success && (await scene.port.read({ refs: [name] })).observations.some(observation => observation.ref === name)) return { kind: 'observable', objectId: id, ref: name }
    const part = name.slice(hash + 1)
    const element = (await declarationOf(scene, id))?.elements.find(entry => entry.id === part || same(entry.label, part) || (entry.shortLabel !== undefined && same(entry.shortLabel, part)))
    if (element !== undefined) return { kind: 'element', objectId: id, elementId: element.id }
    // A device its topology draws (a valve inside a vessel) by id or label: the element its node stands for, else the node.
    const node = (await topologyOf(scene, id))?.nodes.find(entry => entry.id === part || same(entry.label, part) || (entry.shortLabel !== undefined && same(entry.shortLabel, part)))
    if (node !== undefined) return { kind: 'element', objectId: id, elementId: node.element ?? node.id }
    const [ref] = await resolveName(scene, name)
    if (ref !== undefined) return { kind: 'observable', objectId: id, ref }
  }
  // A free name: searched in the subjects' objects first, then the whole scene; class 3 (qualified) or better only.
  const visibleWithin = within.filter(id => visibleObject(scene, id) !== undefined)
  const asked = [...visibleWithin.map(id => ({ text: name, objectId: id })), { text: name }]
  const results = await searchObservables(scene, asked)
  const local = results.slice(0, visibleWithin.length).flatMap(result => result.matches.filter(match => match.score >= 3))
  const candidates = local.length > 0 ? local : (results.at(-1)?.matches ?? []).filter(match => match.score >= 3)
  const best = Math.max(...candidates.map(match => match.score))
  const matches = [...new Map(candidates.filter(match => match.score === best).map(match => [
    JSON.stringify([match.kind, match.objectId, match.ref, match.element?.id]), match,
  ])).values()]
  if (matches.length > 1) {
    const qualified = (match: SearchMatch): string => match.ref ?? (match.element === undefined ? match.objectId : `${match.objectId}#${match.element.id}`)
    return { path, code: 'unknown_name', message: `"${name}" matches several subjects; name each intended owner as objectId#tag-or-label`,
      didYouMean: [...new Set(matches.map(match => match.plugin))].map(plugin => ({ plugin, suggestions: matches.filter(match => match.plugin === plugin).map(qualified) })) }
  }
  const match = matches[0]
  if (match !== undefined) {
    const id = match.objectId as ObjectId
    if (match.kind === 'observable' && match.ref !== undefined) return { kind: 'observable', objectId: id, ref: match.ref }
    if (match.kind === 'element' && match.element !== undefined) return { kind: 'element', objectId: id, elementId: match.element.id }
    return objectSubject(scene, id)
  }
  const didYouMean = results.at(-1)?.didYouMean
  return { path, code: 'unknown_name', message: `Nothing in this scene is named "${name}": use an exact ref, objectId#tag-or-label, an object id or {of: {category}}; observables.search finds names`,
    ...(didYouMean === undefined ? {} : { didYouMean }) }
}

const resolveCollection = async (scene: ComposeScene, selector: Selector, path: string): Promise<Subject | ComposeIssue> => {
  const categories = scene.plugins.flatMap(plugin => plugin.presentation.categories.map(category => ({ plugin: plugin.descriptor.id, category, named: `${category.label} (${plugin.descriptor.id})` })))
  const matched = categories.filter(entry => same(entry.category.id, selector.category) || same(entry.category.label, selector.category) || same(entry.named, selector.category))
  const exact = matched.length > 1 ? matched.filter(entry => same(entry.named, selector.category)) : matched
  if (exact.length !== 1) {
    const offered = exact.length > 1 ? exact : categories
    return { path: `${path}.of.category`, code: 'unknown_name',
      message: exact.length > 1 ? `"${selector.category}" names a category of several plugins; name it as "Label (plugin)"` : `No presentation category is named "${selector.category}"`,
      didYouMean: [...new Set(offered.map(entry => entry.plugin))].map(plugin => ({ plugin, suggestions: offered.filter(entry => entry.plugin === plugin).map(entry => entry.named).slice(0, 3) })) }
  }
  const near = selector.near === undefined ? undefined : await resolveSubject(scene, selector.near, `${path}.of.near`)
  if (isIssue(near)) return near
  if (near !== undefined && near.kind !== 'object') return { path: `${path}.of.near`, code: 'unknown_name', message: `"${selector.near}" is not an object; "near" names one object` }
  const { plugin, category } = exact[0]!
  return { kind: 'collection', of: {
    pluginId: plugin, categoryId: category.id, closed: selector.closed,
    ...(selector.status === undefined ? {} : { status: selector.status }), ...(near === undefined ? {} : { near: near.objectId }), ...(selector.within === undefined ? {} : { within: selector.within }),
  } }
}

/** The objects a subject is about: what alerts, maps and searches within it cover. */
export const subjectObjects = (subject: Subject): ReadonlyArray<ObjectId> =>
  subject.kind === 'connection' ? [subject.connection.system.objectId, subject.connection.network.objectId]
    : subject.kind === 'collection' ? []
      : subject.kind === 'observable' ? [refObjectId(subject.ref)] : [subject.objectId]
