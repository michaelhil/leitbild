// What the run says as variables: of each unit, each call and what each side found. A side is told of another only what its own units have found;
// that is the law's own rule of contacts, and the one thing here that is not a list of a role.
import type { Data, Named, Read, Variables } from '@leitbild/scenario'
import { type GeoJsonPoint, routeDistanceMeters } from '../../core/model/index.ts'
import { assignedTo } from '../../plugins/fieldwork/engine/coverage.ts'
import { arrivalInS, freeInS, legUnderWay } from '../../plugins/fieldwork/engine/estimates.ts'
import { motionOf, templateOf, unitTypeOf, type EngineState, type Leg, type TaskRecord, type UnitRecord } from '../../plugins/fieldwork/engine/model.ts'
import { legPosition, offWay, paceOf } from '../../plugins/fieldwork/engine/movement.ts'
import { planUndo } from '../../plugins/fieldwork/engine/plan-order.ts'
import { isMoving } from '../../plugins/fieldwork/engine/rules.ts'
import { capabilityOf } from '../../plugins/fieldwork/unit-capabilities.ts'
import { backs, brakes, headingOf } from './in-hand.ts'
import { arrivalsOf } from './plan-times.ts'
import { BY_THE_SCENARIO, nameOf, type Run } from './run.ts'
import { BLUE_LIGHTS, contactsPlace, CRUISING_HEIGHT, lastOf, pointOf } from './setup.ts'

const lonLat = ({ coordinates: [lon, lat] }: GeoJsonPoint): { readonly lon: number; readonly lat: number } => ({ lon, lat })
const seconds = (ms: number | undefined): number | null => (ms === undefined ? null : ms / 1_000)
const bearing = (a: readonly number[], b: readonly number[]): number => {
  const east = (b[0]! - a[0]!) * Math.cos(((a[1]! + b[1]!) / 2) * Math.PI / 180), north = b[1]! - a[1]!
  return +(((Math.atan2(east, north) * 180) / Math.PI + 360) % 360).toFixed(1)
}
/** How a unit is turned that goes no way now: as it went last, or as it was put before it was ever ordered (forms 5: counter-clockwise from north). */
export const facedBy = (read: Read, unit: string): number => { const here = read.component(unit), was = here?.variables.heading; return typeof was === 'number' ? was : (((-(here?.where?.turn ?? 0)) % 360) + 360) % 360 }
/** Over so many metres of its way it rises to its cruising height, and over as many it sinks from it. */
const RISES_OVER = 1_200
/** How far above the ground it is (forms 5). It rises with the way it went since it was told last, so that one that is sent elsewhere in the air
 *  goes on from the height it has; told to stand on its way, it stays at that; and once it is there it is on the ground. */
const heightOf = (run: Run, read: Read, unit: UnitRecord, point: GeoJsonPoint): { readonly up?: number } => {
  const cruises = run.said.get(unit.id)?.[CRUISING_HEIGHT]
  if (typeof cruises !== 'number') return {}
  if (!isMoving(unit)) return { up: 0 }
  const was = read.component(unit.id)?.variables.at as { readonly up?: number } | undefined, from = pointOf(was), { leg } = unit, motion = motionOf(run.law, unit.id)
  const rises = (was?.up ?? 0) + (from === undefined ? 0 : (routeDistanceMeters(from, point) / RISES_OVER) * cruises)
  const left = leg === undefined || offWay(unit, motion) ? Infinity : leg.distanceM * (1 - (leg.durationMs === 0 ? 1 : motion.progressMs / leg.durationMs))
  return { up: +Math.min(cruises, rises, (left / RISES_OVER) * cruises).toFixed(1) }
}
/** The line of a leg, once for as long as it is the same leg. */
const ways = new WeakMap<Leg, Data>()
const wayOf = (leg: Leg): Data => {
  const found = ways.get(leg) ?? { points: leg.geometry.coordinates.map(([lon, lat]) => ({ at: { lon: lon!, lat: lat! } })) }
  ways.set(leg, found)
  return found
}
/** The number under which a side knows a contact: the last part of the law's own name for it. */
export const numberOf = (track: string): number => Number(track.slice(track.lastIndexOf(':') + 1))

/** A side as whoever sees something of it is told it: its name and its colour, both as the scenario says them. */
const sideTold = (run: Run, side: string | undefined): { readonly side: string | null; readonly 'side colour': string | null } => {
  const said = side === undefined ? undefined : run.said.get(side)
  return { side: said === undefined ? null : String(said.label ?? lastOf(side!)), 'side colour': typeof said?.colour === 'string' ? said.colour : null }
}
/** Who ordered, as the law holds it: the full name of a role, or its own word. The name is told as a name, which the session leaves out for
 *  whoever may not see that role; so where the engine cannot see the role itself, the words beside it say no more than that. */
const whoOf = (by: string, read: Read, { law }: Run): { readonly by: string; readonly from: string | null } => {
  if (!by.startsWith('/')) return { by: by.replace('standing-order:', 'by itself: '), from: null }
  const role = read.component(by), unit = law.units.get(by.slice(0, by.lastIndexOf('/')))
  return { by: role === undefined ? 'from outside' : unit === undefined ? String(role.parameters.label ?? lastOf(by)) : `the crew of ${unit.label}`, from: by }
}
type Stop = { readonly id: string; readonly does: string; readonly to: string; readonly call?: string; readonly lon?: number; readonly lat?: number; readonly 'arrives at'?: number; readonly 'under way': boolean }
/** Its stops in order, each with the time at which it will be there, where that can be told. */
export const stopsTold = (run: Run, unit: UnitRecord): readonly Stop[] => {
  const { law } = run, arrivals = arrivalsOf(run, unit)
  return unit.orders.map(({ id, kind, target, state }, stop) => {
    const place = 'taskId' in target ? law.tasks.get(target.taskId) : 'siteId' in target ? law.units.get(target.siteId) : undefined
    const at = 'point' in target ? target.point : place?.type === 'task' ? place.point : 'siteId' in target && place !== undefined ? motionOf(law, place.id).point : undefined
    return { id, does: kind, to: 'trackId' in target ? `Contact ${numberOf(target.trackId)}` : place?.label ?? 'a point on the map', ...('taskId' in target ? { call: nameOf(run, target.taskId) } : {}), ...(at === undefined ? {} : lonLat(at)), ...(arrivals[stop] === undefined ? {} : { 'arrives at': Math.round(law.timeMs / 1_000 + arrivals[stop]) }), 'under way': state === 'active' }
  })
}
/** What it goes to now, for whoever drives it: while it brings something away the site that takes that, else the stop it is under way to. */
const goesTo = ({ law }: Run, { phase, siteId }: UnitRecord, stops: readonly Stop[]): Data => {
  const site = phase === 'transporting' && siteId !== undefined ? law.units.get(siteId) : undefined
  if (site !== undefined) return { to: site.label, ...lonLat(motionOf(law, site.id).point) }
  const stop = phase === 'mobilizing' || phase === 'en-route' ? stops.find(one => one['under way']) : undefined
  return stop?.lon === undefined || stop.lat === undefined ? null : { to: stop.to, lon: stop.lon, lat: stop.lat }
}
/** How it goes in the hands of its crew; nothing where it goes by itself, or was told to stand. */
const handOn = (run: Run, unit: UnitRecord) => (unit.byHand === true ? run.driven[unit.id] : undefined)
const ON_A_CALL: ReadonlySet<UnitRecord['phase']> = new Set(['en-route', 'on-task', 'transporting'])
/** The lamps that are lit: its head lamps from the moment it gets ready until it is back at its base, and its blue lights on a call. A unit
 *  that was put somewhere and was never told anything has not left yet. In the hands of its crew it is out, and its brake and reversing lamps
 *  are lit as they drive; of a unit that goes by itself the law does not work out how it brakes and turns. */
const lampsOf = (run: Run, unit: UnitRecord): readonly string[] => {
  const hand = handOn(run, unit), away = hand !== undefined || unit.phase === 'mobilizing' || isMoving(unit) || (!unit.atBase && unit.lastAction !== undefined && unit.phase !== 'destroyed')
  return [...(away ? ['head'] : []), ...(hand !== undefined && brakes(hand) ? ['brake'] : []), ...(hand !== undefined && backs(hand) ? ['reverse'] : []), ...(run.said.get(unit.id)?.[BLUE_LIGHTS] === true && ON_A_CALL.has(unit.phase) ? ['blue'] : [])]
}
/** Whether the law would take its last order back now. */
const canTakeBack = (law: EngineState, { id, lastCommand }: UnitRecord): boolean => lastCommand?.stepId !== undefined && lastCommand.undo !== true && planUndo(law, { kind: 'undo', unitId: id, commandId: lastCommand.id }, BY_THE_SCENARIO).ok
/** Seconds: a unit whose work takes half a day or more stays until its call is closed or it is ordered elsewhere, so no time is told when it is free. */
const STAYS = 43_200
const unitTold = (run: Run, read: Read, unit: UnitRecord, withWay: boolean): Named<Data> => {
  const { law } = run, motion = motionOf(law, unit.id), type = unitTypeOf(law.catalog, unit), { leg } = unit, now = law.timeMs / 1_000, does = { does: unit.phase, since: unit.phaseSinceMs / 1_000, alerts: unit.alerts.map(alert => alert.message), ...sideTold(run, unit.side) }
  if (capabilityOf(type, 'mobility') === undefined) return { ...does, received: { ...unit.received }, 'takes in': unit.accepting ?? null, condition: unit.integrity }
  const moves = isMoving(unit) && leg !== undefined && leg.durationMs > 0, on = leg !== undefined && !offWay(unit, motion) ? legPosition(leg, motion.progressMs).segmentIndex : undefined
  const hand = handOn(run, unit), heading = hand !== undefined ? headingOf(hand) : on === undefined ? facedBy(read, unit.id) : bearing(leg!.geometry.coordinates[on - 1]!, leg!.geometry.coordinates[on]!), arrives = legUnderWay(unit) ? arrivalInS(law, unit) : undefined, free = freeInS(law, unit)
  const stops = stopsTold(run, unit), last = unit.lastAction, who = last === undefined ? undefined : whoOf(last.by, read, run)
  return {
    ...does, at: { ...lonLat(motion.point), ...heightOf(run, read, unit, motion.point), turn: heading === 0 ? 0 : -heading }, condition: unit.integrity, load: { ...unit.load }, plan: { list: stops }, 'goes to': goesTo(run, unit, stops),
    call: unit.taskId === undefined ? null : nameOf(run, unit.taskId), site: unit.siteId ?? null, ...(withWay ? { way: leg === undefined ? null : wayOf(leg) } : {}),
    'goes at': hand !== undefined ? +hand.speed.toFixed(2) + 0 : unit.held === true ? 0 : moves ? +(leg.distanceM / (leg.durationMs / 1_000) * paceOf(unit, motion.impacts)).toFixed(2) : 0, heading, lamps: lampsOf(run, unit),
    'arrives at': arrives === undefined ? null : Math.round(now + arrives), 'free at': free === undefined || free >= STAYS ? null : Math.round(now + free), 'slowed by': motion.impacts[0]?.label ?? null,
    stopped: unit.held === true, 'by hand': unit.byHand === true, ...(hand === undefined ? { near: null } : {}), fires: unit.roe ?? null, 'fires at': unit.target === undefined ? null : numberOf(unit.target),
    'last order': last === undefined ? null : { by: who!.by, what: last.verb, time: last.atMs / 1_000, ...(last.cause === undefined ? {} : { why: last.cause }) }, 'ordered from': who?.from ?? null, 'can be taken back': canTakeBack(law, unit),
  }
}
const callTold = (run: Run, read: Read, call: TaskRecord): Named<Data> => {
  const { law } = run, { config } = law.catalog, kind = templateOf(law.catalog, call), sent = assignedTo(law.units.values(), call), there = sent.filter(unit => unit.phase === 'on-task'), asked = call.asked ?? []
  const questions = kind.questions ?? [], names = (all: readonly UnitRecord[]): string[] => all.map(unit => unit.id)
  return {
    does: call.closedAtMs !== undefined ? 'closed' : there.length > 0 ? 'units there' : sent.length > 0 ? 'units on the way' : 'waits', 'came in': call.createdAtMs / 1_000, 'reached at': seconds(call.arrivedAtMs?.[0]), 'closed at': seconds(call.closedAtMs),
    there: names(there), 'on the way': names(sent.filter(unit => unit.phase !== 'on-task')), waiting: { ...call.loads }, alerts: call.alerts.map(alert => alert.message),
    needs: config.needsHidden === true ? null : { list: call.coverage.requirements.map((need, i) => ({ what: kind.requires[i]!.label.other, count: need.count, sent: need.enRoute, there: need.onTask, done: need.completed })) },
    'told advice': call.advice === undefined ? null : kind.advice?.text ?? null, 'advice followed': call.advice?.followed ?? null,
    'would send': call.closedAtMs === undefined ? run.advised[call.id]?.tells ?? null : null,
    'may be asked': { list: questions.filter(({ id }) => !asked.some(one => one.question === id)).map(({ id, text }) => ({ id, text })) },
    asked: { list: asked.map(one => { const said = questions.find(({ id }) => id === one.question); return { text: said?.text ?? one.question, by: whoOf(one.by, read, run).by, time: one.askedAtMs / 1_000, ...(one.answeredAtMs === undefined ? {} : { answer: said?.answer ?? '' }) } }) },
    'asked from': asked.length === 0 ? null : whoOf(asked.at(-1)!.by, read, run).from, kind: config.incidentTypes?.find(type => type.id === call.incident?.type)?.label ?? null,
  }
}
/** What a side has found of others: where each contact was last seen, and once it is known what it is. No name of a unit is in it. */
const contactsOf = ({ combat, sides }: EngineState, run: Run, side: string): Data => ({
  list: [...combat.tracks.values()].filter(track => track.side === side && sides.includes(side)).map(track => {
    const seen = combat.sightings.get(track.id)!, { identity } = track, number = numberOf(track.id), of = sideTold(run, identity?.side)
    return { number, label: `Contact ${number}${of.side === null ? '' : ` · ${of.side}`}`, is: track.tier, ...lonLat(seen.point), 'seen at': seen.observedAtMs / 1_000, 'aimed at': track.fix,
      ...(identity === undefined ? {} : { what: identity.typeLabel, symbol: identity.icon, side: of.side, ...(of['side colour'] === null ? {} : { 'side colour': of['side colour'] }), ...(identity.rangeM === undefined ? {} : { range: identity.rangeM }) }) }
  }).sort((a, b) => a.number - b.number),
})

/** `was`: the run whose ways the components have already; a way that is the same is not told again. */
export const variablesOf = (run: Run, read: Read, was?: Run): Variables => {
  const { law } = run, told: { [name: string]: Named<Data> } = {}
  for (const unit of law.units.values()) told[unit.id] = unitTold(run, read, unit, was === undefined || was.law.units.get(unit.id)?.leg !== unit.leg)
  for (const call of law.tasks.values()) { const name = nameOf(run, call.id); if (run.said.has(name)) told[name] = callTold(run, read, call) }
  for (const side of law.sides) { const place = contactsPlace(read, side); if (place !== undefined) told[place] = { contacts: contactsOf(law, run, side) } }
  return told
}
