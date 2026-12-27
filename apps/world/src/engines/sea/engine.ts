// The sea: the engine that sails vessels. The law is the sea package's; this file reads what the vessels are, calls the law, and
// gives what they do as variables. It holds nothing between two computings but the sums it has done on parameters: all that a
// vessel needs to go on is its variable "voyage", so a vessel that is kept, or put back, goes on from there. Where its other variables
// say otherwise than its voyage, somebody said so, and it begins from what they say (begun.ts).
import {
  begins, berthOf, BY_THRUSTERS, DOCK_MISSES, fromLocal, giveBack, hold, KNOT, leave, MISSES, ONLY_GUIDED, orderedOf, sailOn, steer, STEP, takeOver, toGo, type Voyage,
} from '@leitbild/sea'
import type { CarriedOut, Data, EngineCode, Named, Read, ReadComponent, Refusal, Requested } from '@leitbild/scenario'
import { begunFrom } from './begun.ts'
import { type Sailing, sailingOf } from './route.ts'

/** A vessel as the engine finds it: its bridges are the roles in it. */
type Vessel = { readonly name: string; readonly sailing: Sailing; readonly voyage: Voyage; readonly put: string; readonly bridges: readonly string[]; readonly taken: boolean }

const no = (why: string, instead?: string): Refusal => ({ done: false, why, ...(instead === undefined ? {} : { instead }) })
/** What the law refuses, and what a vessel's parameters do not allow, comes as a failure in words. */
const orRefuse = <T extends object>(does: () => T): T | Refusal => {
  try { return does() }
  catch (fault) { return no((fault as Error).message, 'Send what fits, or set "of" of the vessel together with its route: it then begins anew at its first berth.') }
}
const rounded = (x: number, places: number): number => +x.toFixed(places)
/** How many steps of the law lie before a time. Counted from 0, so that nothing is left over between two computings. */
const stepsAt = (time: number): number => Math.floor(time / STEP + 1e-6)

/** On open water the vessel is steered by hand while its bridge is taken, and by itself while it is not. One that finds no way
 *  into its berth when the bridge is left stops, and says why. */
const handed = ({ f, route }: Sailing, v: Voyage, taken: boolean): Voyage => {
  if (taken) { const by = takeOver(v); return typeof by === 'string' ? v : by }
  if (v.does.is !== 'hand') return v
  const back = giveBack(f, route, v)
  return typeof back !== 'string' ? back : { ...v, m: { ...v.m, ordered: { course: v.m.heading, speed: 0 } }, does: { is: 'stopped', why: back } }
}

/** What the variable "voyage" holds: beside the voyage, the route it is of, and where the vessel was put, when, and the name of its
 *  berth, as its variables were written: so what was said since is told from what the engine wrote. */
type Kept = { readonly mark: string; readonly put: string; readonly time: number; readonly berth: Data; readonly now: Voyage }
/** Where a component is put, as one text. Left out, it is where the scenario around it is (forms 5). */
const putAs = ({ at }: ReadComponent): string => (at === undefined || ('pos' in at && at.pos.every(x => x === 0) && !at.turn) ? '' : JSON.stringify(at))

/** What a look tells of a vessel. Null: not set. */
const variablesOf = ({ f, origin, route, berths, mark }: Sailing, v: Voyage, time: number, put: string): Named<Data> => {
  const { lon, lat } = fromLocal(origin, v.m), goes = toGo(f, route, v), byHand = v.does.is === 'hand', { course, speed } = orderedOf(v), heading = rounded(v.m.heading, 2) % 360
  return {
    // A heading counts clockwise from north, and `turn` the other way round from there.
    at: { lon: rounded(lon, 7), lat: rounded(lat, 7), turn: rounded((360 - heading) % 360, 2) },
    does: v.does.is, berth: berths[berthOf(route, v)]!, waits: v.waits ?? 'no', why: v.does.is === 'stopped' ? v.does.why : null,
    heading, speed: rounded(v.m.speed / KNOT, 2), astern: v.ends < 0,
    'ordered course': byHand ? rounded(course, 1) % 360 : null, 'ordered speed': byHand ? rounded(speed / KNOT, 1) : null,
    way: v.way, 'next point': v.does.is === 'lies' ? v.at : v.at + v.way,
    'to go': goes === undefined ? null : Math.round(goes.metres), 'there at': goes === undefined ? null : Math.round(time + goes.seconds),
    'leaves at': v.does.is === 'lies' && v.waits === undefined ? rounded(Math.max(time, time + v.does.until - v.m.t), 1) : null,
    voyage: { mark, put, time, berth: berths[berthOf(route, v)]!, now: v as unknown as Data },
  }
}

/** The voyage a vessel is on: the one its engine left, or the one its variables say, where somebody said otherwise since or it has none. */
const voyageOf = (sailing: Sailing, here: ReadComponent, time: number): Voyage => {
  const kept = here.variables.voyage as Kept | null | undefined, put = putAs(here), all = Object.entries(here.variables).filter(([name, x]) => name !== 'voyage' && x !== null)
  if (kept == null) {
    const said = new Set(all.filter(([name, x]) => x !== BEGINS[name]).map(([name]) => name))
    if (said.size === 0 && put === '') return begins(sailing.f, sailing.route)
    return begunFrom(sailing, put === '' && here.variables.at == null ? { ...here, at: undefined } as unknown as ReadComponent : here, said, true, time)
  }
  if (kept.now === undefined || kept.mark !== sailing.mark) throw new Error('its voyage is of another route than the one it has, and a vessel reads its route when it begins')
  if (kept.put !== put) throw new Error('where it is put says only where it begins: to move it now, set its variable "at", with lon and lat')
  const wrote: Named<Data> = { ...variablesOf(sailing, kept.now, kept.time, put), berth: kept.berth }
  const said = new Set(Object.keys(wrote).filter(name => name !== 'voyage' && JSON.stringify(wrote[name]) !== JSON.stringify(here.variables[name] ?? null)))
  return said.size === 0 ? kept.now : begunFrom(sailing, here, said, false, time)
}
/** What the definition of a vessel says its variables are when it begins: what is as it says was not said by a scenario. */
const BEGINS: Named<Data> = { does: 'lies', waits: 'no', astern: false, way: 1 }

export const engine: EngineCode = started => {
  /** The sums done on each vessel's parameters, done again only where those change: a route is sailed there and back to try it.
   *  They follow from the parameters alone, so a refusal or a request that is only tried leaves nothing changed in here. */
  const sums = new Map<string, { readonly said: string; readonly sailing: Sailing }>()
  const vesselOf = (name: string, read: Read): Vessel => {
    const here = read.component(name)!, said = JSON.stringify(here.parameters), done = sums.get(name)
    try {
      const sailing = done?.said === said ? done.sailing : sailingOf(here.parameters), voyage = voyageOf(sailing, here, read.computedTo)
      sums.set(name, { said, sailing })
      const roles = here.contains.filter(inner => read.component(inner)?.taken !== undefined)
      return { name, sailing, voyage, put: putAs(here), bridges: roles, taken: roles.some(role => read.component(role)!.taken) }
    } catch (fault) { throw new Error(`${name}: ${(fault as Error).message}`) }
  }
  const unfit = orRefuse(() => started.moves.map(name => vesselOf(name, started)))
  if ('done' in unfit) return unfit

  return {
    compute: (until, read) => orRefuse(() => {
      const steps = stepsAt(until) - stepsAt(read.computedTo)
      return { variables: Object.fromEntries(read.moves.map(name => {
        const { sailing, voyage, put, taken } = vesselOf(name, read)
        let v = handed(sailing, voyage, taken)
        for (let i = 0; i < steps; i++) v = handed(sailing, sailOn(sailing.f, sailing.route, v), taken)
        return [name, variablesOf(sailing, v, until, put)]
      })) }
    }),
    carryOut: (request, read) => orRefuse(() => carriedOut(request, vesselOf(request.component, read), read.computedTo)),
  }
}

const carriedOut = ({ action, from, with: sent }: Requested, { name, sailing, voyage, put, bridges, taken }: Vessel, time: number): CarriedOut | Refusal => {
  const { f, route, berths } = sailing, v = handed(sailing, voyage, taken)
  if (action === 'leaves out') return {
    done: true, told: 'What the law that sails it leaves out, and what is assumed of it.',
    tells: { 'on open water': MISSES, 'at a berth': f.thrusters ? [BY_THRUSTERS, ...DOCK_MISSES] : [ONLY_GUIDED], assumed: f.assumed },
  }
  if (action === 'way back') {
    const back = v.does.is === 'hand' ? giveBack(f, route, v) : v.does.is === 'stopped' ? v.does.why : v
    return typeof back === 'string' ? { done: true, told: `It would not come into its berth: ${back}`, tells: { 'comes in': false, why: back } }
      : { done: true, told: 'It would come into its berth from here.', tells: { 'comes in': true } }
  }
  const now = (next: Voyage | string, says: (next: Voyage) => string, instead?: string): CarriedOut | Refusal =>
    typeof next === 'string' ? no(next, instead) : { done: true, told: says(next), variables: { [name]: variablesOf(sailing, next, time, put) } }
  if (action === 'sail') return now(leave(v), () => (v.does.is === 'lies' ? 'It leaves its berth.' : 'It sails on.'))
  if (action === 'wait') return now(hold(f, route, v), next => (next.waits === 'berth' ? `It waits at ${berths[berthOf(route, next)]}.` : 'It stops on the water and waits there.'))
  if (!bridges.includes(from ?? '')) return no('It is steered from its bridge only.', `Take the role ${bridges[0] ?? 'of a bridge in it'} and request it from there.`)
  if (sent.course === undefined && sent.speed === undefined) return no('Neither a course nor a speed was sent.', 'Send a course, a speed or both.')
  const byHand = takeOver(v)
  if (v.does.is !== 'hand' && typeof byHand === 'string') return no(byHand)
  return now(steer(f, v, { course: sent.course as number | undefined, speed: sent.speed === undefined ? undefined : (sent.speed as number) * KNOT }), next => {
    const { course, speed } = orderedOf(next)
    return `It is ordered to go ${rounded(course, 1) % 360} degrees at ${rounded(speed / KNOT, 1)} knots. Nothing but you keeps it off the shore, shallow water and other vessels.`
  })
}
