// Today's scenario document as a scene (packages/components/src/scene.ts), and back. A proof that the form holds every
// scenario, and the tool that rewrites them once; it goes when World reads scenes itself. What is neither the scene's nor
// a text about it is in DROPPED, with the reason; anything else that does not come back is a fault of the form.
import type { Act, Happening, Kept, Link, Offered, Role, Scene, Settings, Thing, Value } from '@shared/components'

type Raw = Record<string, any>
/** The texts about a scene, kept beside it: what it teaches, what is said when, and what a study of it records. */
export interface Beside {
  readonly scene: string
  readonly objectives?: readonly string[]
  readonly guide?: Value
  readonly says?: readonly { readonly event: string; readonly at: number; readonly label?: string; readonly place: number; readonly guidance: Value }[]
  readonly records?: Readonly<Record<string, Value>>
}
export const DROPPED: Readonly<Record<string, string>> = {
  'plant.clusterId': 'only a line on the plant\'s page',
  'site-layout.group': 'a heading for the assistant\'s list, the same one everywhere',
  'site-layout.design.revision, .digest': 'which release a drawing is: the library\'s, not the scene\'s',
  'world.environment': 'a remark; only the compiler copies it',
}

/** Component names for what is a definition in a plugin today. These four are no components of the library yet. */
const PLANT = { is: 'pwr-4-loop', model: { ref: 'process-plant.pwr.reference', parameters: { loopCount: 4 } } }
const GRIDS: Record<string, string> = { 'norway-transmission-grid': 'electric-grid.norway.transmission', 'halden-four-unit-grid': 'electric-grid.halden.four-unit' }
const CAMPUS = 'pwr-campus', BUILDING = 'pwr-full-unit', AREA = 'weather-area', PROBE = 'weather-probe', CALL = 'call', STANDARD = 'pwr.standard'
export const WANTED = [PLANT.is, ...Object.keys(GRIDS), CAMPUS, BUILDING, AREA, PROBE, CALL] as const
/** A kept setting may not have its component's name: "ambulance", as this scene sets it. */
const HERE = '-here'

const same = (a: unknown, b: unknown) => Bun.deepEquals(a, b)
const some = <T extends object>(key: string, x: T | undefined): Record<string, T> => x !== undefined && Object.keys(x).length > 0 ? { [key]: x } : {}
const lonLat = ([lon, lat]: [number, number]) => ({ lon, lat })
const short = (plugin: string, ref: string) => { if (!ref.startsWith(`${plugin}.`)) throw new Error(`${ref} is not ${plugin}'s`); return ref.slice(plugin.length + 1) }
const keyed = <T extends Raw>(list: readonly T[] | undefined, key = 'id'): Record<string, Omit<T, string>> => Object.fromEntries((list ?? []).map(({ [key]: id, ...rest }) => [id, rest])) as never

export function toScene(s: Raw): { scene: Scene; beside: Beside } {
  const parts: Record<string, Raw> = {}, types: Record<string, Kept> = {}, rules: Record<string, Settings> = {}, records: Record<string, Value> = {}
  const conditions: Raw = { date: s.world.startsAt }, kept = (type: string) => types[type + HERE] ? type + HERE : type
  const pack = (id: string) => s.packs.find((p: Raw) => p.id === id)
  const { unitTypes = [], taskTemplates = [], ...fieldwork } = pack('einsatz')?.config ?? {}
  for (const { id, is, ...set } of unitTypes) if (id !== is || Object.keys(set).length) types[id === is ? id + HERE : id] = { is, ...some('set', set) }
  for (const { id, label, ...set } of taskTemplates) types[id] = { is: CALL, label, ...some('set', set) }
  Object.assign(rules, some('einsatz', fieldwork))
  const { atmosphere, surface, ...weather } = pack('weather')?.config ?? {}
  if (atmosphere || surface) conditions.weather = { ...(atmosphere && { atmosphere }), ...(surface && { surface }) }
  Object.assign(rules, some('weather', weather), some('situation-monitor', pack('situation-monitor')?.config))
  // A plugin without a thing of its own is named by its rules, be they empty.
  for (const p of s.packs) if (!p.items?.length) rules[p.id] ??= {}
  for (const p of s.packs) {
    if (p.recording) records[p.id] = p.recording
    if (p.runtime) throw new Error(`${p.id}: a choice of runtime has no place`)
    if (!['einsatz', 'weather', 'situation-monitor'].includes(p.id) && Object.keys(p.config ?? {}).length) throw new Error(`${p.id}: its config has no place`)
    for (const { type, id, label, ...x } of p.items ?? []) {
      const put = (is: string, at: Raw | undefined, set: Raw) => { parts[id] = { is, label, ...(at && { at }), ...some('set', set) } }
      if (type === 'plant') {
        const { location, model, operatingPoint, automation, clusterId: _, coolingWater, ...rest } = x
        if (!same(model, PLANT.model)) throw new Error(`${id}: another plant`)
        const how = short(p.id, automation.ref)
        put(PLANT.is, lonLat(location), { start: short(p.id, operatingPoint.ref), ...(how !== STANDARD && { automation: how }), ...(coolingWater && { 'cooling-water': coolingWater }), ...rest })
      } else if (type === 'grid') {
        const { location, model, operatingPoint, automation, ...rest } = x, is = Object.keys(GRIDS).find(k => GRIDS[k] === model.ref)
        if (!is) throw new Error(`${id}: another grid`)
        put(is, lonLat(location), { start: short(p.id, operatingPoint.ref), automation: short(p.id, automation.ref), ...rest })
      } else if (type === 'weather_area') { const { center, ...set } = x; put(AREA, lonLat(center), set) }
      else if (type === 'weather_probe') { const { point, ...set } = x; put(PROBE, lonLat(point), set) }
      else if (type === 'unit') { const { unitType, position, properties, ...set } = x; put(kept(unitType), lonLat(position), { ...set, ...properties }) }
      else if (type === 'task') { const { template, position, ...set } = x; put(template, lonLat(position), set) }
      else if (type !== 'site-layout') throw new Error(`no place for ${type}`)
    }
  }
  // A unit's building stands in its plant; the campus stands in the scene and names the things it joins.
  for (const { id, label, design, members, bearing } of pack('physical-layout')?.items ?? []) {
    if (bearing !== 0) throw new Error(`${id}: a turned drawing`)
    if (design.id === BUILDING) parts[members.unit]!.parts = { [id]: { is: BUILDING, label } }
    else parts[id] = { is: design.id, label, set: { joins: Object.fromEntries(Object.entries(members).map(([k, to]) => [k, { to }])) } }
  }
  const says: Raw[] = [], events: Record<string, Happening> = {}
  for (const cue of s.timeline?.cues ?? []) {
    if (cue.at.kind !== 'after_scenario_start') throw new Error(`${cue.id}: another beginning`)
    const acts: Act[] = [], head = { at: cue.at.seconds, ...(cue.title !== undefined && { label: cue.title }) }
    cue.actions.forEach((a: Raw, place: number) => {
      if (a.type === 'show_guidance') says.push({ event: cue.id, ...head, place, guidance: a.guidance })
      else acts.push(toAct(a, `${cue.id}${cue.actions.length > 1 ? `-${place}` : ''}`, kept))
    })
    if (acts.length) events[cue.id] = { ...head, do: acts }
  }
  const roles = { ...keyed(s.roles), ...Object.fromEntries((s.rolePresets ?? []).map((r: Raw) => [r.id, { label: r.label, plays: r.roles }])) }
  const connections: Record<string, Link> = Object.fromEntries((s.connections ?? []).map((c: Raw) => [c.id, { a: { part: c.system.objectId, port: c.system.portId }, b: { part: c.network.objectId, port: c.network.portId }, by: c.type }]))
  const scene = {
    format: 'scene/1', id: s.id, label: s.title, ...(s.description && { about: s.description }), conditions, parts,
    ...some('connections', connections), ...some('types', types), ...some('roles', roles), ...some('sides', keyed(s.sides)),
    ...some('events', events), ...some('rules', rules), opens: { ...lonLat(s.view.map.center), zoom: s.view.map.zoom },
  } as unknown as Scene
  return { scene, beside: { scene: s.id, ...(s.objectives?.length && { objectives: s.objectives }), ...(s.guide && { guide: s.guide }), ...(says.length && { says: says as never }), ...some('records', records) } }
}

/** What a capability does, said of the thing it does it to: a thing comes, its settings change, or it is told something. */
const COMES: Record<string, string> = { 'world.einsatz.task.create': 'template', 'world.einsatz.unit.create': 'type' }
const SETS: Record<string, string> = { 'world.einsatz.site.set': 'siteId' }
const WHO: Record<string, string> = { einsatz: 'unitId', 'electric-grid': 'gridId', 'process-plant': 'plantId' }
function toAct({ capabilityId, input }: Raw, name: string, kept: (t: string) => string): Act {
  const [, plugin, ...what] = capabilityId.split('.') as [string, string, ...string[]]
  if (COMES[capabilityId]) { const { [COMES[capabilityId]!]: type, label, at, ...set } = input; return { add: { [name]: { is: kept(type), ...(label && { label }), at: lonLat(at.coordinates), ...some('set', set) } as Thing } } }
  if (SETS[capabilityId]) { const { [SETS[capabilityId]!]: id, ...set } = input; return { alter: { [id]: { set } } } }
  if (capabilityId === 'world.process-plant.control.write') return { alter: { [input.plantId]: { set: { [input.path]: input.value } } } }
  if (capabilityId === 'world.process-plant.action.invoke') return { tell: input.actionId, to: input.plantId, ...some('with', input.parameters) }
  const { [WHO[plugin]!]: to, ...rest } = input
  return { tell: what.join('.'), ...(to ? { to } : { by: plugin }), ...some('with', rest) }
}

const OF: Record<string, string> = { [PLANT.is]: 'process-plant', [CAMPUS]: 'physical-layout', [BUILDING]: 'physical-layout', [AREA]: 'weather', [PROBE]: 'weather', ...Object.fromEntries(Object.keys(GRIDS).map(k => [k, 'electric-grid'])) }
/** The scenario a scene came from; `drawings`: each drawing's release, from the library. */
export function toScenario(scene: Scene, beside: Beside, drawings: Readonly<Record<string, Raw>>): Raw {
  const packs: Record<string, Raw> = {}, pack = (id: string) => packs[id] ??= { id, items: [] }
  const types = scene.types ?? {}, bare = (is: string) => is.endsWith(HERE) ? is.slice(0, -HERE.length) : is, isCall = (is: string) => types[is]?.is === CALL
  const at = (t: Thing) => { const a = t.at as { lon: number; lat: number }; return [a.lon, a.lat] }
  const layout = (id: string, t: Thing, members: Value) => pack('physical-layout').items.push({ type: 'site-layout', id, label: t.label, design: drawings[t.is], members, bearing: 0 })
  const used = new Set<string>(), unit = (is: string) => { used.add(is); return bare(is) }
  for (const [id, t] of Object.entries(scene.parts)) {
    const { ...set } = t.set as Raw ?? {}, plugin = OF[t.is] ?? 'einsatz', ref = (x: string) => ({ ref: `${plugin}.${x}` }), put = (x: Raw) => pack(plugin).items.push({ ...x, id, label: t.label })
    if (t.is === PLANT.is) { const { start, automation = STANDARD, 'cooling-water': coolingWater, ...rest } = set; put({ type: 'plant', location: at(t), model: PLANT.model, operatingPoint: ref(start), automation: ref(automation), ...(coolingWater && { coolingWater }), ...rest }) }
    else if (GRIDS[t.is]) { const { start, automation, ...rest } = set; put({ type: 'grid', location: at(t), model: { ref: GRIDS[t.is] }, operatingPoint: ref(start), automation: ref(automation), ...rest }) }
    else if (t.is === AREA) put({ type: 'weather_area', center: at(t), ...set })
    else if (t.is === PROBE) put({ type: 'weather_probe', point: at(t), ...set })
    else if (plugin === 'physical-layout') layout(id, t, Object.fromEntries(Object.entries(set.joins as Record<string, { to: string }>).map(([k, x]) => [k, x.to])))
    else if (isCall(t.is)) put({ type: 'task', template: t.is, position: at(t), ...set })
    else { const { side, group, base, ...properties } = set; put({ type: 'unit', unitType: unit(t.is), position: at(t), ...(side && { side }), ...(group && { group }), ...(base && { base }), ...some('properties', properties) }) }
    for (const [inner, x] of Object.entries(t.parts ?? {})) layout(inner, x, { unit: id })
  }
  const cues = new Map<string, Raw>(), cue = (id: string, at: number, label?: string) => { if (!cues.has(id)) cues.set(id, { id, at: { kind: 'after_scenario_start', seconds: at }, ...(label !== undefined && { title: label }), actions: [] }); return cues.get(id)! }
  for (const [id, e] of Object.entries(scene.events ?? {})) cue(id, e.at, e.label).actions.push(...e.do.map(a => fromAct(a, is => OF[scene.parts[is]?.is ?? ''] ?? 'einsatz', isCall, unit)))
  for (const x of beside.says ?? []) cue(x.event, x.at, x.label).actions.splice(x.place, 0, { type: 'show_guidance', guidance: x.guidance })
  const rules = scene.rules as Raw ?? {}, weather = scene.conditions.weather as Raw | undefined
  if (weather || rules.weather) pack('weather').config = { ...rules.weather, ...weather }
  if (rules['situation-monitor']) pack('situation-monitor').config = rules['situation-monitor']
  for (const id of Object.keys(rules)) pack(id)
  if (packs.einsatz) {
    const own = Object.entries(types).filter(([, k]) => k.is !== CALL).map(([id, k]) => ({ id: bare(id), is: k.is, ...k.set as Raw }))
    packs.einsatz.config = { ...rules.einsatz, unitTypes: [...own, ...[...used].filter(is => !types[is]).map(is => ({ id: is, is }))], taskTemplates: Object.entries(types).filter(([, k]) => k.is === CALL).map(([id, k]) => ({ id, label: k.label, ...k.set as Raw })) }
  }
  for (const [id, r] of Object.entries(beside.records ?? {})) pack(id).recording = r
  const chosen = (f: (r: Role) => boolean) => Object.fromEntries(Object.entries(scene.roles ?? {}).filter(([, r]) => f(r)))
  const list = (x: object | undefined): Raw[] => Object.entries(x ?? {}).map(([id, v]) => ({ id, ...v as Raw }))
  return {
    id: scene.id, title: scene.label, ...(scene.about && { description: scene.about }), objectives: beside.objectives ?? [],
    ...some('roles', list(chosen(r => r.plays === undefined))), ...some('rolePresets', list(chosen(r => r.plays !== undefined)).map(({ plays, ...r }) => ({ ...r, roles: plays }))), ...(scene.sides && { sides: list(scene.sides) }),
    packs: Object.values(packs), world: { startsAt: scene.conditions.date }, view: { map: { center: [scene.opens!.lon, scene.opens!.lat], zoom: scene.opens!.zoom } },
    ...(scene.connections && { connections: Object.entries(scene.connections).map(([id, c]) => ({ id, type: c.by, system: { objectId: c.a.part, portId: c.a.port }, network: { objectId: c.b.part, portId: c.b.port } })) }),
    ...(cues.size && { timeline: { cues: [...cues.values()].sort((a, b) => a.at.seconds - b.at.seconds) } }), ...(beside.guide ? { guide: beside.guide } : {}),
  }
}
function fromAct(a: Act, plugin: (thing: string) => string, isCall: (is: string) => boolean, unit: (is: string) => string): Raw {
  const does = (capabilityId: string, input: Raw) => ({ type: 'invoke_capability', capabilityId, input })
  if ('add' in a) { const t = Object.values(a.add)[0]!, { lon, lat } = t.at as { lon: number; lat: number }, rest = { ...(t.label && { label: t.label }), at: { type: 'Point', coordinates: [lon, lat] }, ...t.set as Raw }; return isCall(t.is) ? does('world.einsatz.task.create', { template: t.is, ...rest }) : does('world.einsatz.unit.create', { type: unit(t.is), ...rest }) }
  if ('alter' in a) { const [id, { set = {} }] = Object.entries(a.alter)[0]!; if (plugin(id) === 'einsatz') return does('world.einsatz.site.set', { siteId: id, ...set }); const [path, value] = Object.entries(set)[0]!; return does('world.process-plant.control.write', { plantId: id, path, value }) }
  if (!('tell' in a)) throw new Error('no capability does this yet')
  const p = a.to ? plugin(a.to) : a.by!
  if (p === 'process-plant') return does('world.process-plant.action.invoke', { plantId: a.to, actionId: a.tell, parameters: a.with ?? {} })
  return does(`world.${p}.${a.tell}`, { ...(a.to && { [WHO[p]!]: a.to }), ...a.with as Raw })
}

/** What each thing offers a scene today, written down: what its component.toml has to say when World reads scenes. */
const words = (...w: string[]): Record<string, Offered> => Object.fromEntries(w.map(x => [x, {}]))
const VEHICLE = { ...words('side', 'group', 'base', 'components', 'lexicon', 'standingOrders', 'properties', 'accepting'), payloadKg: { allowed: [0, 20_000] as const }, waterL: { allowed: [0, 20_000] as const } }
const GRID = words('start', 'automation')
const SETTINGS: Record<string, Record<string, Offered>> = {
  [PLANT.is]: { start: { values: ['pwr.full-power'] }, automation: { values: [STANDARD] }, 'cooling-water': {}, 'rcp-a-to-core.leak.areaFraction': { allowed: [0, 1] }, 'dieselGeneratorA.available': { values: [true, false] }, 'dieselGeneratorB.available': { values: [true, false] } }, ...Object.fromEntries(Object.keys(GRIDS).map(k => [k, GRID])),
  [CAMPUS]: words('joins'), [BUILDING]: {}, [PROBE]: {}, [AREA]: words('semiMajorAxisM', 'semiMinorAxisM', 'rotationDeg', 'falloff', 'atmosphere', 'keyframes'),
}
const PORTS: Record<string, string[]> = { [PLANT.is]: ['grid-420kv'], 'halden-four-unit-grid': [1, 2, 3, 4].map(n => 'unit-' + n + '-420kv') }
const TOLD: Record<string, string[]> = { [PLANT.is]: ['loss-offsite-power'], ...Object.fromEntries(Object.keys(GRIDS).map(k => [k, ['open-branch', 'close-branch', 'trip-generator']])), einsatz: ['unit.order'] }
/** World's answers about a scene. "vehicles": the types of the dispatch library; "checks": a plugin's own check of its words. */
export const answers = (vehicles: readonly string[], calls: Record<string, Offered>, checks: (plugin: string, value: Value) => string | undefined) => {
  const known = (is: string) => vehicles.includes(is) || (WANTED as readonly string[]).includes(is)
  return {
    offer: (is: string) => known(is) ? { frames: {}, ports: Object.fromEntries((PORTS[is] ?? []).map(p => [p, { count: 1 }])) } : undefined,
    once: () => true,
    settings: (is: string) => is === CALL ? calls : SETTINGS[is] ?? (known(is) ? VEHICLE : undefined),
    tells: (who: string) => TOLD[who] ?? (known(who) ? ['unit.adjust'] : undefined),
    condition: (name: string, value: Value) => name === 'weather' ? checks('weather', value) : 'no plugin here knows this condition',
    rules: (plugin: string, value: Settings) => checks(plugin, value),
    role: (id: string) => id.startsWith('group:'),
  }
}
