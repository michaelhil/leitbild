// What the components of a scenario say, as the configuration today's law of dispatch reads (plugins/fieldwork): its types of units, its
// templates of calls, its sides. Pure: components in, a configuration and the units and calls that are there out, or why it cannot be.
import type { Data, Named, Read, ReadComponent } from '@leitbild/scenario'
import { geoPointFromLonLat, type GeoJsonPoint } from '../../core/model/index.ts'
import type { FieldworkConfig, TaskTemplate, UnitProperty, UnitType } from '../../plugins/fieldwork/config-schema.ts'
import type { PropertyValue } from '../../plugins/fieldwork/engine/model.ts'

export const UNIT = 'dispatch/unit', CALL = 'dispatch/call', SIDE = 'dispatch/side', CALLS = 'dispatch/calls', CONTACTS = 'dispatch/contacts'

/** What one dispatch takes on. Each new call is laid beside all others, and each open one beside all units, so the work grows with their product. */
export const MOST_CALLS = 500, MOST_UNITS = 300

/** The words of a unit that the law judges it by. Whatever else a definition adds is a property of its own, such as its water. */
const WORDS = ['icon', 'tags', 'public', 'mobility-mode', 'speed-factor', 'speed', 'mobilize-time', 'provides', 'on-scene-time', 'carry-capacity', 'carry-classes', 'accepts', 'slots',
  'handover-time', 'detect-range', 'identify-range', 'signature-factor', 'halted-factor', 'conceal-after', 'fired-factor', 'weapon-range', 'fire-rate', 'targets', 'step-fire-time', 'deliver-rule',
  'return-after-idle', 'rules-of-engagement', 'withdraw-when-damaged', 'described-by', 'lexicon', 'on-step-lost'] as const
/** Whether a unit has blue lights: nothing the law judges by, and told as its lamps (told.ts). */
export const BLUE_LIGHTS = 'blue lights'
/** How high it flies: told with its place (told.ts). */
export const CRUISING_HEIGHT = 'cruising height'
/** What a unit is steered by (in-hand.ts): nothing the law judges by either. */
export const LENGTH = 'length', TOP_SPEED = 'top speed'
const OF_ITS_OWN = new Set<string>([...WORDS, 'label', 'base', 'accepting', BLUE_LIGHTS, CRUISING_HEIGHT, LENGTH, TOP_SPEED])

export type UnitSaid = {
  readonly name: string; readonly label: string; readonly type: string; readonly side?: string; readonly at: GeoJsonPoint; readonly base?: GeoJsonPoint
  readonly values: Readonly<Record<string, PropertyValue>>; readonly accepting?: boolean
}
export type CallSaid = {
  readonly name: string; readonly label: string; readonly template: string; readonly side?: string; readonly at: GeoJsonPoint
  readonly priority?: string; readonly loads: Readonly<Record<string, number>>
}
export type Setup = { readonly config: FieldworkConfig; readonly sides: readonly string[]; readonly units: readonly UnitSaid[]; readonly calls: readonly CallSaid[] }

export const lastOf = (name: string): string => name.slice(name.lastIndexOf('/') + 1)
/** `fire-desk/staffed-fire-engine` in words: "staffed fire engine". */
export const inWords = (definition: string): string => lastOf(definition).replaceAll('-', ' ')
const listIn = <T>(x: Data | undefined): readonly T[] => ((x as { readonly list?: readonly T[] } | undefined)?.list ?? [])
export const pointOf = (x: unknown): GeoJsonPoint | undefined => {
  const { lon, lat } = (x ?? {}) as { readonly lon?: unknown; readonly lat?: unknown }
  return typeof lon === 'number' && typeof lat === 'number' ? geoPointFromLonLat(lon, lat) : undefined
}
/** A short sign for data, the same for the same data. */
export const signOf = (x: unknown): string => {
  let sum = 5381
  for (const letter of JSON.stringify(x)) sum = (Math.imul(sum, 33) ^ letter.charCodeAt(0)) >>> 0
  return sum.toString(36)
}
/** The definition a type of the law was made from. */
export const definitionOf = (type: string): string => type.slice(0, type.indexOf('~') < 0 ? undefined : type.indexOf('~'))

type Lost = { readonly call: string; readonly loads: Readonly<Record<string, number>>; readonly label?: string; readonly icon?: string; readonly priority?: string }
type Where = { readonly parameter: string; readonly 'at least'?: number; readonly 'at most'?: number; readonly equals?: string | boolean }
type Need = { readonly provides: string; readonly count: number; readonly label: { readonly one: string; readonly other: string }; readonly where?: readonly Where[] }
type Many = { readonly of: string; readonly count: number }

const ownOf = (here: ReadComponent): Record<string, PropertyValue> =>
  Object.fromEntries(Object.entries(here.parameters).filter(([name, is]) => !OF_ITS_OWN.has(name) && ['number', 'string', 'boolean'].includes(typeof is))) as Record<string, PropertyValue>
const propertyOf = (id: string, is: PropertyValue, texts: ReadonlySet<PropertyValue>): UnitProperty => {
  const said = { id, label: id, show: false }
  return typeof is === 'number' ? { ...said, kind: 'number', default: is } : typeof is === 'boolean' ? { ...said, kind: 'boolean', default: is }
    : { ...said, kind: 'enum', values: [...texts].map(text => ({ id: String(text), label: String(text) })), default: is }
}
const typeOf = (here: ReadComponent, textsOf: (id: string) => ReadonlySet<PropertyValue>): UnitType => {
  const definition = here.ofs[0]!, words: Record<string, unknown> = Object.fromEntries(WORDS.flatMap(word => (here.parameters[word] === undefined ? [] : [[word, here.parameters[word]]])))
  const lost = words['on-step-lost'] as Lost | undefined, own = ownOf(here)
  return {
    ...words, id: `${definition}~${signOf([words, Object.keys(own).sort()])}`, label: inWords(definition), tags: words.tags ?? [], public: words.public ?? false,
    ...(words.accepts === undefined ? {} : { accepting: here.parameters.accepting ?? true }),
    ...(lost === undefined ? {} : { 'on-step-lost': { createTask: lost.call, perStep: lost.loads } }),
    properties: Object.entries(own).map(([id, is]) => propertyOf(id, is, textsOf(id))),
  } as unknown as UnitType
}
const needOf = ({ provides, count, label, where = [] }: Need): TaskTemplate['requires'][number] => ({
  provides, count, label, where: where.map(({ parameter, equals, 'at least': atLeast, 'at most': atMost }) => ({
    property: parameter, ...(equals === undefined ? {} : { equals }), ...(atLeast === undefined ? {} : { atLeast }), ...(atMost === undefined ? {} : { atMost }) })) as TaskTemplate['requires'][number]['where'],
})

/** What a call needs, asks and advises are variables that only this engine reads, set by the scenario: from a role a call is seen without them. */
const templateOf = (here: ReadComponent, id: string, typesOf: (definition: string) => string): TaskTemplate => {
  const { icon, 'extra-units': extra, priority } = here.parameters, { requires, questions, advice } = here.variables
  const { units, ...said } = (advice ?? {}) as { readonly text?: string; readonly after?: number; readonly units?: readonly Many[] }, asks = listIn<NonNullable<TaskTemplate['questions']>[number]>(questions)
  return {
    id, label: inWords(definitionOf(id)), icon: icon ?? 'phone', requires: listIn<Need>(requires).map(needOf), ...(priority === undefined ? {} : { priority }),
    ...(extra === undefined ? {} : { 'extra-units': extra }), ...(asks.length === 0 ? {} : { questions: asks }),
    ...(said.text === undefined ? {} : { advice: { ...said, after: said.after ?? 0, ...(units === undefined ? {} : { units: units.map(({ of, count }) => ({ type: typesOf(of), count })) }) } }),
  } as unknown as TaskTemplate
}
/** The template of a call, by its definition and what it is said to need: two calls of one definition may need different things. */
const templateIdOf = (here: ReadComponent): string =>
  `${here.ofs[0]}~${signOf([here.parameters.icon, here.parameters['extra-units'], here.variables.requires, here.variables.questions, here.variables.advice])}`

/** What stands in for a type nobody is of now: a call may need a service, or an advice name a unit, that comes later or never. It is of no unit. */
const standIn = (id: string, more: Partial<UnitType> = {}): UnitType =>
  ({ id, label: inWords(id), icon: 'truck', tags: [], public: true, properties: [], ...more }) as unknown as UnitType
const ofAService = (provides: string, needs: TaskTemplate['requires']): UnitType => standIn(`any/${provides}`, {
  public: false, 'mobility-mode': 'direct', speed: 1, 'mobilize-time': 0, provides: [provides], 'on-scene-time': 0,
  properties: [...new Map(needs.flatMap(need => need.where).map(where => [where.property, 'equals' in where ? propertyOf(where.property, where.equals, new Set([where.equals]))
    : propertyOf(where.property, ('atLeast' in where ? where.atLeast : where.atMost) ?? 0, new Set())])).values()],
} as Partial<UnitType>)

export const setupOf = (read: Read): Setup | string => {
  const own = read.component(read.engine)!.parameters, all = read.moves.map(name => [name, read.component(name)!] as const)
  const isOf = (definition: string) => all.filter(([, here]) => here.ofs.includes(definition)), units = isOf(UNIT), calls = isOf(CALL), sides = isOf(SIDE).map(([name]) => name)
  if (calls.length > MOST_CALLS) return `there are ${calls.length} calls, open and closed, and one dispatch takes on ${MOST_CALLS} at most. Take some out`
  if (units.length > MOST_UNITS) return `there are ${units.length} units and sites, and one dispatch takes on ${MOST_UNITS} at most. Take some out`
  const sideOf = (name: string): { readonly side?: string } => { const side = sides.find(one => name.startsWith(`${one}/`)); return side === undefined ? {} : { side } }
  const texts = (id: string): ReadonlySet<PropertyValue> => new Set(units.flatMap(([, here]) => ownOf(here)[id] ?? []))
  const types = new Map<string, UnitType>(), typeNames = new Map<string, string>(), unitsSaid: UnitSaid[] = [], callsSaid: CallSaid[] = []
  for (const [name, here] of units) {
    const type = typeOf(here, texts), at = pointOf(here.variables.at ?? here.where), base = pointOf(here.parameters.base)
    if (at === undefined) return `${name}: it says no "lon" and "lat" where it is put`
    if (!types.has(type.id)) types.set(type.id, type)
    typeNames.set(name, type.id)
    unitsSaid.push({ name, label: String(here.parameters.label), type: type.id, at, values: ownOf(here), ...(base === undefined ? {} : { base }), ...(type.public ? {} : sideOf(name)),
      ...(type.accepts === undefined ? {} : { accepting: here.parameters.accepting !== false }) })
  }
  /** Units are named by their definition where a number of them is proposed: the type most of them are of. */
  const typesOf = (definition: string): string => {
    const found = [...types.keys()].filter(type => definitionOf(type) === definition), count = (type: string): number => [...typeNames.values()].filter(one => one === type).length
    if (found.length > 0) return found.sort((a, b) => count(b) - count(a) || (a < b ? -1 : 1))[0]!
    types.set(definition, standIn(definition))
    return definition
  }
  const templates = new Map<string, TaskTemplate>(), hidden = own['needs-hidden'] === true
  for (const [name, here] of calls) {
    const id = templateIdOf(here), at = pointOf(here.where)
    if (at === undefined) return `${name}: it says no "lon" and "lat" where it is put`
    if (!templates.has(id)) templates.set(id, templateOf(here, id, typesOf))
    callsSaid.push({ name, label: String(here.parameters.label), template: id, at, loads: (here.parameters.loads ?? {}) as CallSaid['loads'], ...sideOf(name),
      ...(here.parameters.priority === undefined ? {} : { priority: String(here.parameters.priority) }) })
  }
  // The call that comes in when a unit is hit is of a definition that no call may be of yet: the unit says what of it the law needs.
  for (const [name, here] of units) {
    const lost = here.parameters['on-step-lost'] as Lost | undefined
    if (lost === undefined) continue
    if (own.role === undefined) return `${name} makes a call when it is hit, and the dispatch says no "role" from which it takes calls in`
    if (callsPlace(read, sideOf(name).side) === undefined) return `${name} makes a call when it is hit, and there is no ${CALLS} on its side for it`
    if (!templates.has(lost.call)) templates.set(lost.call, { id: lost.call, label: lost.label ?? inWords(lost.call), icon: lost.icon ?? 'phone', requires: [], ...(lost.priority === undefined ? {} : { priority: lost.priority }), ...(hidden ? { 'extra-units': true } : {}) } as TaskTemplate)
  }
  const incidents = listIn<{ readonly id: string; readonly label: string; readonly package: readonly Many[] }>(own['incident-types'])
    .map(type => ({ ...type, package: type.package.map(({ of, count }) => ({ type: typesOf(of), count })) }))
  for (const provides of new Set([...templates.values()].flatMap(template => template.requires.map(need => need.provides)))) {
    const needs = [...templates.values()].flatMap(template => template.requires.filter(need => need.provides === provides)), there = [...types.values()].filter(type => type.provides?.includes(provides))
    const lacks = needs.some(need => need.where.some(where => !there.some(type => type.properties.some(property => property.id === where.property))))
    if (there.length === 0 || lacks) types.set(`any/${provides}`, ofAService(provides, needs))
  }
  const config: FieldworkConfig = {
    hostility: Object.fromEntries(isOf(SIDE).map(([name, here]) => [name, (here.parameters.hostile ?? []) as string[]])), lexicon: (own.words ?? {}) as FieldworkConfig['lexicon'],
    loadClasses: Object.entries((own.loads ?? {}) as Named<object>).map(([id, is]) => ({ id, ...is })) as FieldworkConfig['loadClasses'],
    unitTypes: [...types.values()], taskTemplates: [...templates.values()], priorities: [...listIn<FieldworkConfig['priorities'][number]>(own.priorities)], groups: [],
    ...(hidden ? { needsHidden: true } : {}), ...(own['scripted-advice'] === true ? { scriptedAdvice: true } : {}), ...(incidents.length === 0 ? {} : { incidentTypes: incidents }),
  }
  return { config, sides, units: unitsSaid, calls: callsSaid }
}

const firstIn = (read: Read, around: string, definition: string): string | undefined => read.component(around)?.contains.find(name => read.component(name)?.ofs.includes(definition))
/** Where the calls of a side come in, or those of a scenario without sides. */
export const callsPlace = (read: Read, side: string | undefined): string | undefined => firstIn(read, side ?? (read.engine.slice(0, read.engine.lastIndexOf('/')) || '/'), CALLS)
/** Where a side is told what it found. Undefined: nowhere, and then nobody is told it. */
export const contactsPlace = (read: Read, side: string): string | undefined => firstIn(read, side, CONTACTS)
/** Whether a call is for a unit, by the groups that the place it came in at names. */
export const isCallFor = (read: Read, call: string, unit: string): boolean => {
  const groups = read.component(call.slice(0, call.lastIndexOf('/')))?.parameters.for as readonly string[] | undefined
  return groups === undefined || groups.some(group => unit.startsWith(`${group}/`))
}
