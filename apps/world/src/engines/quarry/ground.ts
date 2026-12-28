// The ground of the quarry as a session tells it. How it lies when the place begins is the place's file, which a view reads itself (the
// ground's "3d" visual names it with its checksum). What lies otherwise since is told in tiles of 16 by 16 squares, each a component the
// engine takes into itself when it first differs from the file, always by the same name. For whoever reads and does not draw, the
// ground says where its stone lies, heap by heap. Nothing here moves a stone: that is the laws'.
// The tiles are told at most five times a second: a tile that is not there yet is at most 0.2 s old, and comes with the first computing.
// Stone that lies on no ground (in a bucket, in the truck's body, falling) is no tile and no component: each machine says how full it is
// and how much falls from it (engine.ts).
import type { At, Data, Named, Read, Use } from '@leitbild/scenario'
import type { Quarry } from './place.ts'

/** Squares along a tile: as the laws wake and rest their ground. */
export const TILE = 16
export const TILE_IS = 'quarry/tile'
/** Steps of the session between two tellings of the tiles while stone moves, and of where the stone lies. */
const EVERY = 2, HEAPS = 10
/** What a tile holds to be part of a heap, and what a heap holds to be told, t. */
const SOME = 0.02, LEAST = 0.1

/** A heap as the ground tells it: the middle of its weight, what it weighs, and how deep its stone lies at most. */
export type Lies = { readonly at: { readonly lon: number; readonly lat: number }; readonly tonnes: number; readonly high: number }
export type ToldOfGround = { readonly takesIn: Named<Use>; readonly variables: Named<Named<Data>> }
export type GroundTold = ReturnType<typeof groundTold>

/** `into`: the full name of the component the tiles are taken into. */
export const groundTold = (quarry: Quarry, into: string) => {
  const { ground } = quarry.yard, { long, wide, cell, floor } = ground, [X, Y] = quarry.layout.corner, per = Math.round(1 / ground.step)
  if (long % TILE !== 0 || wide % TILE !== 0) throw new Error(`The ground has ${long} by ${wide} squares, which is no whole number of tiles of ${TILE}`)
  const across = long / TILE, rows = wide / TILE, side = TILE * cell
  /** The ground as it was last told: at first as the place's file lays it. */
  const told = Int32Array.from(quarry.began)
  /** Which tiles are components. */
  const there = new Uint8Array(across * rows)
  let seen = -1, lies: readonly Lies[] | undefined, liesOf = -1
  const called = (tile: number): string => `tile-${tile % across}-${Math.floor(tile / across)}`
  const first = (tile: number): number => Math.floor(tile / across) * TILE * long + (tile % across) * TILE
  /** A tile's corner on the earth, and the way its rows run. */
  const corner = (tile: number): At => {
    const { lon, lat, turn } = quarry.onEarth({ x: X + (tile % across) * side, y: Y + Math.floor(tile / across) * side, z: 0, yaw: 0 })
    return { lon, lat, turn }
  }
  return {
    called, tiles: across * rows,
    /** Where it goes on with what was kept: the tiles that are there, each as it was told. */
    adopt(read: Read, ground: string): void {
      // Where the stone lies is told again as it was told, and worked out anew at the same steps as in a session that went on.
      const was = (read.component(ground)?.variables['stone lies'] as { readonly list?: Data } | undefined)?.list
      if (Array.isArray(was)) lies = was as unknown as readonly Lies[]
      for (let tile = 0; tile < there.length; tile++) {
        const heights = read.component(`${into}/${called(tile)}`)?.variables.heights
        if (heights === undefined) continue
        there[tile] = 1
        if (!Array.isArray(heights) || heights.length !== TILE * TILE) continue
        for (let row = 0, from = first(tile), k = 0; row < TILE; row++, from += long) for (let i = from; i < from + TILE; i++, k++) told[i] = floor[i]! + Math.round((heights[k] as number) * per)
      }
    },
    /** The tiles that lie otherwise than they were last told. While stone moves they are told on every second step of the session
     *  and no oftener, counted from the session's beginning, so that a session that was kept tells them at the same steps as one that
     *  went on; when the stone has come to rest, at once; and `exact`, before the session keeps or rests, whenever that is. */
    tell(read: Read, step: number, exact: boolean): ToldOfGround {
      const takesIn: { [name: string]: Use } = {}, variables: { [name: string]: Named<Data> } = {}
      if (ground.changed === seen || !(exact || ground.still || step % EVERY === 0)) return { takesIn, variables }
      const now = ground.heights
      for (let tile = 0; tile < there.length; tile++) {
        let differs = false
        for (let row = 0, from = first(tile); row < TILE && !differs; row++, from += long) for (let i = from; i < from + TILE; i++) if (now[i] !== told[i]) { differs = true; break }
        if (!differs) continue
        const heights: number[] = []
        for (let row = 0, from = first(tile); row < TILE; row++, from += long) for (let i = from; i < from + TILE; i++) { told[i] = now[i]!; heights.push((now[i]! - floor[i]!) / per) }
        // One that somebody took out is taken in again, as it lies now.
        if (there[tile] && read.component(`${into}/${called(tile)}`) !== undefined) variables[`${into}/${called(tile)}`] = { heights }
        else { there[tile] = 1; takesIn[called(tile)] = { of: TILE_IS, at: corner(tile), variables: { heights } } }
      }
      seen = ground.changed
      return { takesIn, variables }
    },
    /** The tiles that are there, each as it lies now: before the session keeps or rests. One that is not there yet is taken in when
     *  the engine next computes, here and where a session starts from what was kept. */
    exact(): Named<Named<Data>> {
      const now = ground.heights, variables: { [name: string]: Named<Data> } = {}
      for (let tile = 0; tile < there.length; tile++) {
        if (!there[tile]) continue
        let differs = false
        for (let row = 0, from = first(tile); row < TILE && !differs; row++, from += long) for (let i = from; i < from + TILE; i++) if (now[i] !== told[i]) { differs = true; break }
        if (!differs) continue
        const heights: number[] = []
        for (let row = 0, from = first(tile); row < TILE; row++, from += long) for (let i = from; i < from + TILE; i++) { told[i] = now[i]!; heights.push((now[i]! - floor[i]!) / per) }
        variables[`${into}/${called(tile)}`] = { heights }
      }
      return variables
    },
    /** Where the stone lies, heap by heap, the heaviest first: tiles that hold stone and touch are one heap. It is worked out anew on
     *  every tenth step of the session while the ground changes, and when the stone has come to rest. */
    lies(step: number, tonne: number): readonly Lies[] {
      if (lies !== undefined && (liesOf === ground.changed || !(ground.still || step % HEAPS === 0))) return lies
      const now = ground.heights, holds = new Float64Array(there.length), east = new Float64Array(there.length), north = new Float64Array(there.length), top = new Int32Array(there.length)
      for (let i = 0; i < now.length; i++) {
        const units = now[i]! - floor[i]!
        if (units <= 0) continue
        const x = i % long, y = (i - x) / long, tile = Math.floor(y / TILE) * across + Math.floor(x / TILE)
        holds[tile]! += units; east[tile]! += units * (x + 0.5); north[tile]! += units * (y + 0.5)
        if (units > top[tile]!) top[tile] = units
      }
      const heaps: Lies[] = [], counted = new Uint8Array(there.length), least = SOME / tonne
      for (let begins = 0; begins < there.length; begins++) {
        if (counted[begins] || holds[begins]! <= least) continue
        let units = 0, a = 0, b = 0, high = 0
        const next = [begins]
        counted[begins] = 1
        while (next.length > 0) {
          const tile = next.pop()!, p = tile % across, q = (tile - p) / across
          units += holds[tile]!; a += east[tile]!; b += north[tile]!; high = Math.max(high, top[tile]!)
          for (let dq = -1; dq <= 1; dq++) for (let dp = -1; dp <= 1; dp++) {
            const u = p + dp, v = q + dq, other = v * across + u
            if (u < 0 || v < 0 || u >= across || v >= rows || counted[other] || holds[other]! <= least) continue
            counted[other] = 1; next.push(other)
          }
        }
        if (units * tonne < LEAST) continue
        const { lon, lat } = quarry.onEarth({ x: X + a / units * cell, y: Y + b / units * cell, z: 0, yaw: 0 })
        heaps.push({ at: { lon: +lon.toFixed(7), lat: +lat.toFixed(7) }, tonnes: +(units * tonne).toFixed(1), high: +(high / per).toFixed(2) })
      }
      liesOf = ground.changed
      return lies = heaps.sort((one, other) => other.tonnes - one.tonnes)
    },
    /** A tile whose heights are not as the engine last told them: somebody set them. */
    setByOther(read: Read): string | undefined {
      for (let tile = 0; tile < there.length; tile++) {
        if (!there[tile]) continue
        const name = `${into}/${called(tile)}`, heights = read.component(name)?.variables.heights
        if (heights === undefined) continue
        if (!Array.isArray(heights) || heights.length !== TILE * TILE) return `"heights" of ${name}`
        for (let row = 0, from = first(tile), k = 0; row < TILE; row++, from += long) for (let i = from; i < from + TILE; i++, k++) if (Math.round((heights[k] as number) * per) !== told[i]! - floor[i]!) return `"heights" of ${name}`
      }
      return undefined
    },
  }
}
