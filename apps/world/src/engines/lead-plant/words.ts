// The names the lead-cooled plant's parts have in the scenario model: of their readings and of what can be requested of them. The
// plant's own model says its parts, their numbers and its controls; this file only gives them words, by one rule, so the definitions
// (tools/write-parts.ts) and the engine always say the same.
import type { Data } from '@leitbild/scenario'
import { lfrControls, lfrEvents, type LfrControl } from '../../plugins/lfr-1/model.ts'
import type { CompiledPlant } from '../../plugins/lfr-1/plant-kit.ts'

export type Part = CompiledPlant['graph']['components'][number]
type Described = Part['variables'][number]

/** How a unit of the plant's model is said: the unit of the table, or words where the table has none. */
const UNITS: { readonly [unit: string]: { readonly unit?: string; readonly inWords?: string } } = {
  percent: { unit: '%' }, fraction: { unit: '1' }, boolean: {},
  cps: { inWords: 'counts a second' }, DPM: { inWords: 'decades a minute' }, ppm: { inWords: 'parts in a million' },
}
/** Readings in degrees that say how far two temperatures are apart, or how fast one changes: a difference has no 273.15 in it. */
const DIFFERENCES: ReadonlySet<string> = new Set([
  'inletsDiffer', 'inletOffPool', 'outletsDiffer', 'outletAOff', 'outletBOff', 'outletSpread', 'bottomOffPool', 'outletChangePerHour', 'changePerHour',
])
const TEMPERATURE = 273.15

export const kebab = (x: string): string => x.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2').toLowerCase()
export const localOf = (path: unknown): string => String(path).slice(String(path).indexOf('.') + 1)
/** A sentence of the plant's own code ends without a full stop; said to somebody it has one. */
export const sentence = (x: string): string => (/[.!?]$/.test(x) ? x : `${x}.`)

/** What every part is of, and the definition of a part: one for each sort. */
export const PART = 'lead-plant/part'
export const definitionOf = (part: Pick<Part, 'kind'>): string => `${PART}/${kebab(String(part.kind).replace(/^lfr/, ''))}`
/** The name of a part's component in the plant. */
export const nameOf = (part: Pick<Part, 'id'>): string => String(part.id).toLowerCase()

/** A pushbutton is pressed for one step and let go: it is requested, and nobody reads it. */
const pressed: ReadonlySet<string> = new Set(lfrControls.filter(control => control.form === 'press').map(control => control.path))

export type Word = {
  readonly name: string; readonly said: Described; readonly unit?: string; readonly inWords?: string
  /** A reading as a look tells it: kelvin for degrees Celsius. */
  readonly tell: (x: Data) => Data
}
const wordOf = (said: Described): Word => {
  const local = localOf(said.path), { unit } = said, differs = said.quantity === 'temperatureDelta' || DIFFERENCES.has(local), warm = unit === 'degC' && !differs
  return {
    name: kebab(local), said,
    ...(unit === 'degC' ? { unit: warm ? 'K' : 'dK' } : unit === 'count' && local.startsWith('hoursTo') ? { unit: 'h' } : UNITS[unit] ?? { unit }),
    // Adding zero turns the zero with a minus into a plain one.
    tell: x => (typeof x === 'number' ? (warm ? +(x + TEMPERATURE).toFixed(2) : x + 0) : x),
  }
}
export type Words = ReadonlyMap<string, ReadonlyMap<string, Word>>
/** For each sort of part, the words of its readings by their names in the plant's model. What an instructor lets go wrong is none of
 *  them: nobody at the plant reads it, only what follows from it. */
export const wordsOf = (graph: CompiledPlant['graph']): Words => {
  const sorts = new Map<string, Map<string, Word>>()
  for (const part of graph.components) {
    const all = sorts.get(part.kind) ?? new Map<string, Word>()
    sorts.set(part.kind, all)
    for (const said of part.variables) if (said.actuation !== 'faultInjection' && !pressed.has(String(said.path))) all.set(localOf(said.path), wordOf(said))
  }
  return sorts
}

/** What a person orders of a part: a control of the plant's own list, by the action that orders it. */
export const actionOf = (control: LfrControl): string => `${control.form === 'press' ? 'press' : 'set'} ${kebab(localOf(control.path)).replaceAll('-', ' ')}`
export const ordersOf = (part: Pick<Part, 'id'>): ReadonlyMap<string, LfrControl> =>
  new Map(lfrControls.filter(control => control.path.startsWith(`${part.id}.`)).map(control => [actionOf(control), control]))
/** What is sent with the action, as the plant takes it: nothing for a pushbutton, yes or no for a switch said in its own two words, a number. */
export const orderedOf = (control: LfrControl, to: Data | undefined): { readonly value: boolean | number | undefined } | { readonly why: string } => {
  if (control.form === 'press') return { value: undefined }
  if (control.form === 'number') return typeof to === 'number' ? { value: to } : { why: `${control.label} takes a number.` }
  return to === control.on ? { value: true } : to === control.off ? { value: false } : { why: `${control.label} is either "${control.on}" or "${control.off}".` }
}

/** What an instructor can let happen, each an action of this definition. */
export const EVENTS = 'lead-plant/events'
export const isEvent = (action: string): action is (typeof lfrEvents)[number]['id'] => lfrEvents.some(({ id }) => id === action)
