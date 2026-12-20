/**
 * One composer for vignettes of any object, element, observable, connection or collection (architecture A2–A5). Names
 * resolve as the caller; no views asks for each subject's World default. Completion only adds (the subjects' alerts at
 * caution or above, the lead with the shortest time to act); the fit caps what one vignette holds and never drops a
 * subject, a named signal, an anchor or a named medium, else it refuses. Numbers come only from reads, into the card.
 */
import type { DisplayCard, DisplayCardAdjustment } from '@leitbild/contracts'
import { priorityLevels, refObjectId } from '../../../core/model/alerts.ts'
import type { ObjectId } from '../../../core/model/index.ts'
import type { DisplaySpec, View } from '../../../core/observation/spec.ts'
import { alertItem, assembleCard, cardAlerts, entityItem, onSubjects, slotItems, valueItem, type CardSubjects } from './card.ts'
import { blockRows, valueBlocks } from './element-groups.ts'
import { declarationOf, declaredRefs, same, valueOf, visibleObject } from './declared.ts'
import { defaultViews, elementRefs, LEAD_ROWS, leadNow, leadRefs, ownStates, planLead, readLeads, recordedOf, tableRows, type DraftView } from './defaults.ts'
import { drawingScale, FRAME_ROWS, VIGNETTE_MAX_ROWS, vignetteStateSchema, zoneRows, type ComposeIssue, type ResolvedView, type VignetteState } from './model.ts'
import { isIssue, resolveSubject, subjectObjects, type ComposeScene, type Subject } from './resolve.ts'
import { TOPOLOGY_REACH } from '../topology/scope.ts'
import { drawingOf, scopeWithin, topologyOf } from './topology.ts'
import { stripsOf, trendRows } from './strips.ts'
import { ALERT_LINES_AT_LEAST, alertRowsFor, alertsOf, entityRows, groupValues, keepsTripLine, readNow, readsOf, slotsOf } from './view.ts'

export type ComposeOutcome =
  | { readonly ok: true; readonly state: VignetteState; readonly card: DisplayCard; readonly rows: number }
  | { readonly ok: false; readonly issues: ReadonlyArray<ComposeIssue> }

const MAX_STATE = 4_096
const MAX_ADJUSTMENTS = 8
const ENTITY_ROWS = 12
/** The most objects a state names in one view. */
const MAX_OBJECTS = 48
const refuse = (issues: ReadonlyArray<ComposeIssue>): ComposeOutcome => ({ ok: false, issues })
const unfit = (path: string, message: string): ComposeIssue => ({ path, code: 'not_fitted', message })
const notObserved = (path: string, message: string): ComposeIssue => ({ path, code: 'not_observed', message })

/** What a fit must keep: refs named, and topology anchors and media named, by view. */
interface Kept { readonly refs: Set<string>; readonly explicit: Set<number> }

/** Signal names to refs: an observable is itself (and named); an element its observables by rank; a declared object its lead. */
const signalRefs = async (scene: ComposeScene, names: ReadonlyArray<string>, path: string, within: ReadonlyArray<ObjectId>, kept: Kept, recorded: boolean): Promise<ReadonlyArray<string> | ComposeIssue> => {
  const refs: string[] = []
  for (const [index, name] of names.entries()) {
    const subject = await resolveSubject(scene, name, `${path}.${index}`, within)
    if (isIssue(subject)) return subject
    if (subject.kind === 'observable') { refs.push(subject.ref); kept.refs.add(subject.ref); continue }
    const found = subject.kind === 'element' ? await elementRefs(scene, subject.objectId, subject.elementId)
      : subject.kind === 'object' && subject.observed ? await leadRefs(scene, subject.objectId) : null
    if (found === null) return notObserved(`${path}.${index}`, `"${name}" names no measured values; name it as a subject for its default`)
    refs.push(...(recorded ? await recordedOf(scene, found, 4, subject.kind === 'element' ? subject.elementId : undefined) : found))
  }
  if (recorded) {
    const declared = await declaredRefs(scene, refs)
    const unrecorded = refs.find(ref => kept.refs.has(ref) && declared.get(ref)?.observable.series == null)
    if (unrecorded !== undefined) return notObserved(path, `${unrecorded} is not recorded, so no trend is promised; show it in a values view`)
  }
  return [...new Set(refs)]
}

/** Fit unnamed lead values fairly across their owners, preserving each owner's own order. */
const interleaveOwners = (refs: ReadonlyArray<string>): string[] => {
  const owners = new Map<string, string[]>()
  for (const ref of refs) { const own = owners.get(refObjectId(ref)) ?? []; own.push(ref); owners.set(refObjectId(ref), own) }
  const result: string[] = [], lists = [...owners.values()]
  for (let at = 0; lists.some(list => at < list.length); at++) for (const list of lists) if (list[at] !== undefined) result.push(list[at]!)
  return result
}

/**
 * The nodes a name stands for in a request: a node by id, element or label; else what it resolves to, a node's element
 * or a value a node binds; else a line (an edge by its element or a value it binds), which a route from starts where
 * it begins, one to ends where it ends, and around takes both ends of.
 */
const nodesFor = async (scene: ComposeScene, graph: NonNullable<Awaited<ReturnType<typeof topologyOf>>>, name: string, path: string, role: 'from' | 'to' | 'around'): Promise<ReadonlyArray<string> | ComposeIssue> => {
  const local = name.startsWith(`${graph.objectId}#`) ? name.slice(graph.objectId.length + 1) : name
  const node = graph.nodes.find(entry => entry.id === local || entry.element === local || same(entry.label, local) || (entry.shortLabel !== undefined && same(entry.shortLabel, local)))
  if (node !== undefined) return [node.id]
  const subject = await resolveSubject(scene, name, path, [graph.objectId])
  if (isIssue(subject)) return subject
  const ref = subject.kind === 'observable' ? subject.ref : undefined
  const element = subject.kind === 'element' ? subject.elementId : ref !== undefined ? (await declaredRefs(scene, [ref])).get(ref)?.element?.id : undefined
  const binds = (bindings: ReadonlyArray<{ readonly ref: string }>): boolean => ref !== undefined && bindings.some(binding => binding.ref === ref)
  const found = graph.nodes.find(entry => (entry.element ?? entry.id) === element) ?? graph.nodes.find(entry => binds(entry.bindings))
  if (found !== undefined) return [found.id]
  const line = graph.edges.find(entry => entry.id === element) ?? graph.edges.find(entry => binds(entry.bindings))
  if (line !== undefined) return role === 'from' ? [line.from.node] : role === 'to' ? [line.to.node] : [line.from.node, line.to.node]
  return { path, code: 'unknown_name', message: `"${name}" is not drawn in ${graph.objectId}'s topology` }
}

const topologyView = async (scene: ComposeScene, view: Extract<View, { kind: 'topology' }>, path: string, subjects: ReadonlyArray<Subject>): Promise<DraftView | ComposeIssue> => {
  const owners = new Set<string>()
  const aroundOwner = view.around?.length === 1 ? view.around[0] : undefined
  const exactOwner = aroundOwner === undefined ? undefined : scene.objects.find(object => object.id === aroundOwner)
  const whole = exactOwner !== undefined ? [exactOwner] : aroundOwner === undefined ? [] : scene.objects.filter(object => same(object.label, aroundOwner))
  const overviewOwner = whole.length === 1 ? whole[0]!.id : undefined
  if (overviewOwner !== undefined) {
    const subject = await resolveSubject(scene, overviewOwner, `${path}.around.0`)
    if (isIssue(subject)) return subject
    owners.add(overviewOwner)
    if (view.from !== undefined || view.to !== undefined) return { path, code: 'unknown_name', message: 'a whole-owner overview cannot also name route ends; name equipment anchors for a route' }
  }
  for (const [key, names] of [['from', view.from], ['to', view.to], ['around', view.around]] as const) for (const [index, name] of (names ?? []).entries()) {
    if (!name.includes('#')) continue
    const anchor = await resolveSubject(scene, name, `${path}.${key}.${index}`)
    if (isIssue(anchor)) return anchor
    for (const owner of subjectObjects(anchor)) owners.add(owner)
  }
  if (owners.size > 1) return unfit(path, 'one topology draws one owner; use a separate topology view per owner and qualified anchors')
  const candidates = subjects.filter(subject => subject.kind !== 'connection' && subject.kind !== 'collection' && (owners.size === 0 || owners.has(subject.objectId)))
  if (owners.size > 0 && candidates.length === 0) return notObserved(path, 'the qualified topology owner is not a subject; add that object as a subject')
  const resolved: DraftView[] = [], issues: ComposeIssue[] = [], visited = new Set<string>()
  for (const subject of candidates) {
    if (subject.kind === 'connection' || subject.kind === 'collection') continue
    if (visited.has(subject.objectId)) continue
    visited.add(subject.objectId)
    const graph = await topologyOf(scene, subject.objectId)
    if (graph === null) continue
    const nodes = async (names: ReadonlyArray<string> | undefined, key: 'from' | 'to' | 'around'): Promise<ReadonlyArray<string> | undefined | ComposeIssue> => {
      if (key === 'around' && overviewOwner === graph.objectId) return undefined
      if (names === undefined) return undefined
      const ids: string[] = []
      for (const [index, name] of names.entries()) {
        const found = await nodesFor(scene, graph, name, `${path}.${key}.${index}`, key)
        if (isIssue(found)) return found
        ids.push(...found)
      }
      return [...new Set(ids)]
    }
    const pick = (names: ReadonlyArray<string> | undefined, key: 'media' | 'groups'): ReadonlyArray<string> | undefined | ComposeIssue => {
      if (names === undefined) return undefined
      const pool = key === 'media' ? graph.media.map(entry => ({ id: entry.id, names: [entry.label] })) : graph.groups.map(entry => ({ id: entry.id, names: [entry.label, entry.shortLabel ?? entry.label] }))
      const ids = names.map(name => pool.find(entry => entry.id === name || entry.names.some(label => same(label, name)))?.id)
      const missing = names.find((_, index) => ids[index] === undefined)
      return missing === undefined ? ids as string[] : { path: `${path}.${key}`, code: 'unknown_name', message: `"${missing}" is not one of ${graph.objectId}'s ${key}`,
        didYouMean: [{ plugin: scene.objects.find(object => object.id === graph.objectId)!.pluginId, suggestions: pool.slice(0, 3).map(entry => entry.names[0]!) }] }
    }
    const parts = [await nodes(view.from, 'from'), await nodes(view.to, 'to'), await nodes(view.around, 'around'), pick(view.media, 'media'), pick(view.groups, 'groups')]
    const issue = parts.find(isIssue)
    if (issue !== undefined) { issues.push(issue); continue }
    const [from, to, around, media, groups] = (parts as ReadonlyArray<ReadonlyArray<string> | undefined>).map(ids => ids === undefined ? undefined : [...ids])
    const named = from !== undefined || to !== undefined || around !== undefined
    const fallback = named ? undefined : overviewOwner === graph.objectId ? { request: { overview: true as const } }
      : (await defaultViews(scene, subject)).find((entry): entry is Extract<DraftView, { kind: 'topology' }> => entry.kind === 'topology')
    if (!named && fallback === undefined) continue
    const request = { ...fallback?.request, ...(named ? { from, to, around } : {}), ...(media === undefined ? {} : { media }), ...(groups === undefined ? {} : { groups }), ...(view.reach === undefined ? {} : { reach: view.reach }) }
    resolved.push({ kind: 'topology', objectId: graph.objectId, request })
  }
  if (resolved.length === 1) return resolved[0]!
  if (resolved.length > 1) return { path, code: 'unknown_name', message: 'several subjects match this topology; qualify an anchor as objectId#element, or request separate views for each owner' }
  return issues[0] ?? notObserved(path, 'none of the subjects declares a topology')
}

const resolveView = async (scene: ComposeScene, view: View, path: string, subjects: ReadonlyArray<Subject>, kept: Kept): Promise<DraftView | ComposeIssue> => {
  const within = subjects.flatMap(subjectObjects)
  if (view.kind === 'trend') {
    const refs = await signalRefs(scene, view.signals, `${path}.signals`, within, kept, true)
    return isIssue(refs) ? refs : refs.length === 0 ? notObserved(`${path}.signals`, 'none of these is recorded') : { kind: 'trend', refs: [...refs], horizon: view.horizon ?? '10m' }
  }
  if (view.kind === 'values') {
    if (view.of !== undefined) {
      const collection = await resolveSubject(scene, { of: view.of }, path)
      return isIssue(collection) ? collection : { kind: 'collection', of: (collection as Extract<Subject, { kind: 'collection' }>).of }
    }
    const names = view.signals ?? subjects.flatMap(subject => subject.kind === 'observable' ? [subject.ref] : subject.kind === 'object' && subject.observed ? [subject.objectId]
      : subject.kind === 'element' ? [`${subject.objectId}#${subject.elementId}`] : [])
    if (names.length === 0) {
      const entity = subjects.find((subject): subject is Extract<Subject, { kind: 'object' }> => subject.kind === 'object' && !subject.observed)
      return entity === undefined ? notObserved(path, 'the subjects declare no values; name signals') : { kind: 'slots', objectId: entity.objectId }
    }
    const refs = await signalRefs(scene, names, `${path}.signals`, within, kept, false)
    return isIssue(refs) ? refs : { kind: 'values', refs: view.signals === undefined ? interleaveOwners(refs) : [...refs] }
  }
  if (view.kind === 'alerts') {
    if (view.scope === 'scene') return { kind: 'alerts', objectIds: 'scene' }
    const collection = subjects.find((subject): subject is Extract<Subject, { kind: 'collection' }> => subject.kind === 'collection')
    const members = collection === undefined ? [] : (await defaultViews(scene, collection)).flatMap(entry => entry.kind === 'alerts' && entry.objectIds !== 'scene' ? entry.objectIds : [])
    const objectIds = [...new Set([...within, ...members])].filter(id => visibleObject(scene, id) !== undefined)
    return objectIds.length === 0 ? notObserved(path, 'the subjects have no objects to show alerts of') : { kind: 'alerts', objectIds }
  }
  if (view.kind === 'topology') return topologyView(scene, view, path, subjects)
  if (view.of !== undefined) {
    const collection = await resolveSubject(scene, { of: view.of }, path)
    return isIssue(collection) ? collection : { kind: 'map', of: (collection as Extract<Subject, { kind: 'collection' }>).of, ...(view.within === undefined ? {} : { within: view.within }) }
  }
  if (view.around !== undefined) {
    const around: ObjectId[] = []
    for (const [index, name] of view.around.entries()) {
      const subject = await resolveSubject(scene, name, `${path}.around.${index}`, within)
      if (isIssue(subject)) return subject
      if (subject.kind === 'collection') return { path: `${path}.around.${index}`, code: 'unknown_name', message: `"${name}" is a collection; use "of"` }
      around.push(...subjectObjects(subject))
    }
    return view.within === undefined ? { kind: 'map', objectIds: [...new Set(around)] } : { kind: 'map', around: around[0]!, within: view.within }
  }
  const collection = subjects.find((subject): subject is Extract<Subject, { kind: 'collection' }> => subject.kind === 'collection')
  if (collection !== undefined) return { kind: 'map', of: collection.of, ...(view.within === undefined ? {} : { within: view.within }) }
  const placed = within.filter(id => visibleObject(scene, id)?.spatial.position !== undefined)
  return placed.length === 0 ? notObserved(path, 'none of the subjects has a position') : { kind: 'map', objectIds: [...new Set(placed)], ...(view.within === undefined ? {} : { within: view.within }) }
}

/**
 * A default as an answer shows it: each lead request as the values it leads with now, so the card an answer cites and
 * the rows its vignette draws stay the same values (a window's default reads its requests again each sample).
 */
const answered = async (scene: ComposeScene, drafts: ReadonlyArray<DraftView>): Promise<ReadonlyArray<DraftView>> => Promise.all(drafts.map(async view => {
  if (view.kind !== 'values' || view.lead === undefined) return view
  const rows = view.rows ?? LEAD_ROWS
  const refs = [...new Set([...view.refs ?? [], ...(await leadNow(scene, view.lead, rows)).refs])].slice(0, rows)
  return { kind: 'values', refs } as DraftView
}))

/** Defaults compare owners within one frame. Values keep each owner's lead
 * order, interleaved before fitting; one owner's drawing cannot stand for all. */
const mergeDefaults = (lists: ReadonlyArray<ReadonlyArray<DraftView>>, quiet: (view: DraftView) => boolean): { readonly views: ReadonlyArray<DraftView>; readonly adjusted: ReadonlyArray<DisplayCardAdjustment> } => {
  const merged: DraftView[] = []
  for (const view of lists.flat()) {
    const known = merged.find(entry => entry.kind === view.kind)
    if (known?.kind === 'values' && view.kind === 'values') merged[merged.indexOf(known)] = { kind: 'values', refs: [...new Set([...known.refs ?? [], ...view.refs ?? []])] }
    else if (known?.kind === 'trend' && view.kind === 'trend') known.refs.splice(0, Infinity, ...new Set([...known.refs, ...view.refs]))
    else if (known?.kind === 'alerts' && view.kind === 'alerts' && known.objectIds !== 'scene' && view.objectIds !== 'scene') {
      merged[merged.indexOf(known)] = { kind: 'alerts', objectIds: [...new Set([...known.objectIds, ...view.objectIds])] }
    } else if (known?.kind === 'map' && view.kind === 'map' && known.objectIds !== undefined && view.objectIds !== undefined) known.objectIds.splice(0, Infinity, ...new Set([...known.objectIds, ...view.objectIds]))
    else if (known === undefined || view.kind === 'slots') merged.push(structuredClone(view) as DraftView)
  }
  const values = merged.find(view => view.kind === 'values')
  if (values?.kind === 'values') {
    merged[merged.indexOf(values)] = { ...values, refs: interleaveOwners(values.refs ?? []) }
  }
  const graphOwners = new Set(lists.flat().flatMap(view => view.kind === 'topology' ? [view.objectId] : []))
  const adjusted: DisplayCardAdjustment[] = graphOwners.size > 1 ? [{ kind: 'scope', text: `Topologies of ${graphOwners.size} owners not shown; request separate views with objectId#element anchors` }] : []
  const order = ['values', 'trend', 'slots', 'alerts', 'entity', 'collection', 'topology', 'map']
  const sorted = merged.filter(view => graphOwners.size <= 1 || view.kind !== 'topology').sort((left, right) => order.indexOf(left.kind) - order.indexOf(right.kind))
  // Every default holds its alerts view (plan §2 rule 3); where they hold more views than four, one with nothing to
  // list gives way first, so an answer on two entities keeps their map.
  const giving = new Set(sorted.filter(quiet).slice(0, Math.max(0, sorted.length - 4)))
  return { views: sorted.filter(view => !giving.has(view)).slice(0, 4), adjusted }
}

const covers = (views: ReadonlyArray<ResolvedView>, subject: Subject, alertsOnly: boolean, sceneAlertOwners: ReadonlySet<string>): boolean => views.some(view => {
  // A pure scene-alert request deliberately needs no subject values. In a
  // mixed display, its global scope must not hide a quietly missing owner.
  if (view.kind === 'alerts' && view.objectIds === 'scene') return alertsOnly
    || (subject.kind === 'object' && sceneAlertOwners.has(subject.objectId))
  if (subject.kind === 'collection') return (view.kind === 'collection' || view.kind === 'map') && JSON.stringify(view.of) === JSON.stringify(subject.of)
  if (subject.kind === 'observable' && (view.kind === 'values' || view.kind === 'trend')) return view.refs?.includes(subject.ref) === true
  const objects: ReadonlyArray<string> = view.kind === 'values' ? [...(view.refs ?? []).map(refObjectId), ...view.lead === undefined ? [] : [view.lead.objectId]]
    : view.kind === 'trend' ? view.refs.map(refObjectId) : view.kind === 'slots' || view.kind === 'topology' ? [view.objectId]
    : view.kind === 'entity' ? view.objectIds : view.kind === 'alerts' && view.objectIds !== 'scene' ? view.objectIds : view.kind === 'map' ? view.objectIds ?? [] : []
  return subjectObjects(subject).some(objectId => objects.includes(objectId))
})

const atLeastCaution = (priority: string | undefined): boolean => priority !== undefined && priorityLevels.indexOf(priority as never) >= priorityLevels.indexOf('caution')
const countAdjustment = (adjusted: DisplayCardAdjustment[], adjustment: DisplayCardAdjustment): void => { if (adjusted.length < MAX_ADJUSTMENTS) adjusted.push(adjustment) }
/** "1 pen", "3 pens": a count with its noun. */
const counted = (count: number, noun: string): string => `${count} ${count === 1 ? noun : `${noun}s`}`

/** Completion, fit, card and state: the shared second half of a composed vignette and a World default. */
/** The alert lines a World default's own alerts view keeps though none are raised yet, so an upset's first alerts show as they come. */
const WATCHED_ALERT_LINES = 4

/** Defaults fit a compact frame; requested views form a scrollable document.
 * The publication height remains a viewport hint, not a content admission cap. */
type Frame = 'chat' | 'window' | 'requested'
/** `onDashboard`: a dashboard section's (A4), whose run frame carries the scene's alerts: completion adds no alerts view, and one asked for stays. */
const finish = async (scene: ComposeScene, title: string, by: 'assistant' | undefined, subjects: ReadonlyArray<Subject>, drafts: ReadonlyArray<DraftView>, kept: Kept, frame: Frame, chipped: ReadonlyArray<string> = [], why?: string, onDashboard?: true, adjustments: ReadonlyArray<DisplayCardAdjustment> = []): Promise<ComposeOutcome> => {
  const adjusted: DisplayCardAdjustment[] = [...adjustments]
  const requestedDocument = frame === 'requested'
  /** What the fit leaves out, counted on the card (Q15: never silent). */
  let dropped = 0
  const views = drafts.map(view => structuredClone(view) as DraftView)
  const topologyHeadingRows = views.filter(view => view.kind === 'topology').length > 1 ? 1 : 0
  // Completion: the subjects' alerts at caution or above, but on a dashboard, whose run frame shows them.
  const subjectIds = [...new Set(subjects.flatMap(subjectObjects))].filter(id => visibleObject(scene, id) !== undefined)
  const pressing = onDashboard === true ? [] : subjectIds.flatMap(id => visibleObject(scene, id)!.alerts.filter(alert => atLeastCaution(alert.priority)))
  if (pressing.length > 0 && !views.some(view => view.kind === 'alerts')) {
    if (views.length < 4) views.push({ kind: 'alerts', objectIds: subjectIds.filter(id => visibleObject(scene, id)!.alerts.length > 0) })
    else { dropped += pressing.length; countAdjustment(adjusted, { kind: 'layout', text: `${pressing.length} alerts at caution or above not shown` }) }
  }
  // Completion: the lead, the shortest time to act among the subjects' lead values, in the first values or trend view;
  // a lead request leads as its plugin ranks each sample, so a vignette holding one is not completed.
  const requested = views.some(view => view.kind === 'values' && view.lead !== undefined)
  const leads = requested ? [] : (await Promise.all(subjects.flatMap(subject => subject.kind === 'object' && subject.observed ? [leadRefs(scene, subject.objectId)] : []))).flat()
  const shown = views.flatMap(view => view.kind === 'values' || view.kind === 'trend' ? view.refs ?? [] : [])
  const acting = leads.length === 0 ? [] : (await scene.port.read({ refs: [...new Set([...leads, ...shown])] })).observations.filter(observation => observation.timeToAct !== undefined)
  const lead = [...acting].sort((left, right) => left.timeToAct!.seconds - right.timeToAct!.seconds)[0]
  const first = views.findIndex(view => view.kind === 'values' || view.kind === 'trend')
  const into = views[first]
  if (lead !== undefined && (into?.kind === 'values' || into?.kind === 'trend') && !shown.includes(lead.ref)) views[first] = { ...into, refs: [lead.ref, ...into.refs ?? []] } as DraftView

  // Fit: each view within its caps, rows allotted; what it cannot keep is named, never silently dropped.
  const issues: ComposeIssue[] = []
  const fitted: ResolvedView[] = []
  /** Each fitted alerts view's rows for the alerts it has now (its head, every alert up to eight, "+N more"). */
  const alertsNeed = new Map<ResolvedView, number>()
  /** Each fitted drawing's height as its layout reaches, in grid rows (a half row too): what the renderer scrolls by. */
  const heights = new Map<ResolvedView, number>()
  const declared = await declaredRefs(scene, views.flatMap(view => view.kind === 'values' || view.kind === 'trend' ? view.refs ?? [] : []))
  const trim = (path: string, refs: ReadonlyArray<string>, cap: number, what: string): ReadonlyArray<string> => {
    const readable = refs.filter(ref => declared.has(ref))
    const hidden = refs.length - readable.length
    if (hidden > 0) countAdjustment(adjusted, { kind: 'access', text: `${hidden} values this caller may not read are not shown` })
    const named = readable.filter(ref => kept.refs.has(ref))
    if (named.length > cap) { issues.push(unfit(path, `${named.length} named ${what}s exceed the ${cap} one view shows`)); return [] }
    const keep = [...named, ...readable.filter(ref => !kept.refs.has(ref))].slice(0, cap)
    if (readable.length > keep.length) { dropped += readable.length - keep.length; countAdjustment(adjusted, { kind: 'layout', text: `${counted(readable.length - keep.length, what)} not shown` }) }
    return readable.filter(ref => keep.includes(ref))
  }
  for (const [index, view] of views.entries()) {
    const path = `views.${index}`
    if (view.kind === 'values' && view.lead !== undefined) {
      // A lead request reserves its rows now for whatever it leads with later: its named values, then as many as it
      // may lead with (stopped or not), at most its own cap or the column's eight.
      // Each criterion it may lead with takes a row beyond the column's eight; its element's table its own rows after them.
      const refs = trim(path, view.refs ?? [], 16, 'value')
      const plan = await planLead(scene, view.lead)
      const led = (await readLeads(scene, [plan])).led[0]!
      const pool = led.pool.filter(ref => !refs.includes(ref))
      const rows = Math.min(view.rows ?? refs.length + LEAD_ROWS + led.criteria.length, refs.length + pool.length)
      const table = view.table === true ? tableRows(plan.table) : 0
      // A window default's lead rows stand under a heading, with the margins of those near or past a limit after them
      // (W4.2); a few values beside one named (an observable's default, its rows given) stand without.
      const zones = frame === 'window' && view.rows === undefined ? zoneRows({ zones: true }) : 0
      if (rows > 0) fitted.push({ kind: 'values', ...(refs.length === 0 ? {} : { refs: [...refs] }), lead: view.lead, ...(table > 0 ? { table: true } : {}), ...(zones > 0 ? { zones: true } : {}), rows: rows + table + zones })
    } else if (view.kind === 'values') {
      const refs = trim(path, view.refs ?? [], 16, 'value')
      const values = refs.map(ref => declared.get(ref)!)
      // Rows as they are drawn: one table of parallel values, or values grouped by element (W7.4), or a row each.
      const named = values.map(valueOf)
      const blocks = valueBlocks(named, value => declared.get(value.ref)!.object.label)
      if (refs.length > 0) fitted.push({ kind: 'values', refs: [...refs], rows: groupValues(named)?.rows ?? (blocks === null ? refs.length : blockRows(blocks)) })
    } else if (view.kind === 'trend') {
      const recorded = view.refs.filter(ref => declared.get(ref)?.observable.series != null)
      const refs = trim(path, recorded, 12, 'pen')
      const strips = stripsOf(refs.map(ref => valueOf(declared.get(ref)!)))
      const inStrips = strips.slice(0, 4).flat().map(value => value.ref)
      if (refs.some(ref => kept.refs.has(ref) && !inStrips.includes(ref))) issues.push(unfit(path, 'the named pens need more than four strips of four'))
      else if (inStrips.length > 0) {
        if (inStrips.length < refs.length) { dropped += refs.length - inStrips.length; countAdjustment(adjusted, { kind: 'layout', text: `${counted(refs.length - inStrips.length, 'pen')} not shown` }) }
        fitted.push({ ...view, refs: inStrips, rows: trendRows(strips.slice(0, 4)) })
      }
    } else if (view.kind === 'alerts') {
      // A state names at most 48 objects: those whose alerts lead in the context's order stay, the rest are counted.
      let objectIds = view.objectIds
      if (objectIds !== 'scene' && objectIds.length > MAX_OBJECTS) {
        const leading = [...new Set(alertsOf(scene, { ...view, objectIds, rows: 1 }).map(row => row.objectId))]
        const keep = [...leading, ...objectIds.filter(id => !leading.includes(id))].slice(0, MAX_OBJECTS)
        const cut = objectIds.filter(id => !keep.includes(id))
        const lost = alertsOf(scene, { ...view, objectIds: cut, rows: 1 }).length
        dropped += lost
        countAdjustment(adjusted, { kind: 'layout', text: `${lost} alerts of ${cut.length} more objects not shown` })
        objectIds = objectIds.filter(id => keep.includes(id))
      }
      const needed = alertRowsFor(scene, { ...view, objectIds, rows: 1 })
      // A World default is watched: its alerts keep room for the first of those still to come (an element's, an observable's too).
      const watched: ResolvedView = { ...view, objectIds, rows: frame === 'window' ? Math.max(1 + WATCHED_ALERT_LINES, needed) : needed }
      alertsNeed.set(watched, needed)
      fitted.push(watched)
    } else if (view.kind === 'slots') {
      const object = visibleObject(scene, view.objectId)
      if (object !== undefined) fitted.push({ ...view, rows: Math.max(1, slotsOf(scene, object).length) })
    } else if (view.kind === 'entity' || view.kind === 'collection') {
      if (view.kind === 'entity' && view.objectIds.length > MAX_OBJECTS) {
        dropped += view.objectIds.length - MAX_OBJECTS
        countAdjustment(adjusted, { kind: 'layout', text: `${view.objectIds.length - MAX_OBJECTS} of ${view.objectIds.length} related objects not listed` })
        view.objectIds.splice(MAX_OBJECTS)
      }
      const count = entityRows(scene, { ...view, rows: VIGNETTE_MAX_ROWS } as Extract<ResolvedView, { kind: 'entity' | 'collection' }>).rows.length
      fitted.push({ ...view, rows: 1 + Math.max(1, Math.min(ENTITY_ROWS, count)) + (count > ENTITY_ROWS ? 1 : 0) } as ResolvedView)
    } else if (view.kind === 'topology') {
      const graph = await topologyOf(scene, view.objectId)
      let request = view.request
      let scoped = graph === null ? null : scopeWithin(graph, request)
      let drawing = scoped?.ok === true ? await drawingOf(scene, scoped.scoped) : null
      // A one-ended or around request whose drawing does not verify draws nearer, a link less at a time, as named otherwise.
      if (graph !== null && drawing === null && scoped?.ok === true && request.overview !== true && !(request.from !== undefined && request.to !== undefined)) {
        for (let reach = (scoped.reach ?? request.reach ?? TOPOLOGY_REACH) - 1; reach >= 1; reach -= 1) {
          const asked = { ...request, reach }
          const narrowed = scopeWithin(graph, asked)
          const drawn = narrowed.ok ? await drawingOf(scene, narrowed.scoped) : null
          if (!narrowed.ok || drawn === null) continue
          countAdjustment(adjusted, { kind: 'scope', text: `drawn ${reach} ${reach === 1 ? 'link' : 'links'} out to fit` })
          ;[request, scoped, drawing] = [asked, { ok: true, scoped: narrowed.scoped }, drawn]
          break
        }
      }
      // Around one item, with no medium named: as today's detail does, every service the item carries out to the
      // furthest reach that fits the ceilings (a default tries this first); else one service at a time, in the order
      // of the item's own ports, the others stopped at it, and the card names them.
      const item = request.around?.length === 1 && request.media === undefined ? graph?.nodes.find(node => node.id === request.around![0]) : undefined
      if (graph !== null && item !== undefined && (drawing === null || !kept.explicit.has(index))) {
        const services = [...new Set(item.ports.flatMap(port => port.media))].filter(medium => graph.edges.some(edge => edge.medium === medium && (edge.from.node === item.id || edge.to.node === item.id)))
        const name = (id: string): string => graph.media.find(entry => entry.id === id)?.label ?? id
        const reaches = Array.from({ length: TOPOLOGY_REACH }, (_, step) => TOPOLOGY_REACH - step)
        const ladder = [...reaches.map(reach => ({ media: services, reach })), ...services.flatMap(medium => reaches.map(reach => ({ media: [medium], reach })))]
        for (const step of ladder) {
          const asked = { ...request, media: [...step.media], reach: step.reach }
          const narrowed = scopeWithin(graph, asked)
          const drawn = narrowed.ok ? await drawingOf(scene, narrowed.scoped) : null
          if (!narrowed.ok || drawn === null) continue
          if (step.media.length < services.length) countAdjustment(adjusted, { kind: 'scope', text: `drawn for ${name(step.media[0]!)} only; also: ${services.filter(other => other !== step.media[0]).map(name).join(', ')}`.slice(0, 200) })
          const reach = narrowed.reach ?? step.reach
          if (reach < TOPOLOGY_REACH) countAdjustment(adjusted, { kind: 'scope', text: `drawn ${reach} ${reach === 1 ? 'link' : 'links'} out to fit` })
          ;[request, scoped, drawing] = [{ ...asked, reach }, { ok: true, scoped: narrowed.scoped }, drawn]
          break
        }
      }
      // A layout may end on a half grid unit: its rows are the whole units it reaches into (scaled below if the frame is short).
      const naturalRows = drawing === null ? 0 : Math.ceil(drawing.layout.height) + 1 + topologyHeadingRows
      // Each drawing keeps its established section viewport and text floor;
      // several requested sections may extend the containing document.
      const rows = requestedDocument ? Math.min(naturalRows, VIGNETTE_MAX_ROWS) : naturalRows
      if (rows < naturalRows) countAdjustment(adjusted, { kind: 'layout', text: 'A drawing scrolls within its section at readable text size' })
      if (scoped?.ok !== true || drawing === null) {
        const why = scoped === null ? 'no topology' : !scoped.ok ? scoped.reason : 'no drawing verifies'
        if (kept.explicit.has(index)) issues.push(unfit(path, `the topology cannot be drawn in one vignette (${why})`))
        else countAdjustment(adjusted, { kind: 'layout', text: `topology not shown (${why})` })
        continue
      }
      if (scoped.reach !== undefined) countAdjustment(adjusted, { kind: 'scope', text: `reach narrowed to ${scoped.reach} links to draw at most 60 nodes` })
      const drawn: ResolvedView = { ...view, request: { ...request, ...(scoped.reach === undefined ? {} : { reach: scoped.reach }) }, rows }
      heights.set(drawn, drawing.layout.height)
      fitted.push(drawn)
    } else {
      // A map's objects beyond 48 are not framed: said, not counted as card items (a map shows none).
      if (view.objectIds !== undefined && view.objectIds.length > MAX_OBJECTS) {
        countAdjustment(adjusted, { kind: 'layout', text: `${view.objectIds.length - MAX_OBJECTS} objects beyond ${MAX_OBJECTS} not framed on the map` })
        view.objectIds.splice(MAX_OBJECTS)
      }
      fitted.push({ ...view, rows: 2 })
    }
  }
  if (issues.length > 0) return refuse(issues)
  // Rows: alerts and tables give way first, then the frame does not fit and compose refuses.
  // The chips: the object's own states the caller can read, in declared order, on the title row (W4.1).
  const readableChips = await declaredRefs(scene, chipped)
  const chips = chipped.filter(ref => readableChips.has(ref))
  // The frame: title and footer, the trip line's row of a view about one object that can trip (keepsTripLine: empty at
  // rest, so nothing moves when one trips), an answer's notice line (W8.2).
  const frameRows = FRAME_ROWS + (await keepsTripLine(scene, fitted) ? 1 : 0) + (by === 'assistant' ? 1 : 0)
  const stacked = (): number => fitted.reduce((sum, view) => sum + view.rows, 0)
  // In a window, a drawing taller than the stack leaves, a flow's or a network's, stands beside a column of every other
  // view (Q20): its rows are then the frame's less its own, not what the column leaves under it.
  const left = fitted.find(view => view.kind === 'topology')
  const sideBySide = (): number => Math.max(left?.rows ?? 0, fitted.reduce((sum, view) => sum + (view === left ? 0 : view.rows), 0))
  const beside = frame === 'window' && left !== undefined && frameRows + stacked() > VIGNETTE_MAX_ROWS
  const total = (): number => frameRows + (beside ? sideBySide() : stacked())
  // A window's alerts keep a head, eight alerts and "+N more" (W2.5): its drawing is scaled first.
  const alertsFloor = frame === 'window' ? 2 + ALERT_LINES_AT_LEAST : 3
  for (const view of fitted) if (!requestedDocument && total() > VIGNETTE_MAX_ROWS && (view.kind === 'alerts' || view.kind === 'entity' || view.kind === 'collection')) (view as { rows: number }).rows = Math.min(view.rows, view.kind === 'alerts' ? alertsFloor : 5)
  // A trend gives way a strip at a time from its last while the frame is `over` its rows, keeping one and every strip
  // with a named pen: a strip keeps its five rows (W5.4), and what it leaves out is counted. Before a pen drops, a
  // watched alerts list gives the empty lines it keeps beyond the alerts it has now, where they are enough to keep it:
  // every alert it has still shows, each on its row.
  const trendsGiveWay = (over: () => number): void => {
    const spare = (): number => [...alertsNeed].reduce((sum, [list, need]) => sum + Math.max(0, list.rows - need), 0)
    for (const view of fitted) {
      if (view.kind !== 'trend') continue
      let strips = stripsOf(view.refs.map(ref => valueOf(declared.get(ref)!)))
      let cut = 0
      while (over() > 0 && strips.length > 1 && !strips.at(-1)!.some(pen => kept.refs.has(pen.ref))) {
        if (spare() >= over()) {
          for (const [list, need] of alertsNeed) (list as { rows: number }).rows -= Math.min(over(), Math.max(0, list.rows - need))
          break
        }
        cut += strips.at(-1)!.length
        strips = strips.slice(0, -1)
        Object.assign(view, { refs: strips.flat().map(pen => pen.ref), rows: trendRows(strips) })
      }
      if (cut > 0) { dropped += cut; countAdjustment(adjusted, { kind: 'layout', text: `${counted(cut, 'pen')} not shown` }) }
    }
  }
  // Beside a drawing, a column too tall for the frame gives way first, whatever the drawing's size.
  if (beside) trendsGiveWay(() => frameRows + fitted.reduce((sum, view) => sum + (view === left ? 0 : view.rows), 0) - VIGNETTE_MAX_ROWS)
  // Then a drawing takes the rows left, never fewer than a third of its height or eight rows. It is scaled to them only
  // down to its text floor (drawingScale): rows that do not hold it there show it at the floor, scrolling within them.
  // The card says which.
  for (const view of fitted) {
    if (requestedDocument || total() <= VIGNETTE_MAX_ROWS || view.kind !== 'topology') continue
    const natural = view.rows
    const rows = Math.max(8, Math.ceil((natural - 1) / 3) + 1, natural - (total() - VIGNETTE_MAX_ROWS))
    if (beside && view === left && fitted.reduce((sum, other) => sum + (other === left ? 0 : other.rows), 0) + frameRows > VIGNETTE_MAX_ROWS) continue
    if (rows >= natural) continue
    ;(view as { rows: number }).rows = rows
    const height = heights.get(view)!
    const scale = drawingScale({ rows, layout: { height } })
    // In view as the renderer shows it: its rows but the attribution's, of its height at that scale.
    const shown = (rows - 1) / (height * scale)
    countAdjustment(adjusted, { kind: 'layout', text: shown < 1
      ? `drawing scaled to ${Math.round(100 * scale)} %, its text floor, and scrolls: ${Math.floor(100 * shown)} % of its height in view`
      : `drawing scaled to ${Math.round(100 * scale)} % to fit` })
  }
  // Stacked, a trend gives way only after the drawing is scaled.
  if (!requestedDocument) trendsGiveWay(() => total() - VIGNETTE_MAX_ROWS)
  // Beside a drawing, the column's alerts take the rows it leaves under the other views: the list fills its frame (W2.5).
  const list = beside ? fitted.find(view => view.kind === 'alerts') : undefined
  const column = fitted.reduce((sum, view) => sum + (view === left ? 0 : view.rows), 0)
  if (list !== undefined && left!.rows > column) (list as { rows: number }).rows += left!.rows - column
  if (total() > VIGNETTE_MAX_ROWS) {
    if (!requestedDocument) return refuse([unfit('views', `the views need ${total()} rows; one vignette holds ${VIGNETTE_MAX_ROWS}`)])
    countAdjustment(adjusted, { kind: 'layout', text: 'Display continues vertically; scroll to see every requested view' })
  }
  const alertsOnly = drafts.every(view => view.kind === 'alerts')
  const sceneAlertOwners = new Set(fitted.flatMap(view => view.kind === 'alerts' && view.objectIds === 'scene' ? alertsOf(scene, view).map(row => row.objectId) : []))
  const uncovered = subjects.findIndex(subject => !covers(fitted, subject, alertsOnly, sceneAlertOwners))
  if (fitted.length === 0 || uncovered >= 0) return refuse([unfit(uncovered >= 0 ? `subjects.${uncovered}` : 'views', 'nothing this vignette can show is about this subject')])

  const at = scene.clock === undefined ? { at: new Date().toISOString(), clock: 'wall' as const } : { at: scene.clock.currentTime, clock: 'simulation' as const }
  // An answer's vignette keeps the model each object it reads or draws had (its topology's revision, which changes only
  // with the model, never with a mode or a sample), to say when it changed after the answer (W8.2).
  const modelled = [...new Set(fitted.flatMap(view => view.kind === 'values' ? [...(view.refs ?? []).map(refObjectId), ...view.lead === undefined ? [] : [view.lead.objectId]]
    : view.kind === 'trend' ? view.refs.map(refObjectId) : view.kind === 'topology' || view.kind === 'slots' ? [view.objectId] : []))]
  const models = by !== 'assistant' ? {} : Object.fromEntries((await Promise.all(modelled.map(async objectId => [objectId, (await topologyOf(scene, objectId))?.revision] as const)))
    .filter((entry): entry is readonly [ObjectId, string] => entry[1] !== undefined))
  const state = vignetteStateSchema.parse({
    title: title.slice(0, 80), ...(by === undefined ? {} : { by }), at, ...(chips.length === 0 ? {} : { chips }), ...(beside ? { beside: true } : {}),
    ...(why === undefined ? {} : { why }), ...(Object.keys(models).length === 0 ? {} : { models }), views: fitted,
  })
  if (JSON.stringify(state).length > MAX_STATE) return refuse([unfit('views', `the vignette names more than its ${MAX_STATE}-character state holds`)])
  const about: CardSubjects = {
    elements: subjects.flatMap(subject => subject.kind === 'element' ? [{ objectId: subject.objectId, elementId: subject.elementId }] : []),
    refs: subjects.flatMap(subject => subject.kind === 'observable' ? [subject.ref] : []),
  }
  return { ok: true, state, card: await cardOf(scene, state, kept, adjusted, dropped, about), rows: total() }
}

/**
 * The card of a fitted state: every value it reads, the alerts and table rows its rows hold; each one a section leaves
 * out is counted and said. The subjects' readings come before alerts, and past readings, alerts past the worst three
 * are a count (W7.2).
 */
const cardOf = async (scene: ComposeScene, state: VignetteState, kept: Kept, fitted: ReadonlyArray<DisplayCardAdjustment>, dropped: number, about: CardSubjects): Promise<DisplayCard> => {
  // Named values first, then the chips' and the views' own values, then what a drawing binds on the subjects; the rest
  // of what a drawing binds comes after the alerts and tables.
  const { leads, refs: read, observations } = await readNow(scene, state)
  const own = readsOf(state, leads).refs
  const declared = await declaredRefs(scene, read)
  const named = [...new Set([...read.filter(ref => kept.refs.has(ref)), ...own])].filter(ref => read.includes(ref))
  const refs = [...named, ...read.filter(ref => !named.includes(ref) && onSubjects(about, declared.get(ref)))]
  const bound = read.filter(ref => !refs.includes(ref))
  // The devices each alerts view's objects bundle: an alert on a subject element's device is the subject's own.
  const parents = new Map<string, ReadonlyMap<string, string>>()
  for (const objectId of new Set(state.views.flatMap(view => view.kind === 'alerts' && view.objectIds !== 'scene' ? view.objectIds : []))) {
    parents.set(objectId, new Map(((await declarationOf(scene, objectId))?.elements ?? []).flatMap(element => element.parent === undefined ? [] : [[element.id, element.parent] as const])))
  }
  const parentOf = (objectId: string, elementId: string): string | undefined => parents.get(objectId)?.get(elementId)
  const valueItems = (list: ReadonlyArray<string>) => list.flatMap(ref => declared.has(ref) ? [valueItem(declared.get(ref)!, observations.find(observation => observation.ref === ref))] : [])
  const adjusted = [...fitted]
  let hidden = dropped
  const left = (count: number, total: number, what: string, where = 'not shown'): void => {
    if (count <= 0) return
    hidden += count
    countAdjustment(adjusted, { kind: 'layout', text: `${count} of ${total} ${what} ${where}` })
  }
  const items = [
    ...valueItems(refs),
    ...state.views.flatMap(view => {
      if (view.kind !== 'alerts') return []
      const rows = alertsOf(scene, view)
      const listed = cardAlerts(rows, view.rows - 1, refs.length > 0, about, parentOf)
      // Past readings the card lists three of the alerts its display shows; alone, what its list shows.
      left(rows.length - listed.length, rows.length, 'alerts', refs.length > 0 ? 'not on the card' : 'not shown')
      return listed.map(alertItem)
    }),
    ...state.views.flatMap(view => {
      if (view.kind === 'entity' || view.kind === 'collection') {
        const { rows, more } = entityRows(scene, view)
        const category = view.kind === 'collection' ? scene.plugins.find(plugin => plugin.descriptor.id === view.of.pluginId)?.presentation.categories.find(entry => entry.id === view.of.categoryId)?.label : undefined
        left(more, rows.length + more, category ?? 'objects')
        return rows.map(entityItem)
      }
      const object = view.kind === 'slots' ? visibleObject(scene, view.objectId) : undefined
      if (object === undefined) return []
      const slots = slotsOf(scene, object)
      const signals = Object.keys(object.telemetry?.signals ?? {}).length
      left(signals - slots.filter(slot => slot.key.startsWith('telemetry:')).length, signals, 'telemetry signals')
      return slotItems(object.id, object.label, slots, Object.fromEntries(slots.map(({ key, value, since }) => [key, { value, ...(since === undefined ? {} : { since }) }])))
    }),
    ...valueItems(bound),
  ]
  return assembleCard(state.at, items, adjusted, hidden)
}

/** `onDashboard`: composed to pin on a dashboard (A4), so completion adds no alerts view (finish). */
export const composeVignette = async (scene: ComposeScene, spec: DisplaySpec, onDashboard?: true): Promise<ComposeOutcome> => {
  const subjects: Subject[] = []
  const issues: ComposeIssue[] = []
  for (const [index, name] of spec.subjects.entries()) {
    const subject = await resolveSubject(scene, name, `subjects.${index}`)
    if (isIssue(subject)) issues.push(subject)
    else subjects.push(subject)
  }
  if (issues.length > 0) return refuse(issues)
  const kept: Kept = { refs: new Set(subjects.flatMap(subject => subject.kind === 'observable' ? [subject.ref] : [])), explicit: new Set() }
  if (spec.views.length === 0) {
    const defaults = await Promise.all(subjects.map(async subject => answered(scene, await defaultViews(scene, subject))))
    const quiet = (view: DraftView): boolean => view.kind === 'alerts' && view.objectIds !== 'scene' && alertsOf(scene, { ...view, rows: 1 }).length === 0
    const merged = mergeDefaults(defaults, quiet)
    return finish(scene, spec.title, 'assistant', subjects, merged.views, kept, 'chat', await chipsOf(scene, subjects), whyOf(spec), onDashboard, merged.adjusted)
  }
  const views: DraftView[] = []
  for (const [index, view] of spec.views.entries()) {
    const resolved = await resolveView(scene, view, `views.${index}`, subjects, kept)
    if (isIssue(resolved)) issues.push(resolved)
    else { if (view.kind === 'topology' && (view.from ?? view.to ?? view.around ?? view.media) !== undefined) kept.explicit.add(views.length); views.push(resolved) }
  }
  return issues.length > 0 ? refuse(issues) : finish(scene, spec.title, 'assistant', subjects, views, kept, 'requested', [], whyOf(spec), onDashboard)
}

/** Why an answer's vignette was composed: its question, and its need where given (W8.2). */
const whyOf = (spec: DisplaySpec): string => spec.need === undefined ? spec.question : `${spec.question} — ${spec.need}`

/** A subject's World default: what a person opens from the map, a procedure tag or the display window. */
export const composeDefault = async (scene: ComposeScene, name: string | Extract<DisplaySpec['subjects'][number], { of: unknown }>): Promise<ComposeOutcome> => {
  const subject = await resolveSubject(scene, name, 'subject')
  if (isIssue(subject)) return refuse([subject])
  const kept: Kept = { refs: new Set(subject.kind === 'observable' ? [subject.ref] : []), explicit: new Set() }
  return finish(scene, await titleOf(scene, subject), undefined, [subject], await defaultViews(scene, subject), kept, 'window', await chipsOf(scene, [subject]))
}

/**
 * An object's leads as a dashboard shows them (A4): what its plugin leads with each sample, then each list of `parts`
 * (its parts' readings) as values, named so they lead its card, framed as a window frames a default; no alerts view, as
 * the dashboard's run frame shows them.
 */
export const composeLeads = async (scene: ComposeScene, objectId: ObjectId, parts: ReadonlyArray<ReadonlyArray<string>>): Promise<ComposeOutcome> => {
  const subject = await resolveSubject(scene, objectId, 'subject')
  if (isIssue(subject)) return refuse([subject])
  const named = parts.slice(0, 3)
  const drafts: DraftView[] = [{ kind: 'values', lead: { objectId } }, ...named.map((refs): DraftView => ({ kind: 'values', refs: [...refs] }))]
  return finish(scene, await titleOf(scene, subject), undefined, [subject], drafts, { refs: new Set(named.flat()), explicit: new Set() }, 'window', [], undefined, true)
}

/** The rows a fitted state takes, its frame counted as finish counts it: a stored dashboard pin's. */
export const stateRows = async (scene: ComposeScene, state: VignetteState): Promise<number> => {
  const left = state.beside === true ? state.views.find(view => view.kind === 'topology') : undefined
  const column = state.views.reduce((sum, view) => sum + (view === left ? 0 : view.rows), 0)
  return FRAME_ROWS + (await keepsTripLine(scene, state.views) ? 1 : 0) + (state.by === 'assistant' ? 1 : 0) + Math.max(left?.rows ?? 0, column)
}

/** A state's card as it reads now, the values it names first: a stored dashboard pin's. */
export const cardOfState = (scene: ComposeScene, state: VignetteState): Promise<DisplayCard> =>
  cardOf(scene, state, { refs: new Set(state.views.flatMap(view => view.kind === 'values' ? view.refs ?? [] : [])), explicit: new Set() }, [], 0, { elements: [], refs: [] })

/** A whole-object default's chips: each declared object's own states, at most eight. */
const chipsOf = async (scene: ComposeScene, subjects: ReadonlyArray<Subject>): Promise<ReadonlyArray<string>> =>
  (await Promise.all(subjects.flatMap(subject => subject.kind === 'object' && subject.observed ? [ownStates(scene, subject.objectId)] : []))).flat().slice(0, 8)

/** A default's title from what is declared or presented: never a word World adds. */
const titleOf = async (scene: ComposeScene, subject: Subject): Promise<string> => {
  if (subject.kind === 'collection') return scene.plugins.find(plugin => plugin.descriptor.id === subject.of.pluginId)!.presentation.categories.find(category => category.id === subject.of.categoryId)!.label
  if (subject.kind === 'connection') return [subject.connection.system.objectId, subject.connection.network.objectId].map(id => visibleObject(scene, id)?.label ?? id).join(' – ')
  const object = visibleObject(scene, subject.objectId)!
  if (subject.kind === 'observable') return (await declaredRefs(scene, [subject.ref])).get(subject.ref)?.observable.label ?? object.label
  if (subject.kind === 'element') {
    // A declared element by its label; a device that is only a topology node by the node's.
    const label = (await declarationOf(scene, subject.objectId))?.elements.find(entry => entry.id === subject.elementId)?.label
      ?? (await topologyOf(scene, subject.objectId))?.nodes.find(node => node.id === subject.elementId)?.label
    return label === undefined ? object.label : `${object.label} · ${label}`
  }
  return object.label
}
