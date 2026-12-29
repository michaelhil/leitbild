// The names the lead-cooled plant's parts have in the scenario model: of their readings and of what can be requested of them. The
// plant's own model says its parts, their numbers and its controls; this file only gives them words, by one rule, so the definitions
// (tools/write-parts.ts) and the engine always say the same.
import type { Data } from '@leitbild/scenario'
import { lfrControls, lfrEvents, type LfrControl } from './laws/model.ts'
import type { CompiledPlant } from './laws/plant-kit.ts'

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

/** What a reading is called where the plant's own label does not say of what it is to somebody who sees one part alone: by the sort of
 *  the part and the reading's name in the plant's model. The name of the variable stays. A card names its row by it, so it is written as a name can be, with no comma. The procedures keep the plant's own label. */
const LABELS: { readonly [kind: string]: { readonly [reading: string]: string } } = {
  lfrSteamGenerator: {
    leadOutletTemperature: 'Lead leaving it', feedHeldShut: 'Feedwater valve held shut by cold lead', valveStuck: 'Feedwater valve does not follow',
    stuckBehindSecond: 'Feedwater valve stuck with the second one shut', waterForSteam: 'Water leaves it instead of steam', missingSteam: 'Water lost between feedwater and steam', unexplainedLoss: 'Water lost that no valve of its own explains',
  },
  lfrSteamGeneratorPair: { leadOutletTemperature: 'Coldest lead leaving them' },
  lfrValve: { position: 'Feedwater valves open', flow: 'Feedwater flow' },
  lfrSteamValve: { position: 'Steam valves open', flow: 'Steam flow' },
  lfrPumps: { flow: 'Condensate flow' },
  lfrSeaPumps: { flow: 'Sea water flow' },
  lfrHeater: { outletTemperature: 'Condensate leaving them' },
  lfrHighPressureHeater: { outletTemperature: 'Feedwater leaving them' },
  lfrDeaerator: { pressure: 'Pressure in the tank', level: 'Water level' },
  lfrFeedwaterHeader: { flow: 'Feedwater flow', temperature: 'Feedwater temperature' },
  lfrDampers: { position: 'Dampers open' },
  lfrDiesel: { power: 'Electric output' },
  lfrLeadOxygen: { shareOfLimit: 'Oxygen as a share of that at which slag falls out' },
}

export type Word = {
  /** What it is called in words: the plant's own label, or the one of the table above. */
  readonly label: string
  readonly name: string; readonly said: Described; readonly unit?: string; readonly inWords?: string
  /** A reading as a look tells it: kelvin for degrees Celsius. */
  readonly tell: (x: Data) => Data
}
const wordOf = (kind: string, said: Described): Word => {
  const local = localOf(said.path), { unit } = said, differs = said.quantity === 'temperatureDelta' || DIFFERENCES.has(local), warm = unit === 'degC' && !differs
  return {
    name: kebab(local), said, label: LABELS[kind]?.[local] ?? said.label,
    ...(unit === 'degC' ? { unit: warm ? 'K' : 'dK' } : unit === 'count' && /^hours(?:To|Since)/u.test(local) ? { unit: 'h' } : unit === 'count' && local.startsWith('minutesTo') ? { unit: 'min' } : UNITS[unit] ?? { unit }),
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
    for (const said of part.variables) if (said.actuation !== 'faultInjection' && !pressed.has(String(said.path))) all.set(localOf(said.path), wordOf(part.kind, said))
  }
  return sorts
}

/** What a person orders of a part: a control of the plant's own list, by the action that orders it. */
export const actionOf = (control: LfrControl): string => `${control.form === 'press' ? 'press' : 'set'} ${kebab(localOf(control.path)).replaceAll('-', ' ')}`
export const ordersOf = (part: Pick<Part, 'id'>): ReadonlyMap<string, LfrControl> =>
  new Map(lfrControls.filter(control => control.path.startsWith(`${part.id}.`)).map(control => [actionOf(control), control]))
/** The controls a part's card offers, in the order of the plant's list: those of the part itself, and those of others that the plant's list
 *  puts there, as the speed of all lead pumps at each pump. */
export const controlsAt = (part: string): readonly LfrControl[] => lfrControls.filter(({ path, at }) => path.startsWith(`${part}.`) || at.includes(part))
/** What is sent with the action, as the plant takes it: nothing for a pushbutton, yes or no for a switch said in its own two words, a number. */
export const orderedOf = (control: LfrControl, to: Data | undefined): { readonly value: boolean | number | undefined } | { readonly why: string } => {
  if (control.form === 'press') return { value: undefined }
  if (control.form === 'number') return typeof to === 'number' ? { value: to } : { why: `${control.label} takes a number.` }
  return to === control.on ? { value: true } : to === control.off ? { value: false } : { why: `${control.label} is either "${control.on}" or "${control.off}".` }
}

/** What an instructor can let happen, each an action of this definition. */
export const EVENTS = 'lead-plant/events'
/** What is sent with the order that isolates the last steam generator in service while the reactor is on: that it is meant. The
 *  engine asks for it, and the panel of the controls sends it at the second press. */
export const SURE = 'sure'
/** The switches that isolate a steam generator. */
export const isolates = (path: string): boolean => /^SG\d\.isolate$/u.test(path)
export const isEvent = (action: string): action is (typeof lfrEvents)[number]['id'] => lfrEvents.some(({ id }) => id === action)
