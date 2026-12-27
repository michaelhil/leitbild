// The cars a scenario sends itself: each drives off at its time, from place to place, and is gone soon after it has arrived. What a
// trip has done so far is in its variables, and nowhere else.
import { heading, type Traffic, type XY } from '@leitbild/street'
import type { Data, Named, ReadComponent } from '@leitbild/scenario'
import { pointOf } from './roads.ts'

/** m */
export const CAR_LENGTH = 4.5
/** s: how long a car stands where it arrived. */
const STANDS = 10
/** m before a place it only drives past at which it is sent on, before it brakes much. */
const PASSES = 25

type Place = { readonly to: XY; readonly waits: number }
export type Trip = {
  /** As the law names it. */
  readonly id: string
  readonly places: readonly Place[]
  /** Where it is put on the road, and which way: where it begins, or where it was when it left the law. */
  readonly from: XY; readonly leaves: number
  does: string; next: number; goesOnAt: number | undefined; why: string | undefined
}

export const tripOf = (id: string, { parameters, variables }: ReadComponent): Trip | string => {
  const { leave, from, to, via } = parameters, stops = ((via as { readonly list?: readonly Data[] } | null | undefined)?.list ?? []) as readonly (Data & { readonly waits?: number })[]
  const begins = pointOf(variables.at) ?? pointOf(from), all = [...stops, to].map(pointOf)
  if (begins === undefined || all.includes(undefined)) return 'A place on its way says no "lon" and "lat".'
  const places = all.map((point, k): Place => ({ to: point!, waits: k < stops.length ? stops[k]!.waits ?? 0 : STANDS }))
  return {
    id, places, from: begins, leaves: typeof leave === 'number' ? leave : 0, does: String(variables.does ?? 'waits'), next: Number(variables['next place'] ?? 0),
    goesOnAt: typeof variables['goes on at'] === 'number' ? variables['goes on at'] : undefined, why: typeof variables.why === 'string' ? variables.why : undefined,
  }
}
export const isGone = (trip: Trip): boolean => trip.does === 'arrived'
/** What a trip has done, as variables. */
export const doneBy = ({ does, next, goesOnAt, why }: Trip): Named<Data> => ({ does, 'next place': next, 'goes on at': goesOnAt ?? null, why: why ?? null })

const failed = (law: Traffic, trip: Trip, why: string): void => { law.remove(trip.id); trip.does = 'cannot drive', trip.why = why }
const send = (law: Traffic, trip: Trip, next: number): void => {
  const not = law.send(trip.id, trip.places[next]!.to)
  if (not !== undefined) return failed(law, trip, not)
  trip.does = 'drives', trip.next = next, trip.goesOnAt = undefined
}
/** Before a step of the law: whoever has to leave, does. */
export const tend = (law: Traffic, trips: Iterable<Trip>, time: number): void => {
  for (const trip of trips) {
    if (trip.does === 'cannot drive' || isGone(trip) || (trip.does === 'waits' && time < trip.leaves - 1e-6)) continue
    const car = law.car(trip.id)
    if (car === undefined) {
      const put = law.unit(trip.id, trip.from, { len: CAR_LENGTH }, heading(trip.from, trip.places[trip.next]!.to))
      if (typeof put === 'string') failed(law, trip, put)
      else if (trip.goesOnAt === undefined) send(law, trip, trip.next)
      continue
    }
    const { to, waits } = trip.places[trip.next]!, last = trip.next === trip.places.length - 1
    if (trip.goesOnAt !== undefined) {
      if (time < trip.goesOnAt - 1e-6) continue
      if (last) law.remove(trip.id), trip.does = 'arrived', trip.goesOnAt = undefined
      else send(law, trip, trip.next + 1)
    } else if (waits === 0 && !last && Math.hypot(car.x - to[0], car.y - to[1]) < PASSES) send(law, trip, trip.next + 1)
  }
}
/** After a step of the law: whoever has arrived stands for as long as its place says. */
export const arrive = (law: Traffic, trips: ReadonlyMap<string, Trip>, time: number): void => {
  for (const { what, car } of law.facts.splice(0)) {
    const trip = trips.get(car)
    if (what === 'arrived' && trip?.does === 'drives') trip.does = 'stands', trip.goesOnAt = +(time + trip.places[trip.next]!.waits).toFixed(1)
  }
}
