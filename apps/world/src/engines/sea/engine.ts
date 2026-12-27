// The sea: the engine that sails vessels. The law is the sea package's; this file reads what the vessels are, calls the law, and
// gives what they do as variables. It holds nothing between two computings but the sums it has done on parameters: all that a
// vessel needs to go on is its variable "voyage", so a vessel that is kept, or put back, goes on from there.
import {
  begins, berthOf, BY_THRUSTERS, DOCK_MISSES, fromLocal, giveBack, hold, KNOT, leave, MISSES, ONLY_GUIDED, orderedOf, sailOn, steer, STEP, takeOver, toGo, type Voyage,
} from '@leitbild/sea'
import type { CarriedOut, Data, EngineCode, Named, Read, Refusal, Requested } from '@leitbild/scenario'
import { type Sailing, sailingOf } from './route.ts'

/** A vessel as the engine finds it: its bridges are the roles in it. */
type Vessel = { readonly name: string; readonly sailing: Sailing; readonly voyage: Voyage; readonly before: Named<Data>; readonly bridges: readonly string[]; readonly taken: boolean }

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

/** What a look tells of a vessel.
 *  MODEL: forms 4 says null for a parameter that is not set, and nothing of a variable that is not set any more. Here null too. */
const variablesOf = ({ f, origin, route, berths, mark }: Sailing, v: Voyage, time: number): Named<Data> => {
  // A number that is none would be written as null, which is "not set": it fails here, and the engine stands.
  if (![v.m.east, v.m.north, v.m.heading, v.m.speed].every(Number.isFinite)) throw new Error('its place, heading or speed is no number any more')
  const { lon, lat } = fromLocal(origin, v.m), goes = toGo(f, route, v), byHand = v.does.is === 'hand', { course, speed } = orderedOf(v), heading = rounded(v.m.heading, 2) % 360
  return {
    // MODEL: forms 5 counts "turn" counter-clockwise and does not say which way a component faces at 0. Here: north.
    at: { lon: rounded(lon, 7), lat: rounded(lat, 7), turn: rounded((360 - heading) % 360, 2) },
    does: v.does.is, berth: berths[berthOf(route, v)]!, waits: v.waits ?? 'no', why: v.does.is === 'stopped' ? v.does.why : null,
    heading, speed: rounded(v.m.speed / KNOT, 2), astern: v.ends < 0,
    'ordered course': byHand ? rounded(course, 1) % 360 : null, 'ordered speed': byHand ? rounded(speed / KNOT, 1) : null,
    way: v.way, 'next point': v.does.is === 'lies' ? v.at : v.at + v.way,
    'to go': goes === undefined ? null : Math.round(goes.metres), 'there at': goes === undefined ? null : Math.round(time + goes.seconds),
    'leaves at': v.does.is === 'lies' && v.waits === undefined ? rounded(Math.max(time, time + v.does.until - v.m.t), 1) : null,
    voyage: { mark, now: v as unknown as Data },
  }
}
/** Those that are now otherwise, as they would be written to a file: so what is kept and what runs on are the same to the last digit. */
const changed = (before: Named<Data>, now: Named<Data>): Named<Data> => {
  const plain = JSON.parse(JSON.stringify(now)) as Named<Data>
  return Object.fromEntries(Object.entries(plain).filter(([name, x]) => !Bun.deepEquals(before[name] ?? null, x)))
}

export const engine: EngineCode = started => {
  /** The sums done on each vessel's parameters, done again only where those change: a route is sailed there and back to try it.
   *  They follow from the parameters alone, so a refusal or a request that is only tried leaves nothing changed in here. */
  const sums = new Map<string, { readonly said: string; readonly sailing: Sailing }>()
  const vesselOf = (name: string, read: Read): Vessel => {
    const here = read.component(name)!, said = JSON.stringify(here.parameters), done = sums.get(name)
    try {
      const sailing = done?.said === said ? done.sailing : sailingOf(here.parameters), kept = here.variables.voyage as { readonly mark?: string; readonly now?: Voyage } | null | undefined
      if (kept && (kept.now === undefined || kept.mark !== sailing.mark)) throw new Error('its voyage is of another route than the one it has, and a vessel reads its route when it begins')
      sums.set(name, { said, sailing })
      const roles = here.contains.filter(inner => read.component(inner)?.taken !== undefined)
      return { name, sailing, voyage: kept?.now ?? begins(sailing.f, sailing.route), before: here.variables, bridges: roles, taken: roles.some(role => read.component(role)!.taken) }
    } catch (fault) { throw new Error(`${name}: ${(fault as Error).message}`) }
  }
  const unfit = orRefuse(() => started.moves.map(name => vesselOf(name, started)))
  if ('done' in unfit) return unfit

  return {
    compute: (until, read) => orRefuse(() => {
      const steps = stepsAt(until) - stepsAt(read.computedTo)
      return { variables: Object.fromEntries(read.moves.map(name => {
        const { sailing, voyage, before, taken } = vesselOf(name, read)
        let v = handed(sailing, voyage, taken)
        for (let i = 0; i < steps; i++) v = handed(sailing, sailOn(sailing.f, sailing.route, v), taken)
        return [name, changed(before, variablesOf(sailing, v, until))]
      })) }
    }),
    carryOut: (request, read) => orRefuse(() => carriedOut(request, vesselOf(request.component, read), read.computedTo)),
  }
}

const carriedOut = ({ action, from, with: sent }: Requested, { name, sailing, voyage, before, bridges, taken }: Vessel, time: number): CarriedOut | Refusal => {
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
    typeof next === 'string' ? no(next, instead) : { done: true, told: says(next), variables: { [name]: changed(before, variablesOf(sailing, next, time)) } }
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
