import type { Railway } from '../engine/railway.ts'
import { speedBoards } from '../engine/boards.ts'
import type { Country } from '../engine/country.ts'
import type { Network } from '../engine/network.ts'
import { placeOn, type Shape } from '../line/shape.ts'
import { toldPlaces, toldTracks } from './told-tracks.ts'
import { DISTANT_LAMPS, distantLamps, MAIN_LAMPS, mainLamps, type Lamp, type LampColour } from './lamps.ts'

/**
 * What the picture from a cab is made of, for a page that knows no railway: a line in the country, lamps on masts beside
 * it, barriers across it, and bodies that run along it. Everything stands by track and metres. What a driver could not see
 * is left out here, not hidden on the page (../../../../../synergon/wiki/50-implementation/framed-page.md has the words).
 */
export interface TrackView {
  readonly tracks: Readonly<Record<string, { readonly long: number; readonly at: ReadonlyArray<number> }>>
  readonly spans: Shape['spans']
  /** `faces`: which way whoever reads it goes, 1 with rising metres. `boards`: its lamps from the top down, each board by itself. */
  readonly masts: ReadonlyArray<{ readonly id: string; readonly track: string; readonly m: number; readonly faces: 1 | -1; readonly boards: ReadonlyArray<ReadonlyArray<LampColour>> }>
  /** Three-cornered boards: which way the corner points, and the figures, a large one and a small one after it; without any it is a plain marker. */
  readonly signs: ReadonlyArray<{ readonly track: string; readonly m: number; readonly faces: 1 | -1; readonly points: 'up' | 'down'; readonly says?: string; readonly small?: string }>
  readonly gates: ReadonlyArray<{ readonly id: string; readonly track: string; readonly m: number; readonly shutsS: number }>
  /** Gaps in the rails that a wheel is heard to run over: at points, and where rails cross. */
  readonly gaps: ReadonlyArray<readonly [track: string, m: number]>
  /** Platforms: the border of each, how high it is over the rails and how far its edge is from the middle of a track. */
  readonly floors: ReadonlyArray<{ readonly id: string; readonly up: number; readonly aside: number; readonly at: ReadonlyArray<number> }>
}
/** Whether nobody ever reads what stands there: where the line leads over the same rails twice every train runs down, once this way and once that. */
const unread = (net: Network, direction: 'down' | 'up', track: string, at: number): boolean => direction === 'up' && toldTracks(net).twice(track, at)

export const trackView = (net: Network, shape: Shape, country: Country): TrackView => {
  const { crossingClosesS: shutsS, platform } = country
  const { line } = net, told = toldTracks(net), place = (track: string, at: number, faces: 1 | -1) => { const on = told.place(track, at); return { track: on.track, m: on.m, faces: faces * on.faces as 1 | -1 } }
  const missing = line.tracks.find(t => shape.tracks[t.id] === undefined)
  if (missing !== undefined) throw new Error(`track ${missing.id} has no shape`)
  return {
    tracks: Object.fromEntries(told.tracks.map(t => [t.id, { long: t.to - t.from, at: toldPlaces(shape, t, net.track(t.of).lengthM) }])),
    // What the line leads over twice is there once.
    spans: shape.spans.flatMap(([track, from, to, kind]) => told.tracks.flatMap((t): [string, number, number, typeof kind][] => t.of !== track || Math.min(to, t.to) - Math.max(from, t.from) < 0.5 ? [] : [[t.id, Math.max(from, t.from) - t.from, Math.min(to, t.to) - t.from, kind]])),
    masts: line.signals.flatMap(s => {
      const faces = s.direction === 'down' ? 1 as const : -1 as const, carries = line.signals.some(o => o.distant !== undefined && 'mast' in o.distant && o.distant.mast === s.id)
      return [
        ...(unread(net, s.direction, s.track, s.at) ? [] : [{ id: s.id, ...place(s.track, s.at, faces), boards: carries ? [MAIN_LAMPS, DISTANT_LAMPS] : [MAIN_LAMPS] }]),
        ...(s.distant !== undefined && 'track' in s.distant && !unread(net, s.direction, s.distant.track, s.distant.at) ? [{ id: `${s.id}-distant`, ...place(s.distant.track, s.distant.at, faces), boards: [DISTANT_LAMPS] }] : []),
      ]
    }),
    // A speed in tens, and a small 5 after it for five more.
    signs: speedBoards(net, country).filter(({ direction, track, at }) => !unread(net, direction, track, at)).map(({ track, at, direction, kind, kmh }) => ({
      ...place(track, at, direction === 'down' ? 1 : -1), points: kind === 'higher' ? 'up' as const : 'down' as const,
      ...(kind === 'begins' ? {} : { says: String(Math.floor(kmh / 10)), ...(kmh % 10 >= 5 ? { small: '5' } : {}) }),
    })),
    gates: line.crossings.filter(c => !told.again(c.track, c.at)).map(c => { const { track, m } = told.place(c.track, c.at); return { id: c.id, track, m, shutsS } }),
    gaps: [...line.points.map(p => [p.stem, p.opens === 'down' ? net.track(p.stem).lengthM : 0] as const), ...shape.meets ?? []].filter(([track, at]) => !told.again(track, at)).map(([track, at]) => { const on = told.place(track, at); return [on.track, on.m] as const }),
    floors: (shape.platforms ?? []).map(({ id, at }) => ({ id, up: platform.upM, aside: platform.asideM, at })),
  }
}

/** s before a train may go that its doors shut; m of a platform a train must lie along for them to open. */
const SHUTS_S = 6, ALONG_M = 20
/** Whether a train's doors are open: it stands along a platform, and is not about to go. An automatic train's open where it calls, until just before its time there is over; a person's while neither the handle nor a lever pulls. */
export const doorsOpen = (r: Railway, id: string): boolean => {
  const { net, state } = r, x = state.trains[id]!, { head, speed } = x.motion, track = net.track(head.track), long = r.kind(id).lengthM, down = x.direction === 'down'
  if (x.stands !== 'here' || speed > 0 || x.stuck !== undefined) return false
  const lies = [down ? head.at - long : head.at, down ? head.at : head.at + long] as const, along = (platform: readonly [number, number] | undefined): boolean => platform !== undefined && Math.min(platform[1], lies[1]) - Math.max(platform[0], lies[0]) >= ALONG_M
  const halt = net.halts.find(h => h.track === track.id && along(h.platform))
  if (!along(track.platform) && halt === undefined) return false
  if (x.driver === 'hand') return x.notch <= 0 && (x.levers === undefined || x.levers.brake > 0 || x.levers.go <= 0)
  const call = x.calls?.[0], before = (t: number | undefined): boolean => t !== undefined && state.t < t - SHUTS_S * 1_000
  return before(x.readyAt) || call !== undefined && (call.station === track.station || call.station === halt?.id) && (call.standsMs === null || before(x.leavesAt))
}

/** m: how far off lamps and barriers, and other trains, are told of at all. */
const LAMPS_WITHIN = 2_500, TRAINS_WITHIN = 2_000
/** m of the way ahead of a train's head and behind its tail that go with it, so that it runs on evenly until the next word. */
const ON = 150, BEHIND = 50
export interface SightView {
  /** The moment of the run it is true for, ms, and how fast that clock runs: 0 while it is paused. */
  readonly when: number; readonly rate: number
  /** Every train in reach. `way`: pieces of track in the order it runs over them; `front`: metres along them to its head; `run`: metres run in all; `pull`: what pulls or brakes it, whoever asked for it, from -1 to 1; `open`: its doors are. */
  readonly bodies: ReadonlyArray<{ readonly id: string; readonly way: ReadonlyArray<readonly [track: string, from: number, to: number]>; readonly front: number; readonly run: number; readonly speed: number; readonly gain: number; readonly pull: number; readonly long: number; readonly model?: string; readonly open?: true }>
  /** Of every mast in reach, one letter a lamp from the top down: d dark, l lit, b blinks. */
  readonly lit: Readonly<Record<string, string>>
  /** Barriers in reach that are down or on their way down. */
  readonly shut: ReadonlyArray<string>
}
const metres = (a: readonly [number, number], b: readonly [number, number]): number => Math.hypot((a[0] - b[0]) * 111_320 * Math.cos(a[1] * Math.PI / 180), (a[1] - b[1]) * 111_200)
const letters = (lamps: ReadonlyArray<Lamp>): string => lamps.map(lamp => lamp[0]!).join('')

export const sightView = (r: Railway, shape: Shape, train: string, paused: boolean): SightView => {
  const { net, state } = r, own = state.trains[train]
  if (own === undefined) throw new Error(`there is no train ${train}`)
  const on = (track: string, at: number): readonly [number, number] => placeOn(shape, track, net.track(track).lengthM, at)
  const here = on(own.motion.head.track, own.motion.head.at), near = (track: string, at: number, most: number): boolean => metres(here, on(track, at)) <= most
  const lit: Record<string, string> = {}
  for (const s of net.line.signals) {
    const d = s.distant
    if (d !== undefined && 'track' in d && !unread(net, s.direction, d.track, d.at) && near(d.track, d.at, LAMPS_WITHIN)) lit[`${s.id}-distant`] = letters(distantLamps(r.distant(s.id)))
    if (unread(net, s.direction, s.track, s.at) || !near(s.track, s.at, LAMPS_WITHIN)) continue
    const boards = letters(mainLamps(r.aspect(s.id), s.kind))
    if (!net.line.signals.some(o => o.distant !== undefined && 'mast' in o.distant && o.distant.mast === s.id)) { lit[s.id] = boards; continue }
    // A mast that carries both tells what stands where its route leads to, and nothing without one.
    const set = r.interlocking.routeFrom(s.id), next = set === undefined ? undefined : net.route(set.id).to
    lit[s.id] = boards + (next?.distant !== undefined && 'mast' in next.distant && next.distant.mast === s.id ? letters(distantLamps(r.distant(next.id))) : 'dd')
  }
  return {
    when: state.t, rate: paused ? 0 : 1, lit,
    bodies: Object.values(state.trains).filter(x => x.stands === 'here' && (x === own || near(x.motion.head.track, x.motion.head.at, TRAINS_WITHIN))).map(x => {
      const down = x.direction === 'down', { lengthM: long, shows } = r.kind(x.id), m = x.motion
      const way: [string, number, number][] = []
      let left = long + BEHIND, at = m.head.at
      for (const [n, id] of m.way.entries()) {
        const far = down ? Math.max(0, at - left) : Math.min(net.track(id).lengthM, at + left)
        if (far !== at) way.unshift([id, far, at])
        left -= Math.abs(at - far)
        const next = m.way[n + 1]
        if (left <= 0 || next === undefined) break
        at = down ? net.track(next).lengthM : 0
      }
      const front = way.reduce((sum, [, from, to]) => sum + Math.abs(to - from), 0)
      for (const s of r.ahead(x.id, ON).stretches) {
        const last = way.at(-1), [from, to] = down ? [s.from, s.to] : [s.to, s.from]
        if (last !== undefined && last[0] === s.track && last[2] === from) last[2] = to
        else way.push([s.track, from, to])
      }
      return { id: x.id, way: way.flatMap(([track, from, to]) => toldTracks(net).stretch(track, from, to)), front, run: m.run, speed: m.speed, gain: m.acceleration, pull: Math.max(-1, m.demand), long, ...(shows === undefined ? {} : { model: shows }), ...(doorsOpen(r, x.id) ? { open: true as const } : {}) }
    }),
    shut: net.line.crossings.filter(c => !toldTracks(net).again(c.track, c.at) && near(c.track, c.at, LAMPS_WITHIN) && ['closing', 'closed'].includes(state.interlocking.crossings[c.id]!.state)).map(c => c.id),
  }
}
