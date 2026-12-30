// What the law of dispatch holds while the session runs: its units, calls and contacts, held in step with the components. Nothing here is
// changed in place: each function gives the run as it is then, so a request that is refused, or only tried, leaves the run as it was.
import type { Data, EngineRequest, Named, Read } from '@leitbild/scenario'
import { type RouteImpact, routeDistanceMeters } from '../../core/model/index.ts'
import type { CombatState } from '../../plugins/fieldwork/engine/combat-model.ts'
import { commitIntent, setRouteImpacts } from '../../plugins/fieldwork/engine/engine.ts'
import { commandsEveryUnit, type EngineActor, type Intent } from '../../plugins/fieldwork/engine/intents.ts'
import { createCatalog, emptyEngineState, motionOf, type EngineState, type TaskRecord, type UnitMotion, type UnitRecord } from '../../plugins/fieldwork/engine/model.ts'
import { legEnd } from '../../plugins/fieldwork/engine/movement.ts'
import { isMoving } from '../../plugins/fieldwork/engine/rules.ts'
import { patch, sameValue } from '../../plugins/fieldwork/engine/values.ts'
import { roadWeatherImpact } from '../../plugins/fieldwork/interactions/road-weather.ts'
import { removeRecords } from '../../plugins/fieldwork/runtime/removal.ts'
import { capabilityOf } from '../../plugins/fieldwork/unit-capabilities.ts'
import { ARRIVES_WITHIN } from './arrives-within.ts'
import { drivenFor, type InHand, stands } from './in-hand.ts'
import { callsPlace, definitionOf, lastOf, LENGTH, setupOf, type Setup, TOP_SPEED, UNIT } from './setup.ts'

/** A call the law made itself when a unit was hit: the name it gets as a component, until it is there and after. */
type Made = Readonly<Record<string, string>>
export type Run = {
  readonly law: EngineState
  readonly made: Made
  /** The orders given so far: each has a number, so that the last one can be taken back. */
  readonly orders: number
  /** The components the run is in step with, by their full names, each with what it said. */
  readonly said: ReadonlyMap<string, Named<Data>>
  readonly moves: readonly string[]
  /** The sites that were opened or closed since: it holds until what "accepting" says of them is set to something else. */
  readonly arrivals: Readonly<Record<string, Arrivals>>
  /** What would be sent to each open call, by the law's own name for it, and under which `sign` it was worked out (advice.ts). */
  readonly advised: Readonly<Record<string, Advised>>
  /** The units in the hands of their crews: how each goes now. */
  readonly driven: Driven
  /** Of each unit with stops that wait, how long the way to each takes (plan-times.ts). It is not kept: it is asked for again. */
  readonly trips: Readonly<Record<string, Trips>>
}
/** The seconds to each stop from the one before it, at full speed; null where none are asked for or none could be told. `again`: from when on, in the
 *  time of the law, that is asked for once more. */
export type Trips = { readonly sign: string; readonly seconds: readonly (number | null)[]; readonly again?: number }
export type Driven = Readonly<Record<string, InHand>>
/** `said`: what "accepting" said when the site was told. `is`: what it was told. */
export type Arrivals = { readonly said: boolean; readonly is: boolean }
export type Advised = { readonly sign: string; readonly tells: Data }

export const EARLIER = 'This session was kept by an earlier version of the dispatch engine and cannot go on: start the scenario anew'
export const BY_THE_SCENARIO: EngineActor = { by: 'the scenario', commandable: commandsEveryUnit }
/** Why the law refuses, without its own code of why. */
export const whyOf = (reason: string): string => reason.replace(/^[a-z_]+: /, '')

export const nameOf = (run: Pick<Run, 'made'>, id: string): string => run.made[id] ?? id
export const idOf = (run: Pick<Run, 'made'>, name: string): string => Object.keys(run.made).find(id => run.made[id] === name) ?? name

/** A change that needs no way on a road. */
const settled = (law: EngineState, intent: Intent): EngineState => {
  const gave = commitIntent(law, intent, BY_THE_SCENARIO, [])
  if (!gave.ok) throw new Error(whyOf(gave.reason))
  return gave.state
}
const withUnit = (law: EngineState, unit: UnitRecord): EngineState => ({ ...law, units: new Map(law.units).set(unit.id, unit) })
const withCall = (law: EngineState, call: TaskRecord): EngineState => ({ ...law, tasks: new Map(law.tasks).set(call.id, call) })

const isKnown = (run: Run, read: Read): boolean => run.moves === read.moves && run.moves.every(name => run.said.get(name) === read.component(name)!.parameters) && run.said.get(read.engine) === read.component(read.engine)!.parameters
const saidNow = (read: Read): Run['said'] => new Map([read.engine, ...read.moves].map(name => [name, read.component(name)!.parameters]))

const units = (law: EngineState, setup: Setup, arrivals: Run['arrivals']): EngineState => {
  let next = law
  for (const said of setup.units) {
    const unit = next.units.get(said.name)
    if (unit === undefined) {
      next = settled(next, { kind: 'unit.create', id: said.name, type: said.type, at: said.at, label: said.label, values: { ...said.values }, ...(said.side === undefined ? {} : { side: said.side }), ...(said.base === undefined ? {} : { base: said.base }) })
    } else {
      if (unit.unitType !== said.type || unit.side !== said.side) throw new Error(`${said.name} stays as it was taken in: only its "label", its "base", whether it is "accepting" and what its definition added to a unit may change. Take it out, and take it in as it should be`)
      if (unit.label !== said.label || (said.base !== undefined && !sameValue(unit.base, said.base))) next = withUnit(next, patch(unit, { label: said.label, ...(said.base === undefined ? {} : { base: said.base }) }))
      if (!sameValue(unit.values, said.values)) next = settled(next, { kind: 'unit.adjust', unitId: said.name, values: { ...said.values }, reason: 'It was set.' })
    }
    const accepting = arrivals[said.name]?.is ?? said.accepting
    if (accepting !== undefined && next.units.get(said.name)!.accepting !== accepting) next = settled(next, { kind: 'site.set', siteId: said.name, accepting })
  }
  return next
}
const calls = (law: EngineState, setup: Setup, run: Pick<Run, 'made'>, was: Run['said'] | undefined, read: Read): EngineState => {
  let next = law
  for (const said of setup.calls) {
    const id = idOf(run, said.name), call = next.tasks.get(id)
    if (call === undefined) {
      next = settled(next, { kind: 'task.create', id, template: said.template, at: said.at, label: said.label, ...(said.side === undefined ? {} : { side: said.side }), ...(said.priority === undefined ? {} : { priority: said.priority }), ...(Object.keys(said.loads).length === 0 ? {} : { loads: { ...said.loads } }) })
      continue
    }
    const loadsWere = was?.get(said.name)?.loads
    if (was?.has(said.name) && !sameValue(loadsWere ?? {}, read.component(said.name)!.parameters.loads ?? {})) throw new Error(`Who waits at ${said.name} is said when it comes in. Take it out, and take it in as it should be`)
    const priority = said.priority ?? call.priority
    if (!law.catalog.priorityRank.has(priority)) throw new Error(`${said.name}: "${priority}" is none of the priorities of the dispatch`)
    if (call.label !== said.label || call.priority !== priority || call.template !== said.template) next = withCall(next, { ...call, label: said.label, priority, template: said.template })
  }
  return next
}

/** The run in step with the components as they are now, or why it cannot be. Where nothing was changed it is the run itself. */
export const inStep = (run: Run | undefined, read: Read): Run | string => {
  if (run !== undefined && isKnown(run, read)) return run
  try {
    const setup = setupOf(read)
    if (typeof setup === 'string') return setup
    const there = new Set([...setup.units, ...setup.calls].map(one => one.name)), made = run?.made ?? {}
    let law = run?.law ?? emptyEngineState({ config: setup.config, sides: setup.sides, timeMs: Math.round(read.computedTo * 1_000) })
    const gone = [...law.units.keys(), ...law.tasks.keys()].filter(id => !there.has(nameOf({ made }, id)) && (made[id] === undefined || run?.said.has(made[id])))
    if (gone.length > 0) law = removeRecords(law, new Set(gone)).state
    law = { ...law, catalog: createCatalog(setup.config), sides: setup.sides }
    const arrivals = Object.fromEntries(Object.entries(run?.arrivals ?? {}).filter(([name, { said }]) => setup.units.some(unit => unit.name === name && unit.accepting === said)))
    law = calls(units(law, setup, arrivals), setup, { made }, run?.said, read)
    return { law, made: Object.fromEntries(Object.entries(made).filter(([id]) => !gone.includes(id))), orders: run?.orders ?? 0, said: saidNow(read), moves: read.moves, arrivals, advised: run?.advised ?? {}, driven: run?.driven ?? {}, trips: run?.trips ?? {} }
  } catch (fault) { return (fault as Error).message }
}

/** Each road unit drives as the ground and the sight at its own weather probe allow: one it contains, or is connected with. */
export const inTheWeather = (law: EngineState, read: Read): EngineState => {
  let next = law
  for (const [id, unit] of law.units) {
    if (capabilityOf(law.catalog.types.get(unit.unitType)!, 'mobility')?.['mobility-mode'] !== 'road') continue
    const here = read.component(id)!, probe = [...here.contains, ...here.connected].map(name => read.component(name)).find(one => one?.ofs.includes('weather/probe'))
    if (probe === undefined) continue
    const is = (name: string, other: number): number => { const x = probe.variables[name]; return typeof x === 'number' ? x : other }
    const impact = roadWeatherImpact({ state: { atmosphere: { visibilityM: is('visibility', 100_000) }, surface: { wetness: is('wetness', 0), ice: is('ice', 0), snow: is('snow', 0) } }, quality: { validAt: new Date(0).toISOString() } })
    const impacts: RouteImpact[] = impact === undefined ? [] : [impact]
    if (!sameValue(motionOf(next, id).impacts, impacts)) next = setRouteImpacts(next, id, impacts)
  }
  return next
}

/** The calls the law made itself and that are no components yet: the name each gets, and what is requested so that it is one. */
export const takenIn = (run: Run, read: Read): { readonly run: Run; readonly requests: readonly EngineRequest[] } => {
  const fresh = [...run.law.tasks.values()].filter(call => !run.said.has(call.id) && run.made[call.id] === undefined), role = read.component(read.engine)!.parameters.role as string
  if (fresh.length === 0) return { run, requests: [] }
  const made: Record<string, string> = { ...run.made }, requests: EngineRequest[] = read.roles.includes(role) ? [] : [{ component: role, action: 'take' }]
  for (const call of fresh) {
    const place = callsPlace(read, call.side)!, [unit = '', number = '1'] = call.id.split(':loss-'), name = `${lastOf(unit)} hit ${number}`, [lon, lat] = call.point.coordinates
    made[call.id] = `${place}/${name}`
    requests.push({ from: role, component: place, action: 'take in', with: { name, of: definitionOf(call.template), at: { lon, lat }, parameters: { label: call.label, priority: call.priority, loads: { ...call.loads } } } })
  }
  return { run: { ...run, made }, requests }
}

/** These units with nobody's hand on their levers: each rolls out and stands, until somebody steers it again or it goes on by itself. */
export const withNoHand = (driven: Driven, units: readonly string[]): Driven =>
  Object.fromEntries(Object.entries(driven).map(([name, hand]) => [name, units.includes(name) ? { ...hand, wheel: 0, go: 0 } : hand]))
/** The units in the hands of their crews, so many seconds later. Whoever is in them no more is not among them. */
export const drivenOn = (law: EngineState, driven: Driven, seconds: number, read: Read): Pick<Run, 'law' | 'driven'> => {
  const still: Record<string, InHand> = {}, motion = new Map(law.motion), all = new Map(law.units)
  for (const [name, was] of Object.entries(driven)) {
    const unit = all.get(name)
    if (unit?.byHand !== true) continue
    const said = read.component(name)!.parameters, here = motionOf(law, name), { hand, point } = drivenFor(was, here.point, seconds, { length: Number(said[LENGTH]), top: Number(said[TOP_SPEED]) })
    still[name] = hand
    if (point === here.point) continue
    motion.set(name, { ...here, point })
    // Driven away, it is no longer at its base.
    if (unit.atBase) all.set(name, patch(unit, { atBase: false }))
  }
  return { law: { ...law, motion, units: all }, driven: still }
}

/** The law with each unit that its crew brought where it was sent and that stands there now: its way ends where it stands, so it arrives at once. It is
 *  there near where its own way would have ended, or near the call or the site, or as near those as its way would have brought it. */
export const broughtThere = (law: EngineState, driven: Driven, read: Read): EngineState => {
  let next = law
  for (const [name, hand] of Object.entries(driven)) {
    const unit = law.units.get(name)
    if (unit?.byHand !== true || unit.leg === undefined || !isMoving(unit) || !stands(hand)) continue
    const { point } = motionOf(law, name), end = legEnd(unit.leg), near = Math.max(ARRIVES_WITHIN, Number(read.component(name)!.parameters[LENGTH]))
    const place = unit.phase === 'transporting' ? motionOf(law, unit.siteId!).point : unit.phase === 'returning' || unit.taskId === undefined ? end : law.tasks.get(unit.taskId)!.point
    if (routeDistanceMeters(point, end) > near && routeDistanceMeters(point, place) > Math.max(near, routeDistanceMeters(end, place))) continue
    next = withUnit(next, patch(unit, { held: undefined, byHand: undefined, leg: { ...unit.leg, geometry: { type: 'LineString', coordinates: [[...point.coordinates], [...point.coordinates]] }, durationMs: 0, distanceM: 0 } }))
    const { speedMps: _, ...stood } = motionOf(law, name)
    next = { ...next, motion: new Map(next.motion).set(name, { ...stood, progressMs: 0 }) }
  }
  return next
}

type Left = {
  readonly time: number; readonly orders: number; readonly made: Made; readonly arrivals: Run['arrivals']; readonly advised: Run['advised']; readonly driven?: Driven; readonly units: readonly UnitRecord[]; readonly calls: readonly TaskRecord[]; readonly motion: readonly (readonly [string, UnitMotion])[]
  readonly combat: { readonly [part in Exclude<keyof CombatState, 'cycleMs'>]: readonly (readonly [string, unknown])[] } & { readonly cycleMs?: number }
}
/** The run as data, for the variable that only this engine reads. */
export const leftOf = ({ law, made, orders, arrivals, advised, driven }: Run): Data => JSON.parse(JSON.stringify({
  time: law.timeMs, orders, made, arrivals, advised, driven, units: [...law.units.values()], calls: [...law.tasks.values()], motion: [...law.motion],
  combat: { ...(law.combat.cycleMs === undefined ? {} : { cycleMs: law.combat.cycleMs }), tracks: [...law.combat.tracks], sightings: [...law.combat.sightings], units: [...law.combat.units], serials: [...law.combat.serials] },
} satisfies Left)) as Data

/** The run that was kept, with the components as they are now. Whoever steered a unit has no hand on it any more. */
export const goesOn = (kept: Data, read: Read): Run | string => {
  const left = kept as unknown as Left, setup = setupOf(read)
  if (typeof setup === 'string') return setup
  if (left.driven === undefined) return EARLIER
  if (Math.abs(left.time - read.computedTo * 1_000) > 1) return 'what was kept of its units is of another time than the session'
  try {
    const { cycleMs, ...combat } = left.combat, law: EngineState = {
      ...emptyEngineState({ config: setup.config, sides: setup.sides, timeMs: left.time }), units: new Map(left.units.map(one => [one.id, one])), tasks: new Map(left.calls.map(one => [one.id, one])), motion: new Map(left.motion),
      combat: { ...(cycleMs === undefined ? {} : { cycleMs }), tracks: new Map(combat.tracks), sightings: new Map(combat.sightings), units: new Map(combat.units), serials: new Map(combat.serials) } as CombatState,
    }
    // Not in step yet with anything: what was changed since it was kept is laid over it at once.
    return inStep({ law, made: left.made, orders: left.orders, said: saidNow(read), moves: [], arrivals: left.arrivals, advised: left.advised, driven: withNoHand(left.driven, Object.keys(left.driven)), trips: {} }, read)
  } catch (fault) { return (fault as Error).message }
}
/** The run after a site was told whether it takes in. */
export const toldToTakeIn = (run: Run, site: string, is: boolean, read: Read): Run => ({ ...run, arrivals: { ...run.arrivals, [site]: { said: read.component(site)!.parameters.accepting !== false, is } } })
export const isUnit = (read: Read, name: string): boolean => read.component(name)?.ofs.includes(UNIT) === true

/** Advice that has come is told as a variable at once, so it has been shown: the law counts from then whether it was followed. */
export const shown = (law: EngineState): EngineState =>
  [...law.tasks.values()].reduce((next, { id, closedAtMs, advice }) => (closedAtMs === undefined && advice !== undefined && advice.shownAtMs === undefined ? settled(next, { kind: 'advice.shown', taskId: id }) : next), law)
