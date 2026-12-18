// A scenario document as a scene (packages/components/src/scene.ts), and back: the words the scene builder and the API
// write and read until they edit scenes (FORM-NATIVE plan 1, steps 5 and 6). World compiles the scene itself (compile.ts).
// What the form has no place for is refused, naming it, never dropped: a save that does not come back as it was written is
// refused (stored.ts, formOf), and tests/scene-form.test.ts holds every prepared scene to that.
import { lineage, player, resolve, type Act, type Answers, type Happening, type Kept, type Library, type Link, type Plugin, type Role, type Scene, type Thing, type Value } from '@shared/components'
import { z } from 'zod'
import { guideDefinitionSchema } from '../guides/model.ts'
import { deleteObjectCommandKind } from '../model/commands.ts'
import { idSchema } from '../model/ids.ts'
import { scenarioRecordingSelectionSchema } from '../model/recording.ts'
import { scenarioGuidanceSchema } from '../model/scenario.ts'
import type { WorldPack } from '../packs/protocol.ts'
import { generalItem, sceneCast, sceneCues } from './compile.ts'

type Raw = Record<string, any>
/** The texts told about a scene beside its arrangement: what it teaches, what is said when, and what a study of it
 *  records. The scene's name is the arrangement's id and nowhere else. */
export interface Texts {
  readonly objectives?: readonly string[]
  readonly guide?: Value
  /** What is said at an event; `place` is its place among the event's acts. */
  readonly says?: readonly { readonly event: string; readonly at: number; readonly label?: string; readonly place: number; readonly guidance: Value }[]
  readonly records?: Readonly<Record<string, Value>>
  /** The words a plugin's pages use in this scene, by plugin: a dispatch desk's "Calls" and "Dispatch". */
  readonly wording?: Readonly<Record<string, Value>>
}
/**
 * The texts as the one reader checks them (stored.ts, storedSceneSchema): a word they do not have is refused at its place,
 * and what a text holds unless it says otherwise is filled in: a guide starts paused and a step has no effects
 * (guides/model.ts), guidance can be dismissed, names no objects and has the default tone (model/scenario.ts), and a text
 * said is the first of its event's acts. The words of a plugin's pages are that plugin's to check.
 */
export const textsSchema = z.strictObject({
  objectives: z.array(z.string().min(1)).optional(),
  guide: guideDefinitionSchema.optional(),
  says: z.array(z.strictObject({
    event: idSchema, at: z.number().finite().nonnegative(), label: z.string().min(1).optional(),
    place: z.number().int().nonnegative().default(0), guidance: scenarioGuidanceSchema,
  })).optional(),
  records: z.record(idSchema, scenarioRecordingSelectionSchema.omit({ packId: true })).optional(),
  wording: z.record(idSchema, z.unknown()).optional(),
}) as unknown as z.ZodType<Texts>

/**
 * The form's own words, as World takes a scene at its doors: one short text for whoever writes a scene, which describe
 * gives beside what each plugin offers (core/scenes/describe.ts). tests/scene-describe.test.ts holds it to the words the
 * form reads (packages/components, faults) and these texts; a word World does nothing with yet is left out.
 */
export const sceneFormWords = [
  'A scene is { arranged, told }.',
  'arranged is in the form "scene/1": format "scene/1", id (its name), label, about, conditions, parts, connections, types, roles, sides, events, opens.',
  'conditions: date, when it begins, like 2026-10-30T04:00:00Z, and those the plugins own.',
  'parts: things by name, each { is, label, at, set, parts }. is names a component or a kept setting; at is { lon, lat }; parts are the things it holds. A thing holds what its component holds, its base\'s and its own: set only what differs. A setting that points at a thing is { to: "<its name>" }.',
  'types: kept settings by name, each { is, label, set }; a thing whose is names one holds its settings.',
  'connections: by name, each { a, b, by }: a and b are { part, port }, by the kind of connection.',
  'sides: by name, each { label, colour, hostile }: hostile lists the sides it fights.',
  'roles: by name, each { label, class } with sees ("all" or a list of sides), or { label, plays }: plays lists other roles, or things a person may play.',
  'events: by name, each { at, label, do }: at in seconds from the beginning; do lists acts, each one of { add: { <name>: thing } }, { alter: { <name>: { set } } } (null gives back the component\'s value), { remove: [names] }, { write: { conditions } } and { tell, to: "<thing>" } or { tell, by: "<plugin>" }, with with: what it is told.',
  'opens: where the map opens, { lon, lat, zoom }.',
  'told: objectives, a list of texts; says, what is said at an event, each { event, at, label, place, guidance }; guide, the steps of a guide; records, what a plugin records, by plugin; wording, the words of a plugin\'s pages, by plugin.',
  'World says itself which scene a copy was made from and which version its texts are: leave out from and told.version.',
].join('\n')

/**
 * What the form is read with: the program's component library and its plugins. A part is played by the one plugin that
 * plays a role of its component (`Plugin.plays`, base roles included), and a part no plugin plays is refused. It is an
 * item of that plugin (PackScenarioSupport.item); World's own plugins (OWN) say their items in words of their own, read
 * back below (PLANT, GRIDS, ...). `answers` are what a scene is checked with (faults): the library's and the plugins'.
 */
export interface FormGiven {
  readonly library: Library
  readonly plugins: ReadonlyArray<Plugin>
  readonly answers: Answers
  /** The Packs the plugins are: what makes, configures and tells a scene's things (compile.ts). */
  readonly packs: ReadonlyArray<WorldPack>
}

/** The components the items of World's own plugins (OWN) are read back into, and the definitions those plugins make
 *  them from: a plant of the reference model, its loops its own setting; the two grids; the building drawing that stands
 *  in a plant; a weather area and probe; a call; a group. */
export const PLANT = { is: 'pwr', model: 'process-plant.pwr.reference' }
export const GRIDS: Record<string, string> = { 'norway-transmission-grid': 'electric-grid.norway.transmission', 'halden-four-unit-grid': 'electric-grid.halden.four-unit' }
export const BUILDING = 'pwr-full-unit', AREA = 'weather-area', PROBE = 'weather-probe', CALL = 'call', GROUP = 'group', LOAD = 'load-class', FEED = 'feed', WATCHED = 'watched-area', STANDARD = 'pwr.standard'
/** World's plugins whose items are said in words of their own, not as a thing is. */
const OWN = new Set(['process-plant', 'electric-grid', 'weather', 'einsatz', 'physical-layout', 'situation-monitor'])
/** The dispatch plugin's role of a group (packs/einsatz/groups.ts): a scene's role plays the group itself. */
const GROUP_ROLE = 'group:'
/** A plant's loops unless it sets them: its component's. */
const loopsOf = (given: FormGiven): number => {
  const loops = resolve(given.library, PLANT.is, 'loops')
  if (loops.status !== 'value' || typeof loops.value !== 'number') throw new Error(`${PLANT.is}: its loops are ${loops.status}`)
  return loops.value
}
/** A kept setting may not have its component's name: "ambulance", as this scene sets it. */
const HERE = '-here'
/** The name World's engines call a kept setting or a component by: a kept setting's without HERE. */
export const worldName = (is: string): string => is.endsWith(HERE) ? is.slice(0, -HERE.length) : is

const same = (a: unknown, b: unknown) => Bun.deepEquals(a, b)
const some = <T extends object>(key: string, x: T | undefined): Record<string, T> => x !== undefined && Object.keys(x).length > 0 ? { [key]: x } : {}
const lonLat = ([lon, lat]: [number, number]) => ({ lon, lat })
/** A unit's settings in the form's words: the group it answers to is a pointer. */
const unitSet = ({ group, ...set }: Raw): Raw => ({ ...set, ...(group !== undefined && { group: { to: group } }) })
const short = (plugin: string, ref: string) => { if (!ref.startsWith(`${plugin}.`)) throw new Error(`${ref} is not ${plugin}'s`); return ref.slice(plugin.length + 1) }
const keyed = <T extends Raw>(list: readonly T[] | undefined, key = 'id'): Record<string, Omit<T, string>> => Object.fromEntries((list ?? []).map(({ [key]: id, ...rest }) => [id, rest])) as never
/**
 * What a text holds unless it says otherwise, as textsSchema fills it in. A record always holds them, and its digest is
 * taken of it. The one writer leaves them out of a scene file (sceneFileText) and the one reader fills them in again, so
 * a record written and read again is the same record.
 */
const FILLS = { guide: { startPaused: true }, step: { effects: [] }, guidance: { objectIds: [], dismissible: true, tone: 'default' }, say: { place: 0 } }
const leftOut = (x: Raw, fills: Raw): Raw => Object.fromEntries(Object.entries(x).filter(([key, value]) => !(key in fills && same(value, fills[key]))))
const shortTexts = (texts: Raw): Raw => ({
  ...texts,
  ...(texts.guide && { guide: { ...leftOut(texts.guide, FILLS.guide), steps: texts.guide.steps.map((step: Raw) => leftOut(step, FILLS.step)) } }),
  ...(texts.says && { says: texts.says.map((say: Raw) => ({ ...leftOut(say, FILLS.say), guidance: leftOut(say.guidance, FILLS.guidance) })) }),
})

/** The one plugin that plays a part of this component, or none; two that would are refused, naming them. */
const playerOf = (given: FormGiven, is: string) => {
  const found = player(given.library, is, given.plugins)
  if (found !== undefined && 'finding' in found) throw new Error(found.finding.text)
  return found
}

/** The component of an item of a plugin that plays roles: the one component of the role it calls that item's type by. */
function playedComponent(given: FormGiven, plugin: Pick<Plugin, 'id' | 'plays'>, item: string, type: string): string {
  const roles = Object.entries(plugin.plays ?? {}).filter(([, word]) => word.as === type).map(([role]) => role)
  if (roles.length !== 1) throw new Error(`${item}: ${plugin.id} calls ${roles.length === 0 ? 'no role it plays' : `the roles ${roles.join(', ')}`} "${type}"`)
  const role = roles[0]!, of = [...given.library.comps.values()].filter(c => lineage(given.library, c).some(x => x.roles.includes(role))).map(c => c.id)
  if (of.length !== 1) throw new Error(`${item}: ${of.length === 0 ? 'no component' : `the components ${of.join(', ')}`} of the role ${role}; one is needed`)
  if (playerOf(given, of[0]!)?.player.id !== plugin.id) throw new Error(`${item}: ${of[0]} is not played by ${plugin.id} alone`)
  return of[0]!
}

export function toScene(s: Raw, given: FormGiven): { arranged: Scene; texts: Texts } {
  const parts: Record<string, Raw> = {}, types: Record<string, Kept> = {}, records: Record<string, Value> = {}
  const conditions: Raw = { date: s.world.startsAt }, kept = (type: string) => types[type + HERE] ? type + HERE : type
  const pack = (id: string) => s.packs.find((p: Raw) => p.id === id)
  // What a plugin sets for the whole scene is a condition in its words (Plugin.conditions). The dispatch plugin's kinds of
  // unit, call and load are kept settings, its groups things, which sides fight which its sides say, and its page words
  // are told; the situation monitor's feeds and watched areas are things. Anything else of a plugin's has no place.
  const said: Readonly<Record<string, readonly string[]>> = { einsatz: ['unitTypes', 'taskTemplates', 'groups', 'loadClasses', 'hostility', 'lexicon'], 'situation-monitor': ['sources', 'areas'] }
  for (const p of s.packs) {
    const owned = given.plugins.find(plugin => plugin.id === p.id)?.conditions ?? {}
    for (const [word, value] of Object.entries(p.config ?? {})) {
      if (said[p.id]?.includes(word)) continue
      if (!Object.hasOwn(owned, word)) throw new Error(`${p.id}: its config's ${word} has no place`)
      conditions[word] = value
    }
  }
  const { unitTypes = [], taskTemplates = [], groups = [], loadClasses = [], hostility = {}, lexicon } = pack('einsatz')?.config ?? {}
  // A kept setting that has a component's name is named the scene's own (HERE), as one made from that component is.
  const keep = (id: string, is: string, kept: Raw) => { const name = id === is || given.library.comps.has(id) ? id + HERE : id; if (types[name] !== undefined) throw new Error(`${id}: two kept settings have this name`); types[name] = kept as Kept }
  // Two things of one name would be one: refused, naming it.
  const place = (id: string, thing: Raw) => { if (parts[id] !== undefined) throw new Error(`${id}: two things have this name`); parts[id] = thing }
  // A group is a thing a person may play; its units point at it.
  for (const { id, label, ...set } of groups) place(id, { is: GROUP, label, ...some('set', set) })
  const isGroup = (role: string) => role.startsWith(GROUP_ROLE) && groups.some((g: Raw) => g.id === role.slice(GROUP_ROLE.length))
  // A unit type is a kept setting of the library type it is made from: { id, is, label, set }, set in the library's words.
  // One of the scene's own is made from the base, dispatch-unit; anything else of it is left out, and so refused (formOf).
  for (const { id, is, label, set } of unitTypes) {
    if (is === undefined) throw new Error(`${id}: a unit type names the library type it is made from (is; "dispatch-unit" for a type of the scene's own) and sets what differs`)
    if (id !== is || label !== undefined || set !== undefined) keep(id, is, { is, ...(label !== undefined && { label }), ...some('set', set) })
  }
  for (const { id, label, ...set } of taskTemplates) keep(id, CALL, { is: CALL, label, ...some('set', set) })
  for (const { id, label, ...set } of loadClasses) keep(id, LOAD, { is: LOAD, label, ...some('set', set) })
  const wording: Record<string, Value> = { ...(lexicon !== undefined && { einsatz: lexicon }) }
  // A plugin takes part in a scene by what it has there: its things, conditions, page words and records, and what events
  // tell it. One the scene selects with none of these would be left out without a word: refused, naming it.
  const told = new Set((s.timeline?.cues ?? []).flatMap((c: Raw) => c.actions.flatMap((a: Raw) => a.type === 'invoke_capability' ? [a.capabilityId.split('.')[1]] : [])))
  const nothing = (v: unknown) => v === undefined || (typeof v === 'object' && v !== null && Object.keys(v).length === 0)
  for (const p of s.packs) if (!p.items?.length && !p.recording && !told.has(p.id) && Object.values(p.config ?? {}).every(nothing)) {
    throw new Error(`${p.id}: it has nothing in this scene; a plugin takes part by its things, its conditions, its page words, its records or what events tell it`)
  }
  const { sources = [], areas = [] } = pack('situation-monitor')?.config ?? {}
  for (const { id, name, ...set } of sources) place(id, { is: FEED, label: name, ...some('set', set) })
  for (const { id, name, ...set } of areas) place(id, { is: WATCHED, label: name, ...some('set', set) })
  for (const p of s.packs) {
    if (p.recording) records[p.id] = p.recording
    if (p.runtime) throw new Error(`${p.id}: a choice of runtime has no place`)
    const plays = given.plugins.find(plugin => plugin.id === p.id && plugin.plays !== undefined && !OWN.has(plugin.id))
    if (plays !== undefined) {
      for (const { type, id, label, position, ...written } of p.items ?? []) {
        const placed = Array.isArray(position) && position.length === 2 && position.every(Number.isFinite), is = playedComponent(given, plays, id, type)
        // A word that holds a thing points at it by its id (compile.ts, generalItem).
        const words = given.answers.settings?.(is) ?? {}, set = Object.fromEntries(Object.entries(written).map(([word, value]) => [word, words[word]?.holds === 'thing' && typeof value === 'string' ? { to: value } : value]))
        place(id, { is, label, ...(placed && { at: lonLat(position as [number, number]) }), ...some('set', placed || position === undefined ? set : { position, ...set }) })
      }
      continue
    }
    for (const { type, id, label, ...x } of p.items ?? []) {
      const put = (is: string, at: Raw | undefined, set: Raw) => place(id, { is, label, ...(at && { at }), ...some('set', set) })
      if (type === 'plant') {
        const { location, model, operatingPoint, automation, coolingWater, ...rest } = x
        const { loopCount, ...parameters } = model.parameters ?? {}
        if (model.ref !== PLANT.model || Object.keys(parameters).length > 0) throw new Error(`${id}: another plant`)
        const how = short(p.id, automation.ref), { ref: start, ...overrides } = operatingPoint
        put(PLANT.is, lonLat(location), { ...(loopCount !== undefined && loopCount !== loopsOf(given) && { loops: loopCount }), start: short(p.id, start), ...some('start-overrides', overrides), ...(how !== STANDARD && { automation: how }), ...(coolingWater && { 'cooling-water': coolingWater }), ...rest })
      } else if (type === 'grid') {
        const { location, model, operatingPoint: { ref: start, ...overrides }, automation, ...rest } = x, is = Object.keys(GRIDS).find(k => GRIDS[k] === model.ref)
        if (!is) throw new Error(`${id}: another grid`)
        put(is, lonLat(location), { start: short(p.id, start), ...some('start-overrides', overrides), automation: short(p.id, automation.ref), ...rest })
      } else if (type === 'weather_area') { const { center, ...set } = x; put(AREA, lonLat(center), set) }
      else if (type === 'weather_probe') { const { point, ...set } = x; put(PROBE, lonLat(point), set) }
      else if (type === 'unit') { const { unitType, position, ...set } = x; put(kept(unitType), lonLat(position), unitSet(set)) }
      else if (type === 'task') { const { template, position, ...set } = x; put(kept(template), lonLat(position), set) }
      else if (type !== 'site-layout') throw new Error(`no place for ${type}`)
    }
  }
  // A unit's building stands in its plant; the campus stands in the scene and names the things it joins.
  for (const { id, label, design, members, bearing } of pack('physical-layout')?.items ?? []) {
    if (bearing !== 0) throw new Error(`${id}: a turned drawing`)
    if (design.id === BUILDING) {
      // A unit has one building: a second drawing of it is refused, naming the unit and the building it has.
      const unit: Raw = parts[members.unit]!, held = Object.keys(unit.parts ?? {}).find(k => unit.parts[k].is === BUILDING)
      if (held !== undefined) throw new Error(`${id}: ${members.unit} has its building already, ${held}`)
      unit.parts = { ...unit.parts, [id]: { is: BUILDING, label } }
    } else place(id, { is: design.id, label, set: { joins: Object.fromEntries(Object.entries(members).map(([k, to]) => [k, { to }])) } })
  }
  const says: Raw[] = [], events: Record<string, Happening> = {}
  for (const cue of s.timeline?.cues ?? []) {
    if (cue.at.kind !== 'after_scenario_start') throw new Error(`${cue.id}: another beginning`)
    const acts: Act[] = [], head = { at: cue.at.seconds, ...(cue.title !== undefined && { label: cue.title }) }
    cue.actions.forEach((a: Raw, place: number) => {
      if (a.type === 'show_guidance') says.push({ event: cue.id, ...head, place, guidance: a.guidance })
      else if (a.type === 'invoke_capability') acts.push(toAct(a, `${cue.id}${cue.actions.length > 1 ? `-${place}` : ''}`, kept))
      else throw new Error(`${cue.id}: ${a.type} has no place`)
    })
    if (acts.length) events[cue.id] = { ...head, do: acts }
  }
  // Without sides every role sees everything, which the form says.
  const roles = { ...keyed(s.roles?.map((r: Raw) => ({ ...r, sees: r.sees ?? 'all' }))), ...Object.fromEntries((s.rolePresets ?? []).map((r: Raw) => [r.id, { label: r.label, plays: r.roles.map((role: string) => isGroup(role) ? role.slice(GROUP_ROLE.length) : role) }])) }
  const connections: Record<string, Link> = Object.fromEntries((s.connections ?? []).map((c: Raw) => [c.id, { a: { part: c.system.objectId, port: c.system.portId }, b: { part: c.network.objectId, port: c.network.portId }, by: c.type }]))
  const sides: Record<string, Raw> = keyed(s.sides)
  for (const [side, foes] of Object.entries(hostility)) {
    if (sides[side] === undefined) throw new Error(`hostility.${side}: not a side of this scene`)
    sides[side] = { ...sides[side], hostile: foes }
  }
  const arranged = {
    format: 'scene/1', id: s.id, label: s.title, ...(s.description && { about: s.description }), conditions, parts,
    ...some('connections', connections), ...some('types', types), ...some('roles', roles), ...some('sides', sides),
    ...some('events', events), opens: { ...lonLat(s.view.map.center), zoom: s.view.map.zoom },
  } as unknown as Scene
  return { arranged, texts: { ...(s.objectives?.length && { objectives: s.objectives }), ...(s.guide && { guide: s.guide }), ...(says.length && { says: says as never }), ...some('records', records), ...some('wording', wording) } }
}

/** What a capability does, said of the thing it does it to: a thing comes, its settings change, or it is told something. */
const COMES: Record<string, string> = { 'world.einsatz.task.create': 'template', 'world.einsatz.unit.create': 'type' }
const SETS: Record<string, string> = { 'world.einsatz.site.set': 'siteId' }
const WHO: Record<string, string> = { einsatz: 'unitId', 'electric-grid': 'gridId', 'process-plant': 'plantId' }
function toAct({ capabilityId, input }: Raw, name: string, kept: (t: string) => string): Act {
  const [, plugin, ...what] = capabilityId.split('.') as [string, string, ...string[]]
  if (COMES[capabilityId]) {
    // A unit an event brings is said as a placed one is: where it returns is [lon, lat].
    const { [COMES[capabilityId]!]: type, label, at, base, ...set } = input
    return { add: { [name]: { is: kept(type), ...(label && { label }), at: lonLat(at.coordinates), ...some('set', unitSet({ ...set, ...(base && { base: base.coordinates }) })) } as Thing } }
  }
  if (SETS[capabilityId]) { const { [SETS[capabilityId]!]: id, ...set } = input; return { alter: { [id]: { set } } } }
  // A thing taken away is removed from the scene, whoever plays it.
  if (capabilityId === deleteObjectCommandKind) return { remove: [input.objectId] }
  if (capabilityId === 'world.process-plant.control.write') return { alter: { [input.plantId]: { set: { [input.path]: input.value } } } }
  if (capabilityId === 'world.process-plant.action.invoke') return { tell: input.actionId, to: input.plantId, ...some('with', input.parameters) }
  const { [WHO[plugin]!]: to, ...rest } = input
  return { tell: what.join('.'), ...(to ? { to } : { by: plugin }), ...some('with', rest) }
}

/**
 * The scenario a scene came from, as the scene builder and the API read it until they edit scenes: each thing as the
 * item of the plugin that plays it (PackScenarioSupport.item), its events as World's timeline holds them (compile.ts,
 * sceneCues), and the dispatch plugin's kinds as kept settings of the library types they are made from. A drawing is
 * named by its id; the library gives its release when the scene begins.
 */
export function toScenario(scene: Scene, texts: Texts, given: FormGiven): Raw {
  const packs: Record<string, Raw> = {}, pack = (id: string) => packs[id] ??= { id, items: [] }, config = (id: string): Raw => pack(id).config ??= {}
  const types = scene.types ?? {}, bare = worldName, cast = sceneCast(scene, given)
  const groups: Raw[] = [], used = new Set<string>()
  for (const { pack: played, thing } of cast.things) {
    const plugin = played.descriptor.id, { set } = thing
    // A group, a feed and a watched area are their plugin's configuration.
    if (thing.as === 'group') groups.push({ id: thing.id, label: thing.label, ...set })
    else if (thing.as === 'feed') ((config(plugin).sources ??= []) as Raw[]).push({ id: thing.id, name: thing.label, ...set })
    else if (thing.as === 'watched-area') ((config(plugin).areas ??= []) as Raw[]).push({ id: thing.id, name: thing.label, ...set })
    else {
      const item = (played.scenario?.item ?? generalItem)(thing)
      if (item === undefined) throw new Error(`${thing.id}: ${plugin} calls it ${thing.as}, which it has no item for`)
      pack(plugin).items.push(item)
    }
  }
  // The components the dispatch plugin's units are of without a kept setting, as their things and the things events
  // bring first name them. Another plugin's units are its own.
  for (const { pack: played, thing } of [...cast.things, ...cast.added.values()]) if (played.descriptor.id === 'einsatz' && thing.as === 'unit') used.add(thing.is)
  const cues = sceneCues(scene, texts, cast)
  // A condition goes back to the plugin that owns it; the date is the scene's own.
  for (const [word, value] of Object.entries(scene.conditions)) {
    if (word === 'date') continue
    const owner = given.plugins.find(plugin => plugin.conditions !== undefined && Object.hasOwn(plugin.conditions, word))
    if (owner === undefined) throw new Error(`conditions.${word}: no plugin here owns it`)
    config(owner.id)[word] = value
  }
  // Which sides fight which, and the dispatch desk's words, are the dispatch plugin's.
  const hostility = Object.fromEntries(Object.entries(scene.sides ?? {}).flatMap(([id, side]) => side.hostile ? [[id, side.hostile]] : []))
  const { einsatz: lexicon, ...wording } = texts.wording ?? {}
  if (Object.keys(wording).length > 0) throw new Error(`wording.${Object.keys(wording)[0]}: no plugin here has page words`)
  const keptAs = (as: string) => cast.kept.filter(({ kind }) => kind.as === as).map(({ kind }) => [kind.id, types[kind.id]!] as const)
  if (groups.length > 0 || Object.keys(hostility).length > 0 || lexicon !== undefined || keptAs('load-class').length > 0) pack('einsatz')
  if (packs.einsatz) {
    // The kept settings of units are its unit types, those of calls its task templates, those of loads its load classes.
    const own = keptAs('unit').map(([id, k]) => ({ id: bare(id), is: k.is, ...(k.label !== undefined && { label: k.label }), ...some('set', k.set) }))
    const listed = (as: string) => keptAs(as).map(([id, k]) => ({ id: bare(id), label: k.label, ...k.set as Raw }))
    Object.assign(config('einsatz'), {
      ...(groups.length > 0 && { groups }), ...some('hostility', hostility), ...(lexicon !== undefined && { lexicon }), ...(keptAs('load-class').length > 0 && { loadClasses: listed('load-class') }),
      unitTypes: [...own, ...[...used].filter(is => !types[is]).map(is => ({ id: is, is }))], taskTemplates: listed('task'),
    })
  }
  for (const [id, r] of Object.entries(texts.records ?? {})) pack(id).recording = r
  const chosen = (f: (r: Role) => boolean) => Object.fromEntries(Object.entries(scene.roles ?? {}).filter(([, r]) => f(r)))
  const list = (x: object | undefined): Raw[] => Object.entries(x ?? {}).map(([id, v]) => ({ id, ...v as Raw }))
  // A role that plays a thing takes on that thing's own role (PackScenarioSupport.role): a group's.
  const roleOf = (id: string) => { const x = cast.things.find(candidate => candidate.thing.id === id); return x?.pack.scenario?.role?.(x.thing) ?? id }
  // Without sides a role sees everything and World's words say nothing of it.
  const seen = (r: Raw): Raw => { if (scene.sides !== undefined || r.sees !== 'all') return r; const { sees: _, ...rest } = r; return rest }
  return {
    id: scene.id, title: scene.label, ...(scene.about && { description: scene.about }), objectives: texts.objectives ?? [],
    ...some('roles', list(chosen(r => r.plays === undefined)).map(seen)), ...some('rolePresets', list(chosen(r => r.plays !== undefined)).map(({ plays, ...r }) => ({ ...r, roles: plays.map(roleOf) }))), ...(scene.sides && { sides: list(scene.sides).map(({ hostile: _, ...side }) => side) }),
    packs: Object.values(packs), world: { startsAt: scene.conditions.date }, view: { map: { center: [scene.opens!.lon, scene.opens!.lat], zoom: scene.opens!.zoom } },
    ...(scene.connections && { connections: Object.entries(scene.connections).map(([id, c]) => ({ id, type: c.by, system: { objectId: c.a.part, portId: c.a.port }, network: { objectId: c.b.part, portId: c.b.port } })) }),
    ...(cues.length && { timeline: { cues } }), ...(texts.guide ? { guide: texts.guide } : {}),
  }
}

type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json }
/** Lists whose entries are written one to a line: every part, connection, type, role, side and event, every text said,
 *  step of the guide, record and plugin's page words. */
const ONE_TO_A_LINE = new Set(['arranged.parts', 'arranged.connections', 'arranged.types', 'arranged.roles', 'arranged.sides', 'arranged.events',
  'told.says', 'told.guide.steps', 'told.records', 'told.wording'])
const WIDTH = 120
const oneLine = (value: Json): string => Array.isArray(value) ? `[${value.map(oneLine).join(', ')}]`
  : value !== null && typeof value === 'object' ? `{${Object.entries(value).map(([key, x]) => `${JSON.stringify(key)}: ${oneLine(x)}`).join(', ')}}`
  : JSON.stringify(value)
const lines = (value: Json, path: string, indent: string, entry: boolean): string => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  const line = oneLine(value)
  if (entry || path !== '' && indent.length + line.length <= WIDTH) return line
  const inner = `${indent}  `, each = ONE_TO_A_LINE.has(path)
  const entries: [string, Json][] = Array.isArray(value) ? value.map((x, i) => [String(i), x]) : Object.entries(value)
  if (entries.length === 0) return line
  const body = entries.map(([key, x]) => `${inner}${Array.isArray(value) ? '' : `${JSON.stringify(key)}: `}${lines(x, Array.isArray(value) ? path : path === '' ? key : `${path}.${key}`, inner, each)}`)
  return Array.isArray(value) ? `[\n${body.join(',\n')}\n${indent}]` : `{\n${body.join(',\n')}\n${indent}}`
}
/** A stored scene as people read it: one line to a part, connection, type, role, side and event, to a text said, a step
 *  of the guide, a record and a plugin's page words; a short value on one line; the rest indented by two; what a text holds unless it
 *  says otherwise left out (FILLS). Every scene file is written so, by this one writer. */
export const sceneFileText = (stored: { readonly arranged: unknown; readonly told: object }): string =>
  `${lines(JSON.parse(JSON.stringify({ arranged: stored.arranged, told: shortTexts(stored.told) })) as Json, '', '', false)}\n`
