import type { Network } from '../engine/network.ts'
import type { Shape } from '../line/shape.ts'

/** Part of a track of the line, and where it lies on a track as it is told: from `begins` to `ends`, falling where the line leads back over it. */
interface Bit { readonly from: number; readonly to: number; readonly on: string; readonly begins: number; readonly ends: number }
/**
 * The tracks as a picture is told of them. Where trains change ends the line leads back over rails it has led over before:
 * those are there once, and whatever stands or runs on them the second time is told of on the first.
 */
export interface ToldTracks {
  readonly tracks: ReadonlyArray<{ readonly id: string; readonly of: string; readonly from: number; readonly to: number }>
  /** `faces`: 1, or -1 where metres are told the other way round. */
  readonly place: (track: string, at: number) => { readonly track: string; readonly m: number; readonly faces: 1 | -1 }
  /** From one place of a track to another, in the order something runs over it. */
  readonly stretch: (track: string, from: number, to: number) => ReadonlyArray<readonly [track: string, from: number, to: number]>
  /** The line leads over this place twice. */
  readonly twice: (track: string, at: number) => boolean
  /** The place is on rails that are told already, for an earlier track. */
  readonly again: (track: string, at: number) => boolean
}

/** m of a track that are no track of their own. */
const SCRAP = 1
const known = new WeakMap<Network, ToldTracks>()
export const toldTracks = (net: Network): ToldTracks => {
  const had = known.get(net)
  if (had !== undefined) return had
  const tracks: { id: string; of: string; from: number; to: number }[] = [], bits = new Map<string, Bit[]>(), over = ({ from, to, begins, ends }: Bit, at: number): number => begins + (Math.max(from, Math.min(to, at)) - from) / (to - from) * (ends - begins)
  for (const { id, lengthM } of net.line.tracks) {
    const own: Bit[] = []; let at = 0, many = 0
    const lay = (to: number): void => { const name = many++ === 0 ? id : `${id}~${many}`; tracks.push({ id: name, of: id, from: at, to }); own.push({ from: at, to, on: name, begins: 0, ends: to - at }); at = to }
    const shared = (net.line.same ?? []).filter(s => s.other === id).map(s => ({ lo: Math.min(s.begins, s.ends), hi: Math.max(s.begins, s.ends), s })).sort((a, b) => a.lo - b.lo)
    for (const { lo, hi, s } of shared) {
      if (lo - at > SCRAP) lay(lo)
      if (hi - at <= SCRAP) continue
      const there = (m: number): number => s.from + (m - s.begins) / (s.ends - s.begins) * (s.to - s.from), a = there(Math.max(at, lo)), b = there(hi), end = lengthM - hi <= SCRAP ? lengthM : hi
      // What was told for the earlier track, in the order this one runs over it.
      const pieces = bits.get(s.track)!.flatMap(bit => { const from = Math.max(bit.from, Math.min(a, b)), to = Math.min(bit.to, Math.max(a, b)); return to - from <= 0 ? [] : [{ on: bit.on, from, to, begins: over(bit, from), ends: over(bit, to) }] })
      if (a > b) pieces.reverse()
      const long = pieces.reduce((sum, p) => sum + p.to - p.from, 0), scale = (end - at) / long
      for (const p of pieces) { const to = p === pieces.at(-1) ? end : at + (p.to - p.from) * scale; own.push({ from: at, to, on: p.on, begins: a > b ? p.ends : p.begins, ends: a > b ? p.begins : p.ends }); at = to }
    }
    if (at < lengthM) lay(lengthM)
    bits.set(id, own)
  }
  const mine = new Set(tracks.map(t => t.id)), bitAt = (track: string, at: number): Bit => { const all = bits.get(track)!; return all.find(bit => at <= bit.to) ?? all.at(-1)! }
  const own = (track: string, bit: Bit): boolean => mine.has(bit.on) && tracks.some(t => t.id === bit.on && t.of === track)
  const told: ToldTracks = {
    tracks,
    place: (track, at) => { const bit = bitAt(track, at); return { track: bit.on, m: over(bit, at), faces: bit.ends < bit.begins ? -1 : 1 } },
    stretch: (track, from, to) => {
      const lo = Math.min(from, to), hi = Math.max(from, to), met = bits.get(track)!.filter(bit => bit.to > lo && bit.from < hi).map(bit => [bit.on, over(bit, lo), over(bit, hi)] as const)
      return from <= to ? met : met.reverse().map(([on, a, b]) => [on, b, a] as const)
    },
    twice: (track, at) => net.same([{ track, from: at - 0.5, to: at + 0.5 }]).length > 0,
    again: (track, at) => !own(track, bitAt(track, at)),
  }
  known.set(net, told); return told
}

/** The places of a track as it is told: those of its own track, or as many as lie on its part of it, evenly. */
export const toldPlaces = (shape: Shape, { of, from, to }: ToldTracks['tracks'][number], lengthM: number): ReadonlyArray<number> => {
  const all = shape.tracks[of]!, last = all.length / 3 - 1
  if (from === 0 && to === lengthM) return all
  const n = Math.max(1, Math.round((to - from) / lengthM * last)), digits = [1e7, 1e7, 1e3]
  return Array.from({ length: n + 1 }, (_, k) => { const u = (from + (to - from) * k / n) / lengthM * last, i = Math.min(last - 1, Math.floor(u)), f = u - i; return digits.map((by, q) => Math.round((all[i * 3 + q]! + (all[i * 3 + 3 + q]! - all[i * 3 + q]!) * f) * by) / by) }).flat()
}
