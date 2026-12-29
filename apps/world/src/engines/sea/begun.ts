// A vessel that begins as its variables say, and not as its engine left it: a scenario may say where it is, how fast it goes and
// what it does (12, 16), and so may a request. What cannot be sailed on from is refused with the reason: nothing said is passed over.
import { ahead, type At, begins, berthOf, compass, bearing, giveBack, KNOT, MOST_WORK, range, toLocal, topKnots, turnTo, under, type Voyage, type Work } from '@leitbild/sea'
import type { Data, Named, ReadComponent } from '@leitbild/scenario'
import type { Sailing } from './route.ts'

/** Gives a vessel back to itself, and takes what that was of work from what all vessels have together. One that is begun is worked out to its end. */
export const backBy = ({ f, route }: Sailing, v: Voyage, ways: Work): Voyage | string => {
  const own = { left: MOST_WORK }, back = giveBack(f, route, v, own)
  ways.left -= MOST_WORK - own.left
  return back
}

/** What of a vessel is worked out from the rest, and never the other way round. */
const FOLLOWS = ['to go', 'there at', 'next point']
/** Degrees off the line of a berth at which a vessel still lies at it. */
const OFF_LINE = 10

/** How far a place is from the leg between two points, m. */
const offLeg = (p: At, a: At, b: At): number => {
  const long = range(a, b), along = Math.max(0, Math.min(long, range(a, p) * Math.cos((bearing(a, p) - bearing(a, b)) * Math.PI / 180)))
  return range(p, ahead(a, bearing(a, b), along))
}
type Leg = { readonly at: number; readonly way: 1 | -1; readonly towards: number; readonly off: number; readonly berth: string }

/** `said`: the names of the variables that say it, and `anew`: it has no voyage it was on before, so all else is as its definition has it. */
export const begunFrom = (sailing: Sailing, { variables, at: put, where }: ReadComponent, said: ReadonlySet<string>, anew: boolean, time: number, ways: Work): Voyage => {
  const { f, origin, route, berths } = sailing
  const number = (name: string): number | undefined => (typeof variables[name] === 'number' ? variables[name] : undefined)
  const { does = 'lies', berth, waits = 'no' } = variables, speed = (number('speed') ?? 0) * KNOT, moved = variables.at as { readonly turn?: number } | null | undefined
  const isPlaced = moved != null || put !== undefined, turned = !isPlaced || (anew || said.has('at')) && (moved ?? put)?.turn === undefined ? undefined : compass(360 - (where?.turn ?? 0))
  if (isPlaced && (where === undefined || !('lon' in where))) throw new Error('where it is has to be said as lon and lat, or in a scenario that lies on the earth')
  const place = isPlaced ? toLocal(origin, where as { lon: number; lat: number }) : undefined
  if (Math.abs(speed) > f.top + 1e-6) throw new Error(`its speed is said as ${number('speed')} knots, and it sails ${topKnots(f)} at most`)
  if (said.has('astern') && variables.astern === true && speed > 0) throw new Error('it is said to go astern, and its speed is above 0: astern its speed is below 0')
  if (said.has('heading') && said.has('at') && turned !== undefined && Math.abs(turnTo(turned, number('heading') ?? turned)) > 1) throw new Error('its heading and the turn of its place say two things: a heading counts clockwise from north, and turn the other way round')
  const heading = said.has('at') && !said.has('heading') ? turned ?? number('heading') : number('heading') ?? turned
  for (const name of FOLLOWS) if (said.has(name) && (!anew || place === undefined)) throw new Error(`"${name}" is worked out from where it is and how it sails: say its place, as the variable "at", and not this`)
  const point = typeof berth === 'string' ? berths.indexOf(berth) : -1
  if (typeof berth === 'string' && point < 0) throw new Error(`its route has no berth "${berth}"; it has ${berths.filter(name => name !== undefined).join(', ')}`)

  const near = place === undefined ? (point < 0 ? 0 : point) : route.findIndex(p => p.berth !== undefined && range(place, p) <= f.width / 2)
  if (does === 'lies' && near >= 0) {
    const { berth: its, ...there } = route[near]!, bow = heading ?? its!.out, leaves = number('leaves at'), off = Math.abs(turnTo(its!.out, bow))
    if (point >= 0 && point !== near) throw new Error(`it is said to lie at ${berths[point]}, and its place is at ${berths[near]}`)
    if (Math.abs(speed) > 0) throw new Error(`it lies at ${berths[near]} and is said to have a speed: say its place on the water too, as the variable "at" with lon and lat`)
    if (Math.min(off, 180 - off) > OFF_LINE) throw new Error(`it lies at ${berths[near]} and is said to head ${Math.round(bow)} degrees: a vessel lies there along the line of the berth, at ${its!.out} degrees or the other way round`)
    if (waits === 'here') throw new Error('it lies at a berth, and is said to wait on the water: there it waits at the berth')
    if (said.has('ordered course') || said.has('ordered speed')) throw new Error('it lies at a berth, and is said to be steered by hand: that is on open water only')
    const { stands } = its!, way = variables.way === -1 ? -1 : 1
    return { ...begins(f, route), m: under(f, place ?? there, bow), at: near, way, ends: variables.astern === true ? -1 : 1, ...(waits === 'berth' ? { waits } : {}), does: { is: 'lies', until: leaves === undefined ? stands : Math.max(0, leaves - time) } }
  }
  if (place === undefined) throw new Error('it is said to be under way, and not where: say its place too, as the variable "at" with lon and lat')
  if (does === 'lies' && said.has('does')) throw new Error('it is said to lie at a berth, and its place is at none of them')
  if (does !== 'lies' && does !== 'sails' && does !== 'hand' && does !== 'stopped') throw new Error(`it "${String(does)}": how it is pushed at a berth is told by no variable, so it cannot begin there. Let it lie at the berth, or sail on open water`)
  if (said.has('leaves at')) throw new Error('it is on the water, and is said to leave a berth at a time')

  const legs = ([1, -1] as const).flatMap(way => route.flatMap((a, at): Leg[] => {
    const b = route[at + way]
    return b === undefined ? [] : [{ at, way, towards: bearing(a, b), off: offLeg(place, a, b), berth: berths[berthOf(route, { ...begins(f, route), at, way, does: { is: 'sails' } })]! }]
  })).filter(leg => (typeof berth !== 'string' || leg.berth === berth) && (!said.has('way') || leg.way === variables.way)).sort((a, b) => a.off - b.off)
  if (legs.length === 0) throw new Error(`no way along its route that is said leads to ${String(berth)}`)
  const back = variables.astern === true && (said.has('astern') || speed === 0) || speed < 0, goes = heading === undefined ? undefined : compass(back ? heading + 180 : heading)
  // Which way it goes on, where nothing says it: the way it has, and of a vessel that begins, the one it heads for.
  const [first] = legs, other = legs.find(leg => leg.way !== first!.way), turns = (leg: Leg): number => Math.abs(turnTo(leg.towards, goes ?? leg.towards))
  const leg = other === undefined ? first! : anew ? (goes !== undefined ? (turns(other) < turns(first!) ? other : first!) : legs.find(one => one.way === 1)!) : legs.find(one => one.way === variables.way)!
  const bow = heading ?? leg.towards, ends = back || (anew && speed === 0 && heading !== undefined && turns(leg) > 90) ? -1 : 1
  const byHand = does === 'hand' || (does === 'lies' && (said.has('ordered course') || said.has('ordered speed')))
  if (!byHand && (said.has('ordered course') || said.has('ordered speed'))) throw new Error('a course or a speed is ordered only of a vessel that is steered by hand: say that it does "hand"')
  if (said.has('why') && does !== 'stopped') throw new Error('"why" is said of a vessel that has stopped')
  const m = under(f, place, bow, speed), v: Voyage = { m, at: leg.at, way: leg.way, ends, does: { is: 'hand' } }
  if ((byHand || does === 'stopped') && waits !== 'no') throw new Error(`it is said to wait, and ${byHand ? 'it is steered by hand' : 'it has stopped'}: only one that sails by itself waits`)
  if (does === 'stopped') return { ...v, m: { ...m, ordered: { course: m.heading, speed: 0 } }, does: { is: 'stopped', why: typeof variables.why === 'string' ? variables.why : 'It had stopped when it began.' } }
  if (byHand) {
    const course = number('ordered course') ?? (ends === 1 ? bow : bow + 180), knots = number('ordered speed') ?? Math.abs(speed) / KNOT
    if (knots < 0 || knots * KNOT > f.top + 1e-6) throw new Error(`its ordered speed is said as ${knots} knots, and it sails between 0 and ${topKnots(f)}`)
    return { ...v, m: { ...m, ordered: { course: compass(ends === 1 ? course : course + 180), speed: ends * knots * KNOT || 0 } } }
  }
  if (ways.left <= 0) throw new Error('too many vessels begin on the water at once. Let some begin at a berth, or take them in one after another')
  const sails = backBy(sailing, v, ways)
  if (typeof sails === 'string') throw new Error(`it cannot begin where it is said to be. ${sails}`)
  return waits === 'here' || waits === 'berth' ? { ...sails, waits } : sails
}
