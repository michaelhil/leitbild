// A special place's quays and pits (./register.ts), cut into the sheets of a square before its roads are laid: a quay is a deck, level or evenly sloping, with a wall and a coping
// wherever water lies against its edge; a pit is the sea. The wall runs along the ring as it is told, not along the cells of the ground, so a straight quay is straight.
import type { P } from "./data.ts"; import type { Deck } from "./make.ts"; import { at, fill, HALF, inn, S, sheet } from "./region.ts";
/** m: how wide the coping is, which covers where the ground falls away behind the wall, and how far it stands out over the water; how far off water still lies against the edge, since the map's shore and a told edge differ; and the longest piece of wall. */
const COPING = 2.4, OUT = .15, NEAR = 3.5, PIECE = 4;
/** Which cells of a sheet of ground, `step` m wide and counted from `x0`, `z0`, lie at a quay's wall. A coarse cell there would slope from the deck to the sea bed through the wall, so it is drawn in steps of a metre or less (./squares.ts), as all the ground is near the eye, and the coping covers where it falls away. */
export function atWall(copings: readonly { line: P[]; half: number }[], x0: number, z0: number, step: number): (a: number, b: number) => boolean {
  const cells = new Set<string>(); for (const { line: [a, e], half } of copings) { const L = Math.hypot(e![0] - a![0], e![1] - a![1]) || 1, u = [(e![0] - a![0]) / L, (e![1] - a![1]) / L] as const, by = half + 1.5; for (let s = -by; s < L + by + 1; s++) for (let d = -by; d <= by; d += .9) cells.add(Math.floor((a![0] + u[0] * s - u[1] * d - x0) / step) + "/" + Math.floor((a![1] + u[1] * s + u[0] * d - z0) / step)); }
  return (a, b) => cells.has(a + "/" + b);
}
/** `rings` of each in the square's own metres. Marks the decks and the water in `raw` and `wet`. `dug`: the cells where the sea is deep, whatever the survey or a road says; `walls`: the copings, as decks one stands on, each with the water on the left of its line as one looks along it from above. */
export function quays(areas: readonly { told?: { up: readonly [number, number] } | "water"; rings: P[][] }[], raw: Float32Array, wet: Uint8Array): { deck: Uint8Array; dug: Set<number>; walls: Deck[] } {
  const told = areas.filter((a) => a.told) /* a cell keeps the number of its deck in one byte, and a square of a town has more areas than that */, deck = sheet(), dug = new Set<number>(), walls: Deck[] = [], sea = (c: number) => wet[c] === 1 || raw[c]! < .35, dig = (c: number) => { deck[c] = 0; wet[c] = 1; dug.add(c); };
  // a deck's height runs evenly from its ring's first corner to its second, and stays as it is beyond them; a cell knows which deck it lies in
  const slopes = told.map(({ told: is, rings }) => { if (!is || is === "water") return () => 0; const [[ax, az], [bx, bz]] = rings[0] as [P, P], [lo, hi] = is.up, dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz; return ([x, z]: P) => lo + (hi - lo) * Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)); });
  told.forEach(({ told: is, rings }, k) => { if (is && is !== "water") fill(rings, (c) => { deck[c] = k + 1; raw[c] = slopes[k]!([c % S - HALF + .5, Math.floor(c / S) - HALF + .5]); wet[c] = 0; }); }); for (const q of told) if (q.told === "water") fill(q.rings, dig);
  // the water lies outside a quay's ring, and inside a pit's
  for (const { told: is, rings } of told) if (is) for (const r of rings) {
    const turns = (is === "water" ? -1 : 1) * Math.sign(r.reduce((a, p, k) => { const q = r[(k + 1) % r.length]!; return a + p[0] * q[1] - q[0] * p[1]; }, 0));
    r.forEach((a, k) => {
      const b = r[(k + 1) % r.length]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .05) return; const n = Math.max(1, Math.round(L)), u: P = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], o: P = [u[1] * turns, -u[0] * turns], spot = (s: number, off: number): P => [a[0] + u[0] * s + o[0] * off, a[1] + u[1] * s + o[1] * off];
      // which quay ends at each metre of the edge, where water lies against it
      const wall = Array.from({ length: n }, (_, m) => { const s = (m + .5) * L / n, land = spot(s, -.9); if (!inn(land, 1) || !deck[at(...land)]) return 0; for (let d = .5; d <= NEAR; d++) { const p = spot(s, d); if (!inn(p, 1)) return 0; const c = at(...p); if (deck[c]) { if (d < 1) continue; return 0; } if (sea(c)) return deck[at(...land)]!; } return 0; });
      wall.forEach((is, m) => { if (is) for (let d = .25; d < NEAR; d += .5) { const c = at(...spot((m + .5) * L / n, d)); if (!deck[c]) dig(c); } });
      // where the quay goes on round the corner the coping goes on into it; at a corner over the water it ends with the wall it meets
      const past = (s: number) => { const p = spot(s, -.9); return inn(p, 1) && deck[at(...p)] ? COPING : OUT; };
      for (let m = 0; m < n; m++) { const from = m, by = wall[m]; if (!by) continue; while (m + 1 < n && wall[m + 1] === by && (m + 1) % PIECE) m++; const s0 = from * L / n - (from ? 0 : past(-.9)), s1 = (m + 1) * L / n + (m + 1 < n ? 0 : past(L + .9)); const ends: [P, P] = [spot(s0, OUT - COPING / 2), spot(s1, OUT - COPING / 2)], line = turns < 0 ? ends.toReversed() as [P, P] : ends, high = slopes[by - 1]!; walls.push({ line, kind: "quay", width: COPING, y0: high(line[0]), y1: high(line[1]) }); }
    });
  }
  return { deck, dug, walls };
}
