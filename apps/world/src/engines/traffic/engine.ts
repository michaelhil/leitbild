// The traffic: the engine that moves vehicles on roads. The law is the street package's; this file tells it which components there
// are, steps it, and gives where they are as variables. The law's own cars come and go, and with each the engine takes a component in
// or out. How the law stands is held in here while the engine runs, and given whole before a session keeps or rests. The roads are those of
// its area and, square by square, of wherever a vehicle comes; which squares came, and in which order, is kept with the law.
import { type Car, SIGNALS, TICK, traffic, type Traffic } from '@leitbild/street'
import type { CarriedOut, Computed, Data, EngineCode, Named, Read, ReadComponent, Refusal, Requested, Use } from '@leitbild/scenario'
import { areaOf, northAt, placeOf, pointOf, roadsFor, type Square } from './roads.ts'
import { arrive, CAR_LENGTH, doneBy, isGone, tend, type Trip, tripOf } from './trips.ts'

/** The law's own cars: so many on each kilometre of a small road, more on a bigger one, and never more than so many together. */
const LEVELS: Named<{ readonly perKm: number; readonly most: number }> = { light: { perKm: 1, most: 60 }, normal: { perKm: 2, most: 120 }, busy: { perKm: 4, most: 200 } }
const CAR = 'traffic/car', TRIP = 'traffic/trip', VEHICLE = 'traffic/vehicle', OWN = /^car-\d+$/
/** m/s: slower than this it stands. */
const STANDS = 0.05
/** m: the roads of the squares this near a vehicle are known before it drives on. */
const AHEAD = 500

/** The lamps the law has lit, by name: it gives a bit for each of SIGNALS. That the indicators blink is the view's. */
const lampsIn = (signals: number): readonly string[] => SIGNALS.filter((_, bit) => (signals & (1 << bit)) !== 0)

const no = (why: string, instead?: string): Refusal => ({ done: false, why, ...(instead === undefined ? {} : { instead }) })
/** How many steps of the law lie before a time. Counted from 0, so that nothing is left over between two computings. */
const stepsAt = (time: number): number => Math.floor(time / TICK + 1e-6)
const numberOr = (x: Data | undefined, other: number): number => (typeof x === 'number' ? x : other)
/** What the engine reads of itself once, when it starts. */
const saidOf = ({ level, area, seed }: Named<Data>): string => JSON.stringify([level, area, seed])
const ordered = (x: Named<Data>): { readonly steer: number; readonly go: number } => ({ steer: numberOr(x['ordered wheel'], 0), go: numberOr(x['ordered go'], 0) })
const isSteered = (cab: boolean, x: Named<Data>): boolean => cab && typeof x['ordered wheel'] === 'number'
/** The vehicles whose "steer" was held open and has ended (105): the hand is gone, or the way to it was lost. What it ordered goes to rest, unless
 *  something else was ordered since. One that nobody held open is not told here, and holds until another order. */
const letGo = (read: Read): ReadonlySet<string> => new Set(read.requested.flatMap(({ component, action, done, with: sent }) => {
  const now = action === 'steer' && done ? read.component(component)?.variables : undefined
  return now === undefined || typeof now['ordered wheel'] !== 'number' || (sent.wheel ?? now['ordered wheel']) !== now['ordered wheel'] || (sent.go ?? now['ordered go']) !== now['ordered go'] ? [] : [component]
}))
const NOTHING_ORDERED = { 'ordered wheel': 0, 'ordered go': 0 }
const NOT_ORDERED = { 'ordered wheel': null, 'ordered go': null }

export const engine: EngineCode = async started => {
  const own = started.component(started.engine)!, said = saidOf(own.parameters), area = areaOf(own.parameters.area), up = northAt(area.middle)
  const { perKm, most } = LEVELS[String(own.parameters.level)]!, kept = own.variables.drive as { readonly said: string; readonly law: Data; readonly squares?: readonly Square[] } | null | undefined
  if (kept && (kept.said !== said || !Array.isArray(kept.squares))) return no('What was kept of its cars is of another level, area or seed than it has.', 'Set "drive" to null: its own cars then begin anew.')
  const placeNow = (here: ReadComponent): readonly [number, number] | undefined => pointOf((here.variables.at ?? here.where) as Data | undefined)
  const put = started.moves.flatMap(name => { const here = started.component(name)!, point = here.ofs.includes(VEHICLE) ? placeNow(here) : undefined; return point ? [point] : [] })
  const known = await roadsFor(started.files, area, started.file, kept?.squares, put, AHEAD)
  const lawOn = (stood: string | undefined): Traffic => {
    const on = traffic({ roads: known.net.roads, net: known.net, ...(known.isShared ? {} : { own: true }), seed: String(own.parameters.seed), cars: 0, perKm, most, ...(stood === undefined ? {} : { kept: stood }) })
    on.wake([{ x: area.middle[0], y: area.middle[1], r: area.radius, sight: 0 }])
    return on
  }
  let law: Traffic, began = false
  try { law = lawOn(kept ? JSON.stringify(kept.law) : undefined) } catch (failure) { known.letGo(); throw failure }

  const inside = `${started.engine}/`, isInside = (name: string): boolean => name.startsWith(inside)
  /** As the law names a component: its own cars are car0, car1 and so on, and any other name begins with a sign no name of its own has. */
  const idOf = (name: string): string => { const last = name.slice(inside.length); return !isInside(name) ? name : OWN.test(last) ? last.replace('-', '') : `:${last}` }
  const cabTaken = (here: ReadComponent, read: Read): boolean => here.contains.some(inner => read.component(inner)?.taken === true)
  /** Its own cars, by their names. What they are of is not read again at each step: it took them in itself, `unfit` holds everybody else off
   *  them, and in a worker each component that is read is waited for. */
  let ours: ReadonlySet<string> = new Set()
  // Started again beside a session that went on, what was kept is of a while ago. Whoever the session has elsewhere since is put there anew.
  if (kept) for (const name of started.moves) {
    const car = law.car(idOf(name)), at = car?.unit ? pointOf(started.component(name)!.variables.at as Data | undefined) : undefined
    if (at !== undefined && Math.hypot(at[0] - car!.x, at[1] - car!.y) > 1) law.remove(car!.id)
  }
  const isOf = (read: Read, definition: string): string[] => read.moves.filter(name => (ours.has(name) ? definition === CAR : read.component(name)!.ofs.includes(definition)))
  /** Where it is, and on which road of the edition and how far along it: a view that draws the same edition lays it on that road. */
  const placed = (car: Car): Named<Data> => {
    const { id, x, y, h, v, free } = car
    const road = law.where(id)
    return { ...placeOf(x, y, h, up), speed: +(free?.v ?? v).toFixed(2), on: road?.road ?? null, along: road === undefined ? null : +road.along.toFixed(1), lamps: lampsIn(law.signals(car)) }
  }
  /** Null: not set. Otherwise it would stand where it last was. */
  const nowhere = { at: null, heading: null, speed: null, on: null, along: null, lamps: null }

  /** What does not fit is refused when it is changed. When the engine starts it is told by the component instead, and all others drive. */
  const unfit = (read: Read): Refusal | undefined => {
    if (saidOf(read.component(read.engine)!.parameters) !== said) return no('Its level, its area and its seed are read when it starts.', 'Take the engine out, and take it in again with what you want.')
    const cars = new Set(read.moves.filter(name => read.component(name)!.ofs.includes(CAR)))
    // What only this engine takes in and out it refuses by itself: a definition says what may be taken in, and not by whom (28, 36).
    for (const car of law.cars) if (!car.unit && !cars.has(`${inside}${car.id.replace('car', 'car-')}`)) return no(`The car ${car.id.replace('car', 'car-')} comes and goes with the traffic, and only the engine takes it out.`, 'Take the engine in with a lower level.')
    for (const name of read.moves) {
      const here = read.component(name)!
      if (cars.has(name) ? law.car(idOf(name)) === undefined : isInside(name) && OWN.test(name.slice(inside.length))) return no(`${name} has a name, or is of a definition, that is for the cars this engine takes in itself.`, `Take in a ${VEHICLE} or a ${TRIP}, by another name.`)
      if (cars.has(name) || law.car(idOf(name)) !== undefined) continue
      const from = here.ofs.includes(TRIP) ? tripOf(idOf(name), here) : pointOf(here.where as Data | undefined) ?? 'It says no "lon" and "lat" where it is put.'
      if (typeof from === 'string') return no(`${name}: ${from}`)
      if (law.router.near('places' in from ? from.from : from, 500).length === 0) return no(`${name}: there is no road within 500 metres of where it is put.`)
    }
    return undefined
  }
  /** A vehicle on the road, driven by itself or from its cab. Why not, where it cannot be. */
  const drive = (name: string, here: ReadComponent, taken: boolean): string | undefined => {
    const id = idOf(name)
    if (law.car(id) === undefined) {
      const at = (here.variables.at ?? here.where) as Data | undefined, point = pointOf(at), turn = (at as { readonly turn?: number } | undefined)?.turn
      const put = point === undefined ? 'It says no "lon" and "lat" where it is put.' : law.unit(id, point, { len: numberOr(here.parameters.length, CAR_LENGTH) }, turn === undefined ? undefined : up + turn * Math.PI / 180)
      if (typeof put === 'string') return put
    }
    // By itself it drives as the road allows. Steered it is told no speed: with nothing ordered it rolls out and stands.
    const steered = isSteered(taken, here.variables)
    if (steered !== (law.car(id)!.set === undefined)) law.speed(id, steered ? undefined : 'road')
    return law.levers(id, steered ? ordered(here.variables) : undefined)
  }
  const vehicleNow = (name: string, here: ReadComponent, taken: boolean, not: string | undefined): Named<Data> => {
    const car = law.car(idOf(name)), steered = isSteered(taken, here.variables)
    if (car === undefined) return { ...nowhere, does: 'cannot drive', why: not ?? null, ...NOT_ORDERED }
    const stands = Math.abs(car.v) < STANDS, why = car.blocked ?? (stands && car.free && !steered ? 'It is off the road, and finds no lane near enough to come back to by itself.' : null)
    return { ...placed(car), does: steered ? 'steered' : stands ? 'stands' : 'drives', why, ...(steered ? { 'ordered wheel': here.variables['ordered wheel']!, 'ordered go': here.variables['ordered go'] ?? 0 } : NOT_ORDERED) }
  }

  /** Where a vehicle is: on the road, or where it is put. */
  const pointNow = (name: string, here: ReadComponent): readonly [number, number] | undefined => { const car = law.car(idOf(name)); return car ? [car.x, car.y] : placeNow(here) }
  /** The roads near every vehicle, before anything is asked of the law: a vehicle that leaves the area finds roads there, and one put far from it too. */
  const compute = async (to: number, read: Read): Promise<Computed | Refusal> => {
    const missing = known.missing(isOf(read, VEHICLE).flatMap(name => { const point = pointNow(name, read.component(name)!); return point ? [point] : [] }), AHEAD)
    if (missing.length > 0) {
      // More roads are this session's alone, and the net it shared stays as it is.
      if (known.isShared) { const stood = law.kept(); await known.makeOwn(); law = lawOn(stood) }
      for (const parcel of await known.take(missing)) law.fill(parcel)
    }
    return computeNow(to, read)
  }
  const computeNow = (to: number, read: Read): Computed | Refusal => {
    // What was kept is read, and not carried on: a look at the engine stays short.
    const itself = (cars: number): Named<Named<Data>> => ({ [read.engine]: { cars, drive: null } })
    const rests = letGo(read)
    if (to === read.computedTo) return (began ? unfit(read) : undefined) ?? { variables: Object.fromEntries([...rests].map(name => [name, NOTHING_ORDERED])) }
    began = true
    const from = stepsAt(read.computedTo), until = stepsAt(to), cars = isOf(read, CAR), vehicles = isOf(read, VEHICLE).map(name => { const here = read.component(name)!; return [name, rests.has(name) ? { ...here, variables: { ...here.variables, ...NOTHING_ORDERED } } : here] as const })
    const trips = new Map<string, Trip>(), tripNames = new Map<string, string>(), variables: { [name: string]: Named<Data> } = {}
    for (const name of isOf(read, TRIP)) {
      const trip = tripOf(idOf(name), read.component(name)!)
      if (typeof trip === 'string') variables[name] = { does: 'cannot drive', why: trip }
      else trips.set(trip.id, trip), tripNames.set(trip.id, name)
    }
    const units = new Set([...trips.keys(), ...vehicles.map(([name]) => idOf(name))])
    for (const car of [...law.cars]) if (car.unit && !units.has(car.id)) law.remove(car.id)
    const driven = vehicles.map(([name, here]) => { const taken = cabTaken(here, read); return { name, here, taken, not: drive(name, here, taken) } })
    for (let step = from; step < until; step++) {
      tend(law, trips.values(), step * TICK)
      law.step()
      arrive(law, trips, (step + 1) * TICK)
    }
    for (const { name, here, taken, not } of driven) variables[name] = vehicleNow(name, here, taken, not)
    for (const [id, trip] of trips) { const car = law.car(id); variables[tripNames.get(id)!] = { ...doneBy(trip), ...(car ? placed(car) : nowhere) } }
    // The law's own cars: a component comes with each that came, and goes with each that went.
    const takesIn: { [name: string]: Use } = {}, there = new Set(cars), now = new Set<string>()
    for (const car of law.cars) if (!car.unit) {
      const name = car.id.replace('car', 'car-')
      now.add(inside + name)
      if (there.delete(inside + name)) variables[inside + name] = placed(car)
      else takesIn[name] = { of: CAR, variables: placed(car) }
    }
    ours = now
    const gone = [...trips].flatMap(([id, trip]) => (isGone(trip) && isInside(tripNames.get(id)!) ? [tripNames.get(id)!] : []))
    return { variables: { ...variables, ...itself(now.size) }, takesIn, takesOut: [...there, ...gone] }
  }

  const carryOut = ({ component, action, from, with: sent }: Requested, read: Read): CarriedOut | Refusal => {
    const here = read.component(component)!
    if (action !== 'steer') return no(`This engine does not carry out "${action}".`)
    if (!here.contains.includes(from ?? '')) return no('It is steered from its cab only.', `Take the role ${here.contains[0] ?? 'of a cab in it'} and request it from there.`)
    if (law.car(idOf(component)) === undefined) return no('It is not on the road.', 'Look at it: "why" says what keeps it, or it comes as soon as time passes.')
    if (sent.wheel === undefined && sent.go === undefined) return no('Neither "wheel" nor "go" was sent.', 'Send one or both.')
    const was = ordered(here.variables), wheel = numberOr(sent.wheel, was.steer), go = numberOr(sent.go, was.go)
    return {
      done: true, variables: { [component]: { 'ordered wheel': wheel, 'ordered go': go, does: 'steered' } },
      told: wheel === 0 && go === 0 ? 'It rolls out and stands, and stays yours to steer.' : 'It is steered as you order until you order otherwise. The others on the road see it, and nothing but you keeps it on the road.',
    }
  }
  return { compute, carryOut, end: known.letGo, carries: read => ({ [read.engine]: { drive: { said, law: JSON.parse(law.kept()) as Data, squares: known.since.map(([i, j]) => [i, j]) } } }) }
}
