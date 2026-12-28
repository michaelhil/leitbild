// Where the two machines of a quarry stand on its ground, and what that does to loose stone: a machine is in the way. The laws' ground knows
// no machine, and lets stone lie and slide where one stands; here the squares under a machine are held while the ground slides. Nothing
// slides into them, so stone piles up against the machine; and what lies there already lies still, until the machine has gone. Stone that
// comes down on a machine and not in a truck's body slides off it, onto the nearest square beside it.
import type { Box, Ground } from '@leitbild/workplace'
import { TILE } from './ground.ts'

/** Higher than any ground lies, in its units: 10 km. No stone climbs it, and as the floor is as high there, none leaves it. */
const HELD = 1e9

/** `boxes`: what each machine is made of near the ground, as it stands now, in the place's own metres. `corner`: the ground's. */
export const outlines = (ground: Ground, corner: readonly [number, number], boxes: () => readonly Box[]) => {
  const { long, wide, cell, floor } = ground, tiles = Math.ceil(long / TILE), rows = Math.ceil(wide / TILE)
  const under = (now: readonly Box[]): Set<number> => {
    const all = new Set<number>()
    for (const { x, y, yaw, a, b } of now) {
      const c = Math.cos(yaw) * a, s = Math.sin(yaw) * a, X = x - corner[0], Y = y - corner[1]
      ground.strip([X - c, Y - s], [X + c, Y + s], 2 * b, i => all.add(i))
    }
    return all
  }
  let stand = boxes(), held = under(stand)
  /** The ground works only where something moved. Where a machine has gone, the stone beside it may slide again. */
  const wake = (i: number): void => {
    const x = i % long, y = (i - x) / long, { next } = ground.state
    for (let q = Math.max(0, Math.floor((y - 1) / TILE)); q <= Math.min(rows - 1, Math.floor((y + 1) / TILE)); q++) for (let p = Math.max(0, Math.floor((x - 1) / TILE)); p <= Math.min(tiles - 1, Math.floor((x + 1) / TILE)); p++) next[q * tiles + p] = 1
  }
  return {
    /** Whether a machine stands on a square. */
    holds: (i: number): boolean => held.has(i),
    /** The machines have gone on by a step: where they stand now. */
    moved(): void {
      const now = boxes(), was = held
      if (now.every((box, k) => { const old = stand[k]!; return box.x === old.x && box.y === old.y && box.yaw === old.yaw && box.a === old.a && box.b === old.b })) return
      stand = now; held = under(now)
      for (const i of was) if (!held.has(i)) wake(i)
    },
    /** The middle of the nearest square that no machine stands on, where one stands at a point; nothing where none does. */
    beside(x: number, y: number): readonly [number, number] | undefined {
      const at = ground.at(x - corner[0], y - corner[1])
      if (at < 0 || !held.has(at)) return undefined
      const p = at % long, q = (at - p) / long
      let near: readonly [number, number] | undefined, least = Infinity
      // Rings of squares about it, until no ring further out can hold a nearer one.
      for (let r = 1; r < Math.max(long, wide) && r * r < least; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a += Math.abs(b) === r ? 1 : 2 * r) {
        const u = p + a, v = q + b, far = a * a + b * b
        if (far < least && u >= 0 && v >= 0 && u < long && v < wide && !held.has(v * long + u)) { least = far; near = [corner[0] + (u + 0.5) * cell, corner[1] + (v + 0.5) * cell] }
      }
      return near
    },
    /** Lets the ground slide with the machines in the way. How deep the stone lies under them is the same before and after. */
    around(slide: () => void): void {
      const { heights } = ground, was = Array.from(held, i => [i, heights[i]!, floor[i]!] as const)
      for (const [i] of was) heights[i] = floor[i] = HELD
      slide()
      for (const [i, height, hard] of was) { heights[i] = height; floor[i] = hard }
    },
  }
}
