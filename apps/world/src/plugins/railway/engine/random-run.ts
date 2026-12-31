import type { Leg } from '../../../engines/rail/laws/line/schema.ts'
import type { Country, TrainKind } from '../../../engines/rail/laws/engine/country.ts'
import type { Network } from '../../../engines/rail/laws/engine/network.ts'
import { beginRailway, createRailway, type Railway } from '../../../engines/rail/laws/engine/railway.ts'

/**
 * A run in which everything is asked for at random: routes set and taken back at any moment, sections closed, trains that
 * come from both ends, and drivers who pay no heed to signals. What must never be is looked for here from outside, with
 * nothing taken from the interlocking's own records but what it holds.
 */
export const regional: TrainKind = { id: 'regional-train', label: 'Regional train', lengthM: 105.5, massKg: 230_000, turning: 1.05, powerW: 4_500_000, pullN: 240_000, topKmh: 200, resistance: [1.5, 0.013, 0.00039], service: 0.9, emergency: 1.25, buildUpS: 4.8, emergencyBuildUpS: 2.8 }
export const kinds: ReadonlyMap<string, TrainKind> = new Map([[regional.id, regional]])

const dice = (seed: number): (() => number) => {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4_294_967_296 }
}

export interface RandomRun { readonly wrong: ReadonlyArray<string>; readonly passed: number; readonly arrived: number; readonly refused: number; readonly slipped: number; readonly km: number }

export const randomRun = (net: Network, country: Country, trains: ReadonlyMap<string, TrainKind>, seed: number, how: { readonly minutes: number; readonly careless: boolean; readonly look?: (r: Railway) => void }): RandomRun => {
  const roll = dice(seed), pick = <T>(list: ReadonlyArray<T>): T => list[Math.floor(roll() * list.length)]!
  const r = createRailway(net, country, trains, beginRailway(net)), wrong: string[] = []
  const stations = net.line.stations, ends = [stations[0]!.id, stations.at(-1)!.id]
  const berths = (id: string) => net.line.tracks.filter(t => t.station === id && t.number !== undefined)
  // Trains stand at both ends and at some of the stations between, each at its exit signal.
  const kind = [...trains.values()][0]!
  let n = 0
  for (const s of stations) for (const t of berths(s.id)) {
    if (n >= 5 || roll() < 0.45) continue
    const direction = s.id === ends[0] ? 'down' : s.id === ends[1] ? 'up' : pick(['down', 'up'] as const)
    const exit = net.signalsOn(t.id, direction).find(x => x.kind === 'exit')!
    const hand = how.careless && roll() < 0.4
    r.add({ id: `T${++n}`, kind: kind.id, direction, comesAt: Math.floor(roll() * 300_000), comes: { track: t.id, at: exit.at - (direction === 'down' ? 20 : -20) }, driver: hand ? 'hand' : 'automatic', readyAt: Math.floor(roll() * 400_000) })
  }
  const last = new Map<string, Leg | null>()
  let refused = 0, passed = 0
  const before = new Map<string, string>()
  const fail = (text: string): void => { if (wrong.length < 5) wrong.push(`${(r.state.t / 1_000).toFixed(1)} s: ${text}`) }
  for (let k = 0; k < how.minutes * 600; k++) {
    if (roll() < 0.02) {
      const asks = roll()
      if (asks < 0.86) { if (r.ask(pick(net.routes).id, 'random') !== undefined) refused++ }
      else if (asks < 0.94) { const set = Object.keys(r.state.interlocking.routes); if (set.length > 0) r.takeBack(pick(set)) }
      else if (asks < 0.96) r.close(pick(net.line.sections).id, 'random', '')
      else for (const [s, hold] of Object.entries(r.state.interlocking.holds)) if (hold.by === 'closed') r.reopen(s)
    }
    for (const x of Object.values(r.state.trains)) if (x.driver === 'hand' && x.stands === 'here' && roll() < 0.004) {
      // Careless, not mad: power most of the time, whatever the lamps say.
      if (x.stop.state === 'brakes') { r.setNotch(x.id, 0); r.releaseStop(x.id) }
      r.setNotch(x.id, pick([5, 5, 3, 0, -3, -5, 4])); r.pressAwake(x.id)
    }
    for (const x of Object.values(r.state.trains)) if (x.driver === 'hand') r.pressAwake(x.id)
    const under = r.occupied()
    r.step(); how.look?.(r)
    for (const [id, p] of Object.entries(r.state.interlocking.points)) {
      const was = last.get(id)
      if (was !== undefined && was !== p.lies) for (const s of net.sectionsOfPoints(id)) if (net.section(s).kind === 'points' && (under.get(s)?.size ?? 0) > 0) fail(`${id} moved under ${[...under.get(s)!].join(', ')}`)
      last.set(id, p.lies)
    }
    for (const [s, there] of r.occupied()) if (there.size > 1) fail(`${[...there].join(' and ')} are both on ${s}`)
    // Track under a train stays held for the route it came in by.
    for (const set of Object.values(r.state.interlocking.routes)) if (set.state === 'passed') for (const s of net.route(set.id).sections) {
      if (r.occupied().get(s)?.has(set.train!) && r.state.interlocking.holds[s]?.of !== set.id) fail(`${s} is given back under ${set.train}`)
    }
    // No signal shows clear towards a place another train is on or another clear signal leads to.
    const clear = net.routes.filter(route => r.state.interlocking.routes[route.id]?.state === 'set' && r.aspect(route.from.id) !== 'stop'), led = new Map<string, string>()
    for (const route of clear) {
      for (const s of route.sections) {
        if (led.has(s)) fail(`${route.id} and ${led.get(s)} both lead over ${s}`)
        led.set(s, route.id)
        if ((r.occupied().get(s)?.size ?? 0) > 0) fail(`${route.id} leads into ${s}, which is taken`)
      }
      for (const [id, leg] of Object.entries(route.points)) if (r.state.interlocking.points[id]!.lies !== leg) fail(`${route.id} is clear and ${id} lies wrong`)
    }
    for (const x of Object.values(r.state.trains)) { const at = x.motion.head.track, was = before.get(x.id); if (was !== undefined && was !== at) passed++; before.set(x.id, at) }
  }
  const slipped = r.state.incidents.filter(i => i.what === 'passed-stop')
  for (const i of r.state.incidents) {
    if (i.what === 'collision' || i.what === 'points-run-through' || i.what === 'end-of-line') fail(i.text)
    const x = i.train === undefined ? undefined : r.state.trains[i.train]
    if (i.what === 'crossing-open' && x?.driver === 'automatic') fail(i.text)
    if ((i.what === 'passed-stop' || i.what === 'train-stop-braked') && x?.driver === 'automatic') fail(`${i.text}, and it is driven by the automatic driver`)
  }
  const final = net.line.signals.filter(s => s.kind === 'end').map(s => s.track)
  return { wrong, passed, refused, slipped: slipped.length, km: Object.values(r.state.trains).reduce((sum, x) => sum + x.motion.run, 0) / 1_000, arrived: Object.values(r.state.trains).filter(x => x.motion.run > 3_000 && final.includes(x.motion.head.track) && x.motion.speed === 0).length }
}
