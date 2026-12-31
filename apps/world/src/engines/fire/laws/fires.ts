// One fire of a scene with the units at its call: what is kept of it, changed by plain functions. The runtime (runtime.ts) lights fires,
// hears of units and steps the seconds; here stands what each of those does to a fire. Seconds are whole seconds of the scene.
import type { Ignite } from './capabilities.ts'
import { curveOf, thingOf, type Curve } from './law/classes.ts'
import { litFire, second, withTank, type Fire, type FireEvent } from './law/fire.ts'
import { isOver } from './law/burning.ts'
import { fireObjectId, NOTHING, type BurningFire, type Crew } from './model.ts'
import { saysOver, seenOf, SEEN_NOTHING } from './report.ts'
import { unitKindOf, type HeardUnit } from './units.ts'

/** s between two reports of a fire while a unit stands at its call. */
export const REPORT_EVERY_S = 60

const CURVE_WORDS = ['growth', 'peakKW', 'energyMJ'] as const satisfies ReadonlyArray<keyof Curve>

/**
 * The fire an order to light one makes, at this second: what is not given of its growth, peak and energy is drawn once by the seed and
 * the fire's name. One that has burnt already is stepped through those seconds with no water at it. Where nothing burns there is
 * nothing to step: it is over from the start, and only waits to be reported. Thrown in words when no thing of its kind burns so.
 */
export const lighted = (ignite: Ignite, seed: string, litS: number): BurningFire => {
  const burningForS = ignite.burningForS ?? 0, of = { call: ignite.call, at: [ignite.at[0], ignite.at[1]] as [number, number], burningForS, litS, crews: {} }
  if (ignite.kind === NOTHING) {
    const given = [...CURVE_WORDS, 'burningForS', 'hydrantLPerMin'] as const, said = given.filter(word => ignite[word] !== undefined)
    if (said.length > 0) throw new Error(`nothing burns at a false alarm, so it has no ${said.join(', ')}`)
    const none = litFire()
    return { ...of, kind: NOTHING, curve: { growth: 0, peakKW: 0, energyMJ: 0 }, drawn: [], fire: { ...none, burning: { ...none.burning, stage: 'out', burntMJ: 0 } } }
  }
  const given: Partial<Curve> = Object.fromEntries(CURVE_WORDS.flatMap(word => ignite[word] === undefined ? [] : [[word, ignite[word]]]))
  const curve = curveOf(ignite.kind, seed, fireObjectId(ignite.call), given)
  const thing = thingOf(ignite.kind, curve)
  let fire = litFire()
  for (let s = litS - burningForS + 1; s <= litS; s++) fire = second(thing, fire, s, { wantedLPerS: 0, hydrantLPerS: 0 }).fire
  if (isOver(fire.burning.stage)) throw new Error(`a ${ignite.kind} that has burnt for ${burningForS} s has burnt out: burningForS must be less`)
  return {
    ...of, kind: ignite.kind, curve, drawn: CURVE_WORDS.filter(word => ignite[word] === undefined),
    ...(ignite.hydrantLPerMin === undefined ? {} : { hydrantLPerMin: ignite.hydrantLPerMin }), fire,
  }
}

/** The second from which a unit's water is at the fire; none: its kind brings no water. */
const readyS = (crew: Crew): number | undefined => { const kind = unitKindOf(crew.unitType); return kind === undefined ? undefined : crew.arrivedS + kind.setUpS }

/** The units that stand at a fire's call at this second, the one that came first first. */
export const standingAt = (fire: BurningFire, s: number): ReadonlyArray<readonly [string, Crew]> =>
  Object.entries(fire.crews).filter(([, crew]) => crew.arrivedS <= s && (crew.leftS === undefined || crew.leftS > s)).sort(([a, x], [b, y]) => x.arrivedS - y.arrivedS || (a < b ? -1 : 1))

export interface Heard {
  readonly fire: BurningFire
  /** s of water already stepped that this word would have changed, had it come in time; 0: it came in time. */
  readonly lateS: number
}

/**
 * A fire after a unit was heard of: it stands at the fire's call since `sinceS`, or it does not (any more). `atS` is the second the fire
 * has been stepped to. A unit that stood at the call before it burnt begins to set up when the fire is lit; a tank is counted once,
 * however often its unit comes back.
 */
export const withUnit = (fire: BurningFire, unit: HeardUnit, sinceS: number, atS: number): Heard => {
  const crew = fire.crews[unit.id]
  if (unit.call === fire.call) {
    const arrivedS = Math.max(sinceS, fire.litS)
    if (crew !== undefined && crew.leftS === undefined && crew.arrivedS === arrivedS && crew.unitType === unit.unitType)
      return { fire: crew.label === unit.label ? fire : { ...fire, crews: { ...fire.crews, [unit.id]: { ...crew, label: unit.label } } }, lateS: 0 }
    const now: Crew = { unitType: unit.unitType, label: unit.label, arrivedS, tank: crew?.tank ?? false }, from = readyS(now)
    return { fire: { ...fire, crews: { ...fire.crews, [unit.id]: now } }, lateS: from === undefined ? 0 : Math.max(0, atS - from) }
  }
  return crew === undefined || crew.leftS !== undefined ? { fire, lateS: 0 } : withoutUnit(fire, unit.id, sinceS, atS)
}

/** A fire after a unit at its call went, at `leftS`. */
export const withoutUnit = (fire: BurningFire, unitId: string, leftS: number, atS: number): Heard => {
  const crew = fire.crews[unitId]
  if (crew === undefined || crew.leftS !== undefined) return { fire, lateS: 0 }
  const gone: Crew = { ...crew, leftS: Math.max(leftS, crew.arrivedS) }, from = readyS(crew)
  return { fire: { ...fire, crews: { ...fire.crews, [unitId]: gone } }, lateS: from === undefined ? 0 : Math.max(0, atS - Math.max(gone.leftS!, from)) }
}

/** The law's fire in what is kept. */
const lawFire = ({ burning, water: { firstOnS, ...water } }: BurningFire['fire']): Fire => ({ burning, water: { ...water, ...(firstOnS === undefined ? {} : { firstOnS }) } })

export interface Stepped { readonly fire: BurningFire; readonly usedL: number; readonly happened: ReadonlyArray<FireEvent> }

/**
 * The second that ends at `s`. The units that stood at the call when it began, and were set up by then, give their water: each one's
 * tank joins the water at the fire once, and its hoses take what they take.
 */
export const stepped = (fire: BurningFire, s: number): Stepped => {
  if (fire.kind === NOTHING) return { fire, usedL: 0, happened: [] }
  let law = lawFire(fire.fire), crews = fire.crews, wantedLPerS = 0
  for (const [id, crew] of standingAt(fire, s - 1)) {
    const kind = unitKindOf(crew.unitType)
    if (kind === undefined || crew.arrivedS + kind.setUpS > s - 1) continue
    if (!crew.tank) { law = withTank(law, kind.tankL); crews = { ...crews, [id]: { ...crew, tank: true } } }
    wantedLPerS += kind.hoses * kind.lPerMinPerHose / 60
  }
  const { fire: next, usedL, happened } = second(thingOf(fire.kind, fire.curve), law, s, { wantedLPerS, hydrantLPerS: (fire.hydrantLPerMin ?? 0) / 60 })
  return { fire: { ...fire, fire: next, crews }, usedL, happened }
}

/**
 * A fire after the report that is due at `s`, if one is: a unit stands at its call, and nothing has been reported yet or the last
 * report is REPORT_EVERY_S old. The unit that came first reports. Nothing more is reported of a fire once a report said it is over.
 */
export const reported = (fire: BurningFire, s: number): BurningFire => {
  const [first] = standingAt(fire, s)
  if (first === undefined || (fire.report !== undefined && (saysOver(fire.report.stage) || s - fire.report.atS < REPORT_EVERY_S))) return fire
  return { ...fire, report: { ...(fire.kind === NOTHING ? SEEN_NOTHING : seenOf(fire.fire.burning)), by: first[1].label, atS: s } }
}
