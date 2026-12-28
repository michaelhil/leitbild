/**
 * World-internal observation contract (plan v3.1 Appendix A). Plugins declare
 * observables and read values through the exact Capabilities in
 * capabilities.ts; the apps/world/AGENTS.md rule says why it is not a
 * universal plugin runtime.
 */
import { z } from 'zod'
import { observableRefSchema, prioritySchema } from '../model/alerts.ts'

/** Every timestamp names its clock; the two never share an axis. */
export const clockSchema = z.enum(['simulation', 'wall'])
export const stampSchema = z.object({ at: z.string().datetime({ offset: true }), clock: clockSchema }).strict()

/**
 * Fixed core quantity kinds, each with its allowed unit codes: short ASCII
 * codes, never display symbols (World renders `degC` as °C); '' is a state or
 * boolean without a unit. Plant `power` and grid `active-power` both are
 * `electric-power` here; a signed delta keeps its quantity (a flow change is
 * a flow). A plugin adds a quantity or code through the core lane.
 */
export const quantityUnits = {
  level: ['%', '1'],
  loading: ['%', '1'],
  'electric-power': ['MW', 'kW'],
  'reactive-power': ['Mvar'],
  'thermal-power': ['MW', 'kW'],
  'thermal-fraction': ['%', '1'],
  pressure: ['MPa', 'Pa'],
  'pressure-difference': ['MPa', 'Pa'],
  temperature: ['degC'],
  'temperature-difference': ['degC'],
  'temperature-rate': ['degC/s'],
  frequency: ['Hz'],
  flow: ['kg/s'],
  voltage: ['kV', 'V', 'pu'],
  current: ['A'],
  speed: ['m/s'],
  'rotational-speed': ['rpm'],
  'direction-from': ['deg'],
  angle: ['deg'],
  length: ['m'],
  mass: ['kg'],
  volume: ['m3'],
  energy: ['MJ'],
  'specific-energy': ['kJ/kg'],
  concentration: ['ppm'],
  reactivity: ['pcm'],
  'count-rate': ['cps'],
  'log-rate': ['DPM'],
  'dose-rate': ['mSv/h'],
  'precipitation-rate': ['mm/h'],
  fraction: ['1', '%'],
  count: ['1'],
  duration: ['s'],
  /** When something was, on the clock of the session: seconds from its start. How long something lasts is a `duration`. */
  time: ['s'],
  state: [''],
} as const satisfies Readonly<Record<string, ReadonlyArray<string>>>
export type Quantity = keyof typeof quantityUnits
export const quantitySchema = z.enum(Object.keys(quantityUnits) as [Quantity, ...Quantity[]])
type UnitCode = (typeof quantityUnits)[Quantity][number]

/**
 * How every display and card writes a number, so a live readout shows exactly
 * the digits its card cites: decimals by unit code (the table T10 passed
 * with), else three significant digits; symbols for the codes that have one.
 */
export const unitDecimals: Readonly<Partial<Record<UnitCode, number>>> = {
  MPa: 2, Pa: 0, '%': 1, degC: 1, 'kg/s': 0, MW: 0, kW: 0, Mvar: 0, Hz: 2, kV: 1, V: 0, A: 0, 'm/s': 1, 'mm/h': 1, m: 0, rpm: 0, ppm: 0, 'mSv/h': 3, cps: 0, '1': 2, deg: 0, s: 0,
  // A startup rate reads in hundredths of a decade a minute, so its noise reads 0.00, never -0.000003 (H9).
  DPM: 2,
}
/** Quantities whose every value is whole, whatever their unit code: a count of '1' reads 3, not 3.00. */
export const quantityDecimals: Readonly<Partial<Record<Quantity, number>>> = { count: 0 }
export const decimalsFor = (unit: string, value: number, quantity?: Quantity): number =>
  (quantity === undefined ? undefined : quantityDecimals[quantity]) ?? unitDecimals[unit as UnitCode] ?? (value === 0 ? 2 : Math.max(0, Math.min(6, 2 - Math.floor(Math.log10(Math.abs(value))))))
const unitSymbols: Readonly<Partial<Record<UnitCode, string>>> = { degC: '°C', 'degC/s': '°C/s', deg: '°', m3: 'm³', '1': '', Pa: 'kPa' }
/** A unit code as a reader sees it: degC reads °C; pascals read in kilopascals; a dimensionless 1 and a state's '' read nothing; any other unit is its own symbol. */
export const unitSymbol = (unit: string): string => unitSymbols[unit as UnitCode] ?? unit
/** Codes read in a larger unit (W4.4, #45): a condenser's 7534 Pa reads 7.5 kPa, at that unit's decimals. */
const readIn: Readonly<Partial<Record<UnitCode, { readonly factor: number; readonly decimals: number }>>> = { Pa: { factor: 1e-3, decimals: 1 } }
/** What a value in a unit code is multiplied by to read in the unit it is shown in (unitSymbol): 1e-3 for pascals, else 1. */
export const shownFactor = (unit: string): number => readIn[unit as UnitCode]?.factor ?? 1
const SUPERSCRIPTS: Readonly<Record<string, string>> = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' }
/** A value read over decades: two significant digits and its power of ten, "4.4×10⁻⁸". */
export const decadeParts = (value: number): { readonly text: string; readonly value: number; readonly decimals: number } => {
  const [mantissa, exponent] = value.toExponential(1).split('e') as [string, string]
  return { text: `${mantissa}×10${[...String(Number(exponent))].map(character => SUPERSCRIPTS[character] ?? character).join('')}`, value: Number(value.toExponential(1)), decimals: Math.max(0, 1 - Number(exponent)) }
}
/** Whether a value is written as a power of ten: read over decades (its plugin declares it) and below the step its decimals show. */
const overDecades = (value: number, decimals: number, decades: boolean): boolean => decades && value !== 0 && Math.abs(value) < 10 ** -decimals
/**
 * The number numberText writes, and the decimals it is written to. Below the step its decimals show, a value reads as
 * a zero reads, never "-0" (a leak rate of 2.3×10⁻¹² kg/s reads 0 kg/s, a deviation of -0.04 % reads 0.0 %); only a
 * quantity its plugin declares read over decades (`decades`: an intermediate-range current) is written there as its
 * power of ten, at its mantissa's decimals (4.4×10⁻⁷ A).
 */
export const numberShown = (value: number, unit: string, quantity?: Quantity, decades = false): { readonly value: number; readonly decimals: number } => {
  const larger = readIn[unit as UnitCode]
  if (larger !== undefined) {
    const shown = Number((value * larger.factor).toFixed(larger.decimals))
    return { value: shown === 0 ? 0 : shown, decimals: larger.decimals }
  }
  const decimals = decimalsFor(unit, value, quantity)
  if (overDecades(value, decimals, decades)) { const decade = decadeParts(value); return { value: decade.value, decimals: decade.decimals } }
  const shown = Number(value.toFixed(decimals))
  return shown === 0 ? { value: 0, decimals: decimalsFor(unit, 0, quantity) } : { value: shown, decimals }
}
/** The least change of a value its written number shows (numberShown), in its own unit: one step of its decimals. */
export const numberStep = (value: number, unit: string, quantity?: Quantity): number => {
  const larger = readIn[unit as UnitCode]
  return larger !== undefined ? 10 ** -larger.decimals / larger.factor : 10 ** -decimalsFor(unit, value, quantity)
}
/** A number as every display and card writes it (numberShown): at its decimals, as a zero below its step, over decades as a power of ten. */
export const numberText = (value: number, unit: string, quantity?: Quantity, decades = false): string => {
  if (readIn[unit as UnitCode] === undefined && overDecades(value, decimalsFor(unit, value, quantity), decades)) return decadeParts(value).text
  const shown = numberShown(value, unit, quantity)
  return shown.value.toFixed(shown.decimals)
}
/** Seconds as a countdown reads them (45 s, 4 min, 2 h), and metres as a distance (850 m, 12.3 km): the number and the unit it is shown in. */
export const durationParts = (seconds: number): { readonly value: number; readonly unit: 's' | 'min' | 'h' } =>
  seconds < 90 ? { value: Math.round(seconds), unit: 's' } : seconds < 5_400 ? { value: Math.round(seconds / 60), unit: 'min' } : { value: Math.round(seconds / 3_600), unit: 'h' }
export const distanceParts = (metres: number): { readonly value: number; readonly unit: 'm' | 'km' } =>
  metres >= 1_000 ? { value: numberShown(metres / 1_000, 'km').value, unit: 'km' } : { value: numberShown(metres, 'm').value, unit: 'm' }

export const thresholdSchema = z.object({
  id: z.string().min(1).max(128),
  direction: z.enum(['low', 'high']),
  value: z.number().finite(),
  order: z.number().int().min(1).max(4),
  effect: z.enum(['alarm', 'trip', 'control', 'rating', 'target', 'advisory']),
  /** Styles the limit tick only; a value's colour comes from its observation. */
  priority: prioritySchema.exclude(['none']),
  consequence: z.string().max(80).optional(),
  when: z.string().max(80).optional(),
}).strict()

/** A comparison a criterion's check makes of one measured value (a total of several among them) with its limit. */
const comparisonOperators = ['<', '<=', '>', '>='] as const
export type ComparisonOperator = (typeof comparisonOperators)[number]

/**
 * A check a criterion counts (valueType `criterion`), as its plugin names it: `shortLabel` where a row names those not
 * yet met, `compares` where it compares one measured value with a limit (a total of several flows with its minimum).
 */
export const criterionCheckSchema = z.object({
  label: z.string().min(1).max(120),
  shortLabel: z.string().min(1).max(24).optional(),
  compares: z.object({ operator: z.enum(comparisonOperators), value: z.number().finite(), unit: z.string().max(16), quantity: quantitySchema }).strict().optional(),
}).strict()
export type CriterionCheck = z.output<typeof criterionCheckSchema>

export const observableSchema = z.object({
  ref: observableRefSchema,
  label: z.string().min(1).max(80),
  shortLabel: z.string().min(1).max(24).optional(),
  quantity: quantitySchema,
  unit: z.string().max(16),
  /** `criterion`: a count of its checks met (quantity count), each judged by its plugin per sample; `checks` declares them. */
  valueType: z.enum(['number', 'boolean', 'enum', 'text', 'duration', 'instant', 'criterion']),
  /** `active` marks the state(s) a `running` or `conducting` binding reads as on, running or closed; a boolean observable is on when true. */
  states: z.array(z.object({ value: z.string().min(1), label: z.string().min(1), active: z.literal(true).optional() }).strict()).optional(),
  thresholds: z.array(thresholdSchema).max(12).default([]),
  basis: z.enum(['instrument', 'model', 'command', 'planned']).optional(),
  meaningfulWhile: z.string().max(80).optional(),
  /** What a reading outside its declared validity names as its reason beside its "—" ("Source-range HV off"). */
  invalidWhile: z.string().min(1).max(40).optional(),
  /** Its instrument's span: a reading at or beyond an end reads only that it is there ("<0 %"), and a span bar draws these ends. */
  span: z.object({ min: z.number().finite(), max: z.number().finite() }).strict().refine(span => span.max > span.min, { message: 'a span runs from its min up to its max' }).optional(),
  /** The wider-range reading of the same quantity that stands in where this one is at an end of its span, written after its word ("WR 24.0 %"). */
  wider: z.object({ ref: observableRefSchema, word: z.string().min(1).max(4) }).strict().optional(),
  /** A position over its travel: `low` below `below`, `high` above `above`, its opening in percent between them ("SHUT", "OPEN"). */
  travel: z.object({ below: z.number().finite(), above: z.number().finite(), low: z.string().min(1).max(12), high: z.string().min(1).max(12) }).strict().optional(),
  /** Null: observable but not recorded, so no trend is promised. */
  series: z.object({ seriesId: z.string().min(1), intervalMs: z.number().int().positive() }).strict().nullable(),
  /** The plugin's tag, so `objectId#tag` resolves. */
  tag: z.string().min(1).max(64).optional(),
  /** The declared element it is measured on (topology bindings, element classes, alert subjects). */
  element: z.string().min(1).max(200).optional(),
  /** The plugin's declared lead rank, 1 first: how an element's values rank (an object's lead read comes in its plugin's own order). */
  lead: z.number().int().positive().optional(),
  /** Read over decades (an intermediate-range current): below the step its decimals show, written as a power of ten, never as 0. */
  decades: z.literal(true).optional(),
  /** A criterion's checks, in order (valueType `criterion` only). */
  checks: z.array(criterionCheckSchema).min(1).max(16).optional(),
  /** An object's own state (no `element`): the declared element that decides it, which a press on its chip opens. */
  decidingElement: z.string().min(1).max(200).optional(),
}).strict().refine(observable => (quantityUnits[observable.quantity] as ReadonlyArray<string>).includes(observable.unit), {
  path: ['unit'], message: 'the unit is not a code listed for this quantity',
}).refine(observable => (observable.valueType === 'criterion') === (observable.checks !== undefined) && (observable.valueType !== 'criterion' || (observable.quantity === 'count' && observable.thresholds.length === 0)), {
  path: ['checks'], message: 'a criterion, and only a criterion, declares its checks; it counts them met and has no limits of its own',
})

export const observationSchema = stampSchema.extend({
  ref: observableRefSchema,
  value: z.union([z.number().finite(), z.boolean(), z.string(), z.null()]),
  quality: z.enum(['good', 'uncertain', 'bad', 'stale', 'not-applicable']),
  /** Plugin-evaluated, mode- and demand-aware: the value's colour. */
  priority: prioritySchema,
  expected: z.object({ after: z.string().min(1) }).strict().optional(),
  since: stampSchema.optional(),
  /**
   * Scene time its object was last put in another state while the clock ran on (taken back to an earlier one): its
   * record up to then is of another course, so no rate is read across it.
   */
  recordFrom: z.string().datetime({ offset: true }).optional(),
  /** The id of the declared threshold of this observable the value is past: the one whose alarm colours it, or would if not expected after. */
  past: z.string().min(1).max(128).optional(),
  /** The ids of its declared thresholds that do not act now (another mode, a condition that does not hold): drawn faint, never coloured. */
  idle: z.array(z.string().min(1).max(128)).min(1).max(12).optional(),
  /** Read only, never journalled. */
  timeToAct: z.object({ threshold: z.string().min(1), seconds: z.number().nonnegative() }).strict().optional(),
  why: z.string().max(300).optional(),
  /**
   * A criterion's checks that apply now, by their place among its declared checks: met, not met, or unknown where a
   * value one needs cannot be read; with what a comparing check measured. Its value is how many are met, null (not
   * applicable) where none applies.
   */
  checks: z.array(z.object({ check: z.number().int().min(0).max(15), met: z.enum(['yes', 'no', 'unknown']), measured: z.number().finite().optional() }).strict()).min(1).max(16).optional(),
  /** Where the state sends people now, in at most 16 characters ("FR-H.3"): its chip writes it beside its short label. */
  note: z.string().min(1).max(16).optional(),
}).strict()

export type Observable = z.output<typeof observableSchema>
export type Observation = z.output<typeof observationSchema>

const OPERATOR_TEXT: Readonly<Record<ComparisonOperator, string>> = { '<': '<', '<=': '≤', '>': '>', '>=': '≥' }
const NEGATED: Readonly<Record<ComparisonOperator, ComparisonOperator>> = { '<': '>=', '<=': '>', '>': '<=', '>=': '<' }

/** A criterion as every display and card writes it now (criterionWords). */
export interface CriterionWords {
  /** "2/5", how many of the checks that apply are met; a comparing check alone, its comparison as it stands ("113 ≥ 27.8 kg/s"); "—" where none applies. */
  readonly text: string
  /** Those not yet met, and those not known, by their short labels; null where every check that applies is met. */
  readonly detail: string | null
  /** Whether every check that applies is met; null where none applies. */
  readonly met: boolean | null
  /** The numbers `text` shows, at the decimals it writes them; the unit of a comparison. */
  readonly numbers: ReadonlyArray<{ readonly value: number; readonly decimals: number }>
  readonly unit?: string
}

/**
 * A criterion in words, from its declared checks and its reading now: a comparing check that alone applies reads as
 * its comparison stands, a true statement either way ("113 ≥ 27.8 kg/s", "20 < 27.8 kg/s"); several read as how many
 * are met ("2/5"), with those not yet met named.
 */
export const criterionWords = (checks: ReadonlyArray<CriterionCheck>, observation: { readonly quality: Observation['quality']; readonly checks?: Readonly<NonNullable<Observation['checks']>> | undefined } | undefined): CriterionWords => {
  const applying = observation?.quality === 'not-applicable' ? [] : observation?.checks ?? []
  if (observation === undefined || applying.length === 0) return { text: observation === undefined ? '?' : '—', detail: null, met: null, numbers: [] }
  const named = (met: 'no' | 'unknown') => applying.filter(entry => entry.met === met).map(entry => checks[entry.check]?.shortLabel ?? checks[entry.check]?.label ?? `check ${entry.check + 1}`)
  const [failing, unknown] = [named('no'), named('unknown')]
  const detail = [...failing.length === 0 ? [] : [`not yet met: ${failing.join(', ')}`], ...unknown.length === 0 ? [] : [`not known: ${unknown.join(', ')}`]].join(' · ') || null
  const met = failing.length === 0 && unknown.length === 0
  const only = applying.length === 1 ? applying[0]! : undefined
  const compares = only === undefined ? undefined : checks[only.check]?.compares
  if (only !== undefined && compares !== undefined && only.measured !== undefined && only.met !== 'unknown') {
    const operator = only.met === 'yes' ? compares.operator : NEGATED[compares.operator]
    const measured = numberShown(only.measured, compares.unit, compares.quantity)
    // A limit reads as its plugin declares it (27.8 kg/s, 440 gpm), never rounded to its unit's step.
    const limit = { value: compares.value, decimals: Math.max(decimalsFor(compares.unit, compares.value, compares.quantity), Math.min(6, (String(compares.value).split('.')[1] ?? '').length)) }
    const symbol = unitSymbol(compares.unit)
    return {
      text: `${numberText(only.measured, compares.unit, compares.quantity)} ${OPERATOR_TEXT[operator]} ${limit.value.toFixed(limit.decimals)}${symbol === '' ? '' : ` ${symbol}`}`,
      detail: met ? null : 'not met', met, numbers: [measured, limit], unit: compares.unit,
    }
  }
  const count = applying.filter(entry => entry.met === 'yes').length
  return { text: `${count}/${applying.length}`, detail, met, numbers: [{ value: count, decimals: 0 }, { value: applying.length, decimals: 0 }] }
}
