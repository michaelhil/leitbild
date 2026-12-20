/**
 * The World default of each subject kind (architecture A3), from what plugins
 * declare and objects carry: at most four views, each only where its data
 * exists. A declared object leads with its plugin's lead values; an
 * entity-floor object with its core slots; an element, observable or
 * connection with what is measured on it; a collection with its table. An
 * object's or an element's lead values are a lead request, read again each
 * sample (H1/H2: a display opened before an upset leads with what its plugin
 * leads with after it).
 */
import { priorityLevels, refObjectId, type AlertState } from '../../../core/model/alerts.ts'
import type { ObjectId, OperationalObject } from '../../../core/model/index.ts'
import type { ElementTable, StoppedLead } from '../../../core/observation/capabilities.ts'
import type { Observable, Observation, Quantity } from '../../../core/observation/model.ts'
import type { TopologyGraph } from '../../../core/observation/topology.ts'
import { declarationOf, declaredRefs, visibleObject, type Declared } from './declared.ts'
import { overviewOf } from './topology.ts'
import type { LeadRequest, ResolvedView } from './model.ts'
import { presentedOf } from './present.ts'
import type { ComposeScene, Subject } from './resolve.ts'

/** A view before fit allots its rows; a values view holding a lead request may say the most it reserves. */
type Distributive<T> = T extends unknown ? T extends { readonly kind: 'values' } ? Omit<T, 'rows'> & { readonly rows?: number } : Omit<T, 'rows'> : never
export type DraftView = Distributive<ResolvedView>

/** The most rows a lead request reserves: what a column holds of an object's or an element's lead values. */
export const LEAD_ROWS = 8

/** The most values one lead read gives: what a lead request may lead with, its own states aside. */
const PLUGIN_LEAD = 16

/** A read's answer as lead requests take it: each value by ref, and what each object's lead read leads with. */
export interface LeadReading {
  readonly value: (ref: string) => Observation | undefined
  readonly led: (objectId: ObjectId) => ReadonlyArray<string>
}
/**
 * What a lead request leads with now, ranked, and every value it may lead with (`pool`, what its rows are reserved
 * for); `criteria`: the criteria among them, each a row of its own beyond the column's eight.
 */
export interface Led { readonly refs: ReadonlyArray<string>; readonly pool: ReadonlyArray<string>; readonly criteria: ReadonlyArray<string> }
/**
 * A lead request planned from what its plugin declares: the refs it reads (an element's criteria, the values it may lead
 * with in its rows and its stop's commands), the object whose lead it reads, its element's declared table, and what it
 * leads with once that read answers (`now`).
 */
export interface LeadPlan {
  readonly refs: ReadonlyArray<string>
  readonly lead?: ObjectId
  readonly table?: ElementTable
  readonly now: (reading: LeadReading) => Promise<Led>
}

/**
 * These refs and every plan's in one read, each object asked once with its lead (R1 perf: one plugin read a sample), and
 * what each plan leads with now from that one answer.
 */
export const readLeads = async (scene: ComposeScene, plans: ReadonlyArray<LeadPlan>, refs: ReadonlyArray<string> = []): Promise<{ readonly observations: ReadonlyArray<Observation>; readonly led: ReadonlyArray<Led> }> => {
  const objects = [...new Set(plans.flatMap(plan => plan.lead ?? []))]
  const asked = [...new Set([...refs, ...plans.flatMap(plan => plan.refs)])].filter(ref => visibleObject(scene, refObjectId(ref)) !== undefined)
  const read = await scene.port.read({ refs: asked, leads: objects.map(objectId => ({ objectId, count: PLUGIN_LEAD })) })
  const values = new Map(read.observations.map(observation => [observation.ref, observation] as const))
  const reading: LeadReading = { value: ref => values.get(ref), led: objectId => read.leads[objects.indexOf(objectId)] ?? [] }
  return { observations: read.observations, led: await Promise.all(plans.map(plan => plan.now(reading))) }
}

/** A lead read's values the caller may read (declared), in its plugin's order. */
const declaredOf = async (scene: ComposeScene, refs: ReadonlyArray<string>): Promise<ReadonlyArray<string>> => {
  const declared = await declaredRefs(scene, refs)
  return refs.filter(ref => declared.has(ref))
}

/** An object's lead values now: its plugin's mode-aware lead read, in its order, as many as it gives (at most 16). */
export const leadRefs = async (scene: ComposeScene, objectId: ObjectId, count = LEAD_ROWS): Promise<ReadonlyArray<string>> => {
  if (visibleObject(scene, objectId) === undefined) return []
  const read = await scene.port.read({ leads: [{ objectId, count: PLUGIN_LEAD }] })
  return (await declaredOf(scene, read.leads[0] ?? [])).slice(0, count)
}

/**
 * Shown unless named: a demand (what is commanded) is no reading, nor, in an object that declares what its instruments
 * measure, a value only its simulator computes. Where an object declares no instruments (a grid's flows), its computed
 * values are what is known of it.
 */
const readable = (measured: boolean) => (observable: Observable): boolean => observable.basis !== 'command' && !(measured && observable.basis === 'model')

/** Whether an element has been stopped now: every reading of one of its stop's `when` sets reads as declared. */
const stoppedNow = (stopped: StoppedLead, reading: LeadReading): boolean =>
  stopped.when.some(set => set.every(entry => reading.value(entry.ref)?.value === entry.value))

/**
 * An element's values (Q22), each sample: first the criteria its plugin judges it by while one of their checks applies
 * (D-E: the checks a procedure verifies on it); once it has been stopped (D-E), what verifies the stop as its
 * Plugin declares (`stopped`: what says an energy source has stopped making energy); then what its detail leads with, as
 * its plugin declares (`lead`, other elements' values among them); then its own instrument readings and states by its
 * Plugin's declared rank; then its other own values by that rank. Never a demand or a simulator-only value (readable),
 * which a request names to show. A device only its topology node stands for: what its node binds. All of it is
 * declared, so it is planned before the read: the read brings the values its first `rows` may show, stopped or not,
 * and its stop's commands, which say whether it has been stopped now.
 */
const elementPlan = async (scene: ComposeScene, objectId: ObjectId, elementId: string, rows: number): Promise<LeadPlan> => {
  const declaration = await declarationOf(scene, objectId, [elementId])
  const element = declaration?.elements.find(entry => entry.id === elementId)
  const own = declaration?.observables.filter(observable => observable.element === elementId).map(observable => observable.ref) ?? []
  const refs = own.length > 0 ? own : (await topologyOf(scene, objectId))?.nodes.find(node => node.id === elementId)?.bindings.map(binding => binding.ref) ?? []
  const stop = element?.stopped
  const declared = await declaredRefs(scene, [...element?.criteria ?? [], ...stop?.lead ?? [], ...element?.lead ?? [], ...refs])
  const criteria = (element?.criteria ?? []).filter(ref => declared.has(ref))
  const measured = (await declarationOf(scene, objectId))?.observables.some(observable => observable.basis === 'instrument') === true
  const shown = (ref: string): boolean => declared.has(ref) && readable(measured)(declared.get(ref)!.observable)
  const rank = (ref: string): number => declared.get(ref)!.observable.lead ?? Infinity
  const ranked = refs.filter(shown).map((ref, order) => ({ ref, order })).sort((left, right) => rank(left.ref) - rank(right.ref) || left.order - right.order).map(entry => entry.ref)
  const reading = (ref: string): boolean => declared.get(ref)!.observable.basis === 'instrument' || declared.get(ref)!.observable.quantity === 'state'
  const stopping = (stop?.lead ?? []).filter(shown)
  const rest = [...new Set([...(element?.lead ?? []).filter(shown), ...ranked.filter(reading), ...ranked.filter(ref => !reading(ref))])]
  const pool = [...new Set([...stopping, ...rest])]
  return {
    refs: [...new Set([...criteria, ...pool.slice(0, rows), ...rest.slice(0, rows), ...stop?.when.flat().map(entry => entry.ref) ?? []])],
    ...(element?.table === undefined ? {} : { table: element.table }),
    now: async values => {
      // A criterion none of whose checks applies now is no row: it takes one while it judges.
      const judging = criteria.filter(ref => values.value(ref) !== undefined && values.value(ref)!.quality !== 'not-applicable')
      return { refs: [...new Set([...judging, ...stop !== undefined && stoppedNow(stop, values) ? pool : rest])], pool: [...new Set([...criteria, ...pool])], criteria }
    },
  }
}

export const elementRefs = async (scene: ComposeScene, objectId: ObjectId, elementId: string, count = LEAD_ROWS): Promise<ReadonlyArray<string>> =>
  (await readLeads(scene, [await elementPlan(scene, objectId, elementId, count)])).led[0]!.refs.slice(0, count)

/**
 * A lead request planned (LeadPlan) for the `rows` it shows. An object: its plugin's lead (leadRefs) but its own states,
 * which a whole-object default shows as chips. An element: its values (elementPlan); where it is part of another
 * element (a valve inside a vessel), its first four, then that element's not already listed (the vessel's pressure and
 * level), then its own others.
 */
export const planLead = async (scene: ComposeScene, lead: LeadRequest, rows = LEAD_ROWS): Promise<LeadPlan> => {
  if (visibleObject(scene, lead.objectId) === undefined) return { refs: [], now: async () => ({ refs: [], pool: [], criteria: [] }) }
  if (lead.element === undefined) {
    const own = new Set(await ownStates(scene, lead.objectId))
    return { refs: [], lead: lead.objectId, now: async reading => {
      const refs = (await declaredOf(scene, reading.led(lead.objectId))).filter(ref => !own.has(ref))
      return { refs, pool: refs, criteria: [] }
    } }
  }
  const own = await elementPlan(scene, lead.objectId, lead.element, rows)
  const parent = (await declarationOf(scene, lead.objectId, [lead.element]))?.elements.find(element => element.id === lead.element)?.parent
  const hosted = parent === undefined ? undefined : await elementPlan(scene, lead.objectId, parent, rows)
  const hosting = (list: ReadonlyArray<string>, host: ReadonlyArray<string>): ReadonlyArray<string> => [...new Set([...list.slice(0, 4), ...host, ...list.slice(4)])]
  return {
    refs: [...new Set([...own.refs, ...hosted?.refs ?? []])],
    ...(own.table === undefined ? {} : { table: own.table }),
    now: async reading => {
      const [mine, host] = await Promise.all([own.now(reading), hosted?.now(reading) ?? { refs: [], pool: [], criteria: [] }])
      return { refs: hosting(mine.refs, host.refs), pool: hosting(mine.pool, host.pool), criteria: [...new Set([...mine.criteria, ...host.criteria])] }
    },
  }
}

/** Plan one owner's complete element demand from one caller-authorized batch.
 * The batch lives only for this request. Per-element ranking, parent leads,
 * deferred refs and the eventual live read still use the ordinary composer.
 * Re-querying the same owner once per element repeats capability admission and
 * declaration construction, and makes large models churn subset caches. */
export const planElementLeads = async (scene: ComposeScene, objectId: ObjectId, elementIds: ReadonlyArray<string>, rows = LEAD_ROWS): Promise<ReadonlyArray<LeadPlan>> => {
  if (elementIds.length === 0) return []
  if (visibleObject(scene, objectId) === undefined) return Promise.all(elementIds.map(element => planLead(scene, { objectId, element }, rows)))
  const base = await declarationOf(scene, objectId)
  if (base === null) throw new Error('The owner did not admit an element lead declaration')
  const children = new Set(elementIds), requested = new Set(elementIds)
  for (const element of base.elements) if (children.has(element.id) && element.parent !== undefined) requested.add(element.parent)
  const declaration = await declarationOf(scene, objectId, [...requested])
  if (declaration === null) throw new Error('The owner did not admit the requested element declarations')
  if (base.revision !== declaration.revision) throw new Error('Owner declarations changed during element lead planning')
  const port = scene.port
  const planned: ComposeScene = { ...scene, port: { ...port, declarations: async (objects, elements) => {
    // This is already admitted metadata from the SAME caller/request, not a
    // cross-request cache or permission to serve another owner's declaration.
    if (objects.every(id => id === objectId) && elements !== undefined && elements.every(id => requested.has(id))) {
      return objects.map(() => declaration)
    }
    return port.declarations(objects, elements)
  } } }
  return Promise.all(elementIds.map(element => planLead(planned, { objectId, element }, rows)))
}

/** The rows an element's declared table takes: its head and a row a line; none without one. */
export const tableRows = (table: ElementTable | undefined): number => (table === undefined ? 0 : 1 + table.lines.length)

/** What a lead request leads with now, ranked, and every value it may lead with: its plan for `rows`, read. */
export const leadNow = async (scene: ComposeScene, lead: LeadRequest, rows = LEAD_ROWS): Promise<Led> => (await readLeads(scene, [await planLead(scene, lead, rows)])).led[0]!

// Each declaration's own states, found once: a declaration is kept by revision, and a lead request asks every sample.
const ownStatesOf = new WeakMap<object, ReadonlyArray<string>>()

/** An object's own states: declared on it, not on an element (an operating mode, safety-function statuses); a whole-object default heads with them. */
export const ownStates = async (scene: ComposeScene, objectId: ObjectId): Promise<ReadonlyArray<string>> => {
  const declaration = await declarationOf(scene, objectId)
  if (declaration === null) return []
  const known = ownStatesOf.get(declaration) ?? declaration.observables.filter(observable => observable.quantity === 'state' && observable.element === undefined).map(observable => observable.ref).slice(0, 8)
  ownStatesOf.set(declaration, known)
  return known
}

/**
 * The recorded among refs a trend draws, at most `count`: measured quantities first (an element's own before other
 * elements' where it is about `element`), then counts (a staircase of steps or units), then states (bands); the plugin's
 * order within each kind, so a detail trends what it measures, not what its rows already say in words.
 */
export const recordedOf = async (scene: ComposeScene, refs: ReadonlyArray<string>, count: number, element?: string): Promise<ReadonlyArray<string>> => {
  const declared = await declaredRefs(scene, refs)
  const kind = ({ observable }: Declared): number => observable.valueType !== 'number' && observable.valueType !== 'duration' ? 3
    : observable.quantity === 'count' ? 2 : element !== undefined && observable.element !== element ? 1 : 0
  return refs.filter(ref => declared.get(ref)?.observable.series != null).map((ref, order) => ({ ref, order, kind: kind(declared.get(ref)!) }))
    .sort((left, right) => left.kind - right.kind || left.order - right.order).slice(0, count).map(entry => entry.ref)
}

const rankOf = (alert: AlertState): number => alert.priority === undefined ? -1 : priorityLevels.indexOf(alert.priority)
const worst = (alerts: ReadonlyArray<AlertState>): AlertState | undefined => [...alerts].sort((left, right) => rankOf(right) - rankOf(left))[0]
const alertsView = (objectIds: ReadonlyArray<ObjectId>, filter: { readonly elements?: ReadonlyArray<string>; readonly refs?: ReadonlyArray<string> } = {}): DraftView =>
  ({ kind: 'alerts', objectIds: [...objectIds], ...(filter.elements === undefined ? {} : { elements: [...filter.elements] }), ...(filter.refs === undefined ? {} : { refs: [...filter.refs] }) })

const nodeOf = (graph: TopologyGraph, elementId: string | undefined): string | undefined =>
  elementId === undefined ? undefined : graph.nodes.find(node => (node.element ?? node.id) === elementId)?.id
const topologyOf = async (scene: ComposeScene, objectId: ObjectId): Promise<TopologyGraph | null> => {
  const graph = await scene.port.topology(objectId)
  return 'refused' in graph ? null : graph
}
/** Around one item, narrowed in a flow graph to its declared group as today's detail is; compose's fit then draws as far as fits. */
const aroundView = (graph: TopologyGraph, node: string | undefined): DraftView[] => {
  const group = graph.family === 'flow' ? graph.nodes.find(entry => entry.id === node)?.group : undefined
  return node === undefined ? [] : [{ kind: 'topology', objectId: graph.objectId, request: { around: [node], ...(group === undefined ? {} : { groups: [group] }), reach: 1 } }]
}

/** A declared object's topology: a flow graph's overview; else around its worst alarm's element, else its first lead element. */
const objectTopology = async (scene: ComposeScene, object: OperationalObject, lead: ReadonlyArray<string>): Promise<DraftView[]> => {
  const graph = await topologyOf(scene, object.id)
  if (graph === null) return []
  // A flow object draws its overview (declared, or its whole graph where small).
  if (graph.family === 'flow' && overviewOf(graph) !== null) return [{ kind: 'topology', objectId: object.id, request: { overview: true } }]
  const alarmed = worst(object.alerts.filter(alert => alert.subject !== undefined && 'element' in alert.subject))
  const declared = await declaredRefs(scene, lead)
  const element = alarmed?.subject !== undefined && 'element' in alarmed.subject ? alarmed.subject.element : lead.map(ref => declared.get(ref)?.element?.id).find(id => id !== undefined)
  return aroundView(graph, nodeOf(graph, element))
}

const electricQuantities: ReadonlySet<Quantity> = new Set(['electric-power', 'frequency', 'voltage'])

export const defaultViews = async (scene: ComposeScene, subject: Subject): Promise<ReadonlyArray<DraftView>> => {
  if (subject.kind === 'object' && subject.observed) {
    const object = visibleObject(scene, subject.objectId)!
    // Its lead values as its plugin judges them each sample (a lead request, never refs fixed now), each with its 10-min
    // sparkline, rate and margin, so no trend stands under them (W4.2); the element its drawing centres on is chosen
    // from those it leads with as it opens.
    const lead = (await leadNow(scene, { objectId: object.id })).refs.slice(0, LEAD_ROWS)
    return [
      { kind: 'values', lead: { objectId: object.id } },
      // Always its alerts, "none" while it has none: a default opened before an upset shows the upset's alerts as they come.
      alertsView([object.id]),
      ...await objectTopology(scene, object, lead),
    ]
  }
  if (subject.kind === 'object') {
    const object = visibleObject(scene, subject.objectId)!
    const related = (presentedOf(scene, object)?.related ?? []).map(entry => entry.objectId).filter(id => visibleObject(scene, id) !== undefined)
    return [
      { kind: 'slots', objectId: object.id },
      // Always its alerts, "none" while it has none, filled each sample (plan §2 rule 3).
      alertsView([object.id]),
      ...(related.length > 0 ? [{ kind: 'entity', objectIds: related } as DraftView] : []),
      ...(object.spatial.position !== undefined ? [{ kind: 'map', objectIds: [object.id] } as DraftView] : []),
    ]
  }
  if (subject.kind === 'element') {
    // Its values as a lead request (leadNow), read each sample: once stopped, it leads with what verifies the stop;
    // then the table its plugin declares of its parallel parts.
    const lead = { objectId: subject.objectId, element: subject.elementId }
    const graph = await topologyOf(scene, subject.objectId)
    const plan = await planLead(scene, lead)
    const trend = await recordedOf(scene, (await readLeads(scene, [plan])).led[0]!.refs.slice(0, LEAD_ROWS), 4, subject.elementId)
    return [
      { kind: 'values', lead, ...(plan.table === undefined ? {} : { table: true as const }) },
      ...(trend.length > 0 ? [{ kind: 'trend', refs: [...trend], horizon: '10m' } as DraftView] : []),
      // Its own alerts (W2.5, F19): why it is where it is, its object's first-outs, is the trip line's.
      // Always, "none" while there are none: a pop-over opened at power shows its alerts within one sample.
      alertsView([subject.objectId], { elements: [subject.elementId] }),
      ...(graph === null ? [] : aroundView(graph, nodeOf(graph, subject.elementId))),
    ]
  }
  if (subject.kind === 'observable') {
    const declared = (await declaredRefs(scene, [subject.ref])).get(subject.ref)
    const element = declared?.element?.id
    const recorded = declared?.observable.series != null
    const graph = element === undefined ? null : await topologyOf(scene, subject.objectId)
    // Unrecorded, it reads beside three of its element's lead values, as they lead each sample.
    return [
      recorded ? { kind: 'trend', refs: [subject.ref], horizon: '10m' }
        : { kind: 'values', refs: [subject.ref], ...(element === undefined ? {} : { lead: { objectId: subject.objectId, element }, rows: 4 }) },
      alertsView([subject.objectId], { refs: [subject.ref] }),
      ...(graph === null ? [] : aroundView(graph, nodeOf(graph, element))),
    ]
  }
  if (subject.kind === 'connection') {
    const ends = [subject.connection.system, subject.connection.network]
    const refs: string[] = []
    for (const end of ends) {
      const graph = await topologyOf(scene, end.objectId)
      const boundary = graph?.boundaries.find(entry => entry.externalPortId === end.portId)
      refs.push(...(graph?.nodes.find(node => node.id === boundary?.node)?.bindings.map(binding => binding.ref) ?? []))
      const lead = await leadRefs(scene, end.objectId, 16)
      const declared = await declaredRefs(scene, lead)
      refs.push(...lead.filter(ref => electricQuantities.has(declared.get(ref)!.observable.quantity)))
    }
    const unique = [...new Set(refs)]
    const seen = ends.map(end => end.objectId).filter(id => visibleObject(scene, id) !== undefined)
    return [
      ...(unique.length > 0 ? [{ kind: 'values', refs: unique } as DraftView] : []),
      // Both ends' alerts, "none" while there are none.
      ...(seen.length > 0 ? [alertsView(seen)] : []),
    ]
  }
  const members = scene.objects.filter(object => object.pluginId === subject.of.pluginId && presentedOf(scene, object)?.categoryId === subject.of.categoryId
    && (subject.of.closed || (object.lifecycle !== 'resolved' && object.lifecycle !== 'removed'))).map(object => object.id)
  return [
    { kind: 'collection', of: subject.of },
    // Its members' alerts, "none" while they have none (an object that joins it later is in its table, not here).
    ...(members.length > 0 ? [alertsView(members)] : []),
    { kind: 'map', of: subject.of },
  ]
}

