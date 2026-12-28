// Where the two machines of a quarry stand on its ground, and what that does to loose stone: a machine is in the way. The laws' ground knows
// no machine, and lets stone lie and slide where one stands; here the squares under a machine are held while the ground slides. Nothing
// slides into them, so stone piles up against the machine; and what lies there already lies still, until the machine has gone. Stone that
// comes down on a machine and not in a truck's body slides off it, onto the nearest square beside it.
// The squares under a machine are worked out anew only when its pose is another; nothing of this is kept, since the pose says it all.
import type { Ground } from '@leitbild/workplace'
import { TILE } from './ground.ts'

/** Higher than any ground lies, in its units: 10 km. No stone climbs it, and as the floor is as high there, none leaves it. */
const HELD = 1e9

/** An upright box seen from above: its middle, how it is turned, and half of how long and how wide it is. */
export type Flat = { readonly x: number; readonly y: number; readonly yaw: number; readonly a: number; readonly b: number }
/** A machine in the way. `pose`: all the numbers that `boxes` follows from. `boxes`: what it is made of near the ground, in the place's own metres. */
export type InTheWay = { pose(): readonly number[]; boxes(pose: readonly number[]): readonly Flat[] }
/** Boxes that lie along one line from a point, as the laws' values give a hull: five numbers each, from where to where along it, half of how wide, and how low and how high. */
export const along = (hull: readonly number[], x: number, y: number, yaw: number): Flat[] => Array.from({ length: hull.length / 5 }, (_, k) => {
  const from = hull[5 * k]!, to = hull[5 * k + 1]!, middle = (from + to) / 2
  return { x: x + middle * Math.cos(yaw), y: y + middle * Math.sin(yaw), yaw, a: (to - from) / 2, b: hull[5 * k + 2]! }
})

/** `corner`: the ground's, in the place's own metres. */
export const outlines = (ground: Ground, corner: readonly [number, number], machines: readonly InTheWay[]) => {
  const { long, wide, cell, floor, heights } = ground, tiles = Math.ceil(long / TILE), rows = Math.ceil(wide / TILE)
  /** How many machines stand on each square: two may meet on one. */
  const on = new Uint8Array(long * wide)
  /** The last count of squares that came upon a square, so that each is counted once. */
  const met = new Uint32Array(long * wide)
  let counts = 0
  /** The squares under a machine, each once. */
  const under = (boxes: readonly Flat[]): Int32Array => {
    const all: number[] = [], count = ++counts
    for (const { x, y, yaw, a, b } of boxes) {
      const c = Math.cos(yaw) * a, s = Math.sin(yaw) * a, X = x - corner[0], Y = y - corner[1]
      ground.strip([X - c, Y - s], [X + c, Y + s], 2 * b, i => { if (met[i] !== count) { met[i] = count; all.push(i) } })
    }
    return Int32Array.from(all)
  }
  const stand = machines.map(machine => { const pose = machine.pose(), squares = under(machine.boxes(pose)); for (const i of squares) on[i]!++; return { machine, pose, squares } })
  /** What the squares under the machines hold while they are held up. */
  let high = new Int32Array(0), hard = new Int32Array(0)
  /** The ground works only where something moved. Where a machine has gone, the stone beside it may slide again. */
  const wake = (i: number): void => {
    const x = i % long, y = (i - x) / long, { next } = ground.state
    for (let q = Math.max(0, Math.floor((y - 1) / TILE)); q <= Math.min(rows - 1, Math.floor((y + 1) / TILE)); q++) for (let p = Math.max(0, Math.floor((x - 1) / TILE)); p <= Math.min(tiles - 1, Math.floor((x + 1) / TILE)); p++) next[q * tiles + p] = 1
  }
  return {
    /** The machines have gone on by a step: where they stand now. */
    moved(): void {
      const gone: Int32Array[] = []
      for (const one of stand) {
        const pose = one.machine.pose()
        if (pose.every((x, k) => x === one.pose[k])) continue
        for (const i of one.squares) on[i]!--
        gone.push(one.squares)
        one.pose = pose; one.squares = under(one.machine.boxes(pose))
        for (const i of one.squares) on[i]!++
      }
      for (const squares of gone) for (const i of squares) if (on[i] === 0) wake(i)
    },
    /** The middle of the nearest square that no machine stands on, where one stands at a point; nothing where none does. */
    beside(x: number, y: number): readonly [number, number] | undefined {
      const at = ground.at(x - corner[0], y - corner[1])
      if (at < 0 || on[at] === 0) return undefined
      const p = at % long, q = (at - p) / long
      let near: readonly [number, number] | undefined, least = Infinity
      // Rings of squares about it, until no ring further out can hold a nearer one.
      for (let r = 1; r < Math.max(long, wide) && r * r < least; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a += Math.abs(b) === r ? 1 : 2 * r) {
        const u = p + a, v = q + b, far = a * a + b * b
        if (far < least && u >= 0 && v >= 0 && u < long && v < wide && on[v * long + u] === 0) { least = far; near = [corner[0] + (u + 0.5) * cell, corner[1] + (v + 0.5) * cell] }
      }
      return near
    },
    /** Lets the ground slide with the machines in the way. How deep the stone lies under them is the same before and after. */
    around(slide: () => void): void {
      // Where nothing is loose nothing slides, and nobody has to be held out.
      if (ground.still) return slide()
      const many = stand.reduce((sum, { squares }) => sum + squares.length, 0)
      if (high.length < many) { high = new Int32Array(many); hard = new Int32Array(many) }
      let k = 0
      for (const { squares } of stand) for (let n = 0; n < squares.length; n++, k++) { const i = squares[n]!; high[k] = heights[i]!; hard[k] = floor[i]!; heights[i] = floor[i] = HELD }
      slide()
      // Backwards: a square that two machines stand on was held up twice, and its own height was read the first time.
      for (let m = stand.length - 1; m >= 0; m--) { const { squares } = stand[m]!; for (let n = squares.length - 1; n >= 0; n--) { const i = squares[n]!; k--; heights[i] = high[k]!; floor[i] = hard[k]! } }
    },
  }
}
