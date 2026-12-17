// A scenario document as a scene (packages/components/src/scene.ts), and back. World reads its prepared scenes through
// this: the file is turned into a scene, and the scene into what today's compiler reads. It goes when World reads scenes
// itself. What the form has no place for is refused, naming it, never dropped: a save that does not come back as it was
// written is refused (stored.ts, formOf), and tests/scene-form.test.ts holds every prepared scene to that.
import { behind, lineage, player, resolve, type Act, type Answers, type Happening, type Kept, type Library, type Link, type Plugin, type Role, type Scene, type Thing, type Value } from '@shared/components'
import { deleteObjectCommandKind } from '../model/commands.ts'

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
 * What the form is read with: the program's component library and its plugins. A part is played by the one plugin that
 * plays a role of its component (`Plugin.plays`, base roles included), and a part no plugin plays is refused. It is an
 * item of that plugin, of the type the plugin calls it, at its position, its other fields its settings; World's own
 * plugins (OWN) still say their items in words of their own, translated below (PLANT, GRIDS, ...) until World compiles
 * from the form. `answers` are what a scene is checked with (faults): the library's and the plugins' together.
 */
export interface FormGiven {
  readonly library: Library
  readonly plugins: ReadonlyArray<Plugin>
  readonly answers: Answers
}

/** The components today's items of World's own plugins (OWN) are made into, and the definitions those plugins make them
 *  from: a plant of the reference model, its loops its own setting; the two grids; the building drawing that stands in a
 *  plant; a weather area and probe; a call; a group. */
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

const same = (a: unknown, b: unknown) => Bun.deepEquals(a, b)
const some = <T extends object>(key: string, x: T | undefined): Record<string, T> => x !== undefined && Object.keys(x).length > 0 ? { [key]: x } : {}
const lonLat = ([lon, lat]: [number, number]) => ({ lon, lat })
/** A unit's settings in the form's words: the group it answers to is a pointer, and the values of the properties its type
 *  declares are `values`. */
const unitSet = ({ group, properties, ...set }: Raw): Raw => ({ ...set, ...(group !== undefined && { group: { to: group } }), ...(properties !== undefined && { values: properties }) })
const unitWords = ({ group, values, ...set }: Raw): Raw => ({ ...set, ...(group !== undefined && { group: group.to }), ...(values !== undefined && { properties: values }) })
const short = (plugin: string, ref: string) => { if (!ref.startsWith(`${plugin}.`)) throw new Error(`${ref} is not ${plugin}'s`); return ref.slice(plugin.length + 1) }
const keyed = <T extends Raw>(list: readonly T[] | undefined, key = 'id'): Record<string, Omit<T, string>> => Object.fromEntries((list ?? []).map(({ [key]: id, ...rest }) => [id, rest])) as never
/**
 * What a text holds unless it says otherwise: a guide starts paused and a step has no effects (guides/model.ts); guidance
 * can be dismissed, names no objects and has the default tone (model/scenario.ts); a text said is the first of its
 * event's acts. A record always holds them, and its digest is taken of it. The one writer leaves them out of a scene
 * file (sceneFileText) and the one reader fills them in again (filledTexts, by storedSceneSchema), so a record written
 * and read again is the same record.
 */
const FILLS = { guide: { startPaused: true }, step: { effects: [] }, guidance: { objectIds: [], dismissible: true, tone: 'default' }, say: { place: 0 } }
const eachText = (texts: Raw, each: (x: Raw, fills: Raw) => Raw): Raw => ({
  ...texts,
  ...(texts.guide && { guide: { ...each(texts.guide, FILLS.guide), steps: texts.guide.steps.map((step: Raw) => each(step, FILLS.step)) } }),
  ...(texts.says && { says: texts.says.map((say: Raw) => ({ ...each(say, FILLS.say), guidance: each(say.guidance, FILLS.guidance) })) }),
})
const leftOut = (x: Raw, fills: Raw): Raw => Object.fromEntries(Object.entries(x).filter(([key, value]) => !(key in fills && same(value, fills[key]))))
/** Filled in after what is written, so a record keeps the order of its file. */
const filledIn = (x: Raw, fills: Raw): Raw => ({ ...x, ...Object.fromEntries(Object.entries(fills).filter(([key]) => !(key in x)).map(([key, value]) => [key, structuredClone(value)])) })
/** Texts with what they hold unless they say otherwise filled in (FILLS). */
export const filledTexts = <T extends object>(texts: T): T => eachText(texts as Raw, filledIn) as T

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
      for (const { type, id, label, position, ...set } of p.items ?? []) {
        const placed = Array.isArray(position) && position.length === 2 && position.every(Number.isFinite)
        place(id, { is: playedComponent(given, plays, id, type), label, ...(placed && { at: lonLat(position as [number, number]) }), ...some('set', placed || position === undefined ? set : { position, ...set }) })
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
    if (design.id === BUILDING) parts[members.unit]!.parts = { [id]: { is: BUILDING, label } }
    else place(id, { is: design.id, label, set: { joins: Object.fromEntries(Object.entries(members).map(([k, to]) => [k, { to }])) } })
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
  return { arranged, texts: filledTexts({ ...(s.objectives?.length && { objectives: s.objectives }), ...(s.guide && { guide: s.guide }), ...(says.length && { says: says as never }), ...some('records', records), ...some('wording', wording) }) }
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

/** The scenario a scene came from. A drawing is named by its id; the library gives its release when the scene begins. */
export function toScenario(scene: Scene, texts: Texts, given: FormGiven): Raw {
  const packs: Record<string, Raw> = {}, pack = (id: string) => packs[id] ??= { id, items: [] }, config = (id: string): Raw => pack(id).config ??= {}
  const types = scene.types ?? {}, bare = (is: string) => is.endsWith(HERE) ? is.slice(0, -HERE.length) : is
  // Things events bring are played as placed ones are.
  const adds: Record<string, Thing> = Object.assign({}, ...Object.values(scene.events ?? {}).flatMap(e => e.do.flatMap(a => 'add' in a ? [a.add] : [])))
  /** The plugin that plays a thing of this component or kept setting, and what it calls it; none plays it: refused. */
  const playedBy = (id: string, is: string) => { const found = playerOf(given, behind(scene, { is }).is); if (found === undefined) throw new Error(`${id}: no plugin here plays ${is}`); return found }
  const pluginOf = (id: string) => { const t = scene.parts[id] ?? adds[id]; if (t === undefined) throw new Error(`${id}: not a thing of this scene`); return playedBy(id, t.is).player.id }
  const isCall = (is: string) => playedBy(is, is).as === 'task'
  const at = (t: Thing) => { const a = t.at as { lon: number; lat: number }; return [a.lon, a.lat] }
  const layout = (id: string, t: Thing, members: Value) => pack('physical-layout').items.push({ type: 'site-layout', id, label: t.label, design: { id: t.is }, members, bearing: 0 })
  const used = new Set<string>(), unit = (is: string) => { used.add(is); return bare(is) }, groups: Raw[] = []
  for (const [id, t] of Object.entries(scene.parts)) {
    const { ...set } = t.set as Raw ?? {}, played = playedBy(id, t.is), plugin = played.player.id
    const ref = (x: string) => ({ ref: `${plugin}.${x}` }), put = (x: Raw) => pack(plugin).items.push({ ...x, id, label: t.label })
    if (!OWN.has(plugin)) { pack(plugin).items.push({ type: played.as, id, label: t.label, ...(t.at && { position: at(t) }), ...set }); continue }
    if (played.as === 'plant') { const { loops = loopsOf(given), start, 'start-overrides': overrides, automation = STANDARD, 'cooling-water': coolingWater, ...rest } = set; put({ type: 'plant', location: at(t), model: { ref: PLANT.model, parameters: { loopCount: loops } }, operatingPoint: { ...ref(start), ...overrides }, automation: ref(automation), ...(coolingWater && { coolingWater }), ...rest }) }
    else if (played.as === 'grid') { if (!GRIDS[t.is]) throw new Error(`${id}: another grid`); const { start, 'start-overrides': overrides, automation, ...rest } = set; put({ type: 'grid', location: at(t), model: { ref: GRIDS[t.is] }, operatingPoint: { ...ref(start), ...overrides }, automation: ref(automation), ...rest }) }
    else if (played.as === 'weather_area') put({ type: 'weather_area', center: at(t), ...set })
    else if (played.as === 'weather_probe') put({ type: 'weather_probe', point: at(t), ...set })
    else if (played.as === 'site-layout') layout(id, t, Object.fromEntries(Object.entries(set.joins as Record<string, { to: string }>).map(([k, x]) => [k, x.to])))
    else if (played.as === 'task') put({ type: 'task', template: bare(t.is), position: at(t), ...set })
    else if (played.as === 'group') groups.push({ id, label: t.label, ...set })
    else if (played.as === 'feed') ((config('situation-monitor').sources ??= []) as Raw[]).push({ id, name: t.label, ...set })
    else if (played.as === 'watched-area') ((config('situation-monitor').areas ??= []) as Raw[]).push({ id, name: t.label, ...set })
    else if (played.as === 'unit') put({ type: 'unit', unitType: unit(t.is), position: at(t), ...unitWords(set) })
    else throw new Error(`${id}: ${plugin} calls it ${played.as}, which it has no item for`)
    for (const [inner, x] of Object.entries(t.parts ?? {})) layout(inner, x, { unit: id })
  }
  const cues = new Map<string, Raw>(), cue = (id: string, at: number, label?: string) => { if (!cues.has(id)) cues.set(id, { id, at: { kind: 'after_scenario_start', seconds: at }, ...(label !== undefined && { title: label }), actions: [] }); return cues.get(id)! }
  for (const [id, e] of Object.entries(scene.events ?? {})) cue(id, e.at, e.label).actions.push(...e.do.flatMap(a => fromAct(a, pluginOf, isCall, unit, bare)))
  for (const x of texts.says ?? []) cue(x.event, x.at, x.label).actions.splice(x.place, 0, { type: 'show_guidance', guidance: x.guidance })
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
  const keptAs = (as: string) => Object.entries(types).filter(([id]) => playedBy(id, id).as === as)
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
  // Without sides a role sees everything and World's words say nothing of it.
  const seen = (r: Raw): Raw => { if (scene.sides !== undefined || r.sees !== 'all') return r; const { sees: _, ...rest } = r; return rest }
  return {
    id: scene.id, title: scene.label, ...(scene.about && { description: scene.about }), objectives: texts.objectives ?? [],
    ...some('roles', list(chosen(r => r.plays === undefined)).map(seen)), ...some('rolePresets', list(chosen(r => r.plays !== undefined)).map(({ plays, ...r }) => ({ ...r, roles: plays.map((p: string) => scene.parts[p]?.is === GROUP ? GROUP_ROLE + p : p) }))), ...(scene.sides && { sides: list(scene.sides).map(({ hostile: _, ...side }) => side) }),
    packs: Object.values(packs), world: { startsAt: scene.conditions.date }, view: { map: { center: [scene.opens!.lon, scene.opens!.lat], zoom: scene.opens!.zoom } },
    ...(scene.connections && { connections: Object.entries(scene.connections).map(([id, c]) => ({ id, type: c.by, system: { objectId: c.a.part, portId: c.a.port }, network: { objectId: c.b.part, portId: c.b.port } })) }),
    ...(cues.size && { timeline: { cues: [...cues.values()].sort((a, b) => a.at.seconds - b.at.seconds) } }), ...(texts.guide ? { guide: texts.guide } : {}),
  }
}
function fromAct(a: Act, plugin: (thing: string) => string, isCall: (is: string) => boolean, unit: (is: string) => string, bare: (is: string) => string): Raw | Raw[] {
  const does = (capabilityId: string, input: Raw) => ({ type: 'invoke_capability', capabilityId, input })
  if ('remove' in a) return a.remove.map(objectId => does(deleteObjectCommandKind, { objectId }))
  if ('add' in a) { const t = Object.values(a.add)[0]!, { lon, lat } = t.at as { lon: number; lat: number }, { base, ...set } = unitWords(t.set as Raw ?? {}), rest = { ...(t.label && { label: t.label }), at: { type: 'Point', coordinates: [lon, lat] }, ...set, ...(base && { base: { type: 'Point', coordinates: base } }) }; return isCall(t.is) ? does('world.einsatz.task.create', { template: bare(t.is), ...rest }) : does('world.einsatz.unit.create', { type: unit(t.is), ...rest }) }
  if ('alter' in a) { const [id, { set = {} }] = Object.entries(a.alter)[0]!; if (plugin(id) === 'einsatz') return does('world.einsatz.site.set', { siteId: id, ...set }); const [path, value] = Object.entries(set)[0]!; return does('world.process-plant.control.write', { plantId: id, path, value }) }
  if (!('tell' in a)) throw new Error('no capability does this yet')
  const p = a.to ? plugin(a.to) : a.by!
  if (p === 'process-plant') return does('world.process-plant.action.invoke', { plantId: a.to, actionId: a.tell, parameters: a.with ?? {} })
  return does(`world.${p}.${a.tell}`, { ...(a.to && { [WHO[p]!]: a.to }), ...a.with as Raw })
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
  `${lines(JSON.parse(JSON.stringify({ arranged: stored.arranged, told: eachText(stored.told as Raw, leftOut) })) as Json, '', '', false)}\n`
