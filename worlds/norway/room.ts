// Room for a standing car (owner, 20 December 2026, after a tree grew through a parked car at Lillehammer): a parked car stands only where its
// whole footprint, with a margin (rules.ts REGION.parked.margin), is free of building walls as drawn, tree trunks, lamp posts and poles, and
// other parked cars. The car is a guess, so it gives way to what is already there: the tree stays and the car is left out.
// One test for every place a car is put (car parks, paved yards, kerbs, drives, homes). It reads only what a plan holds of its kilometre and
// the halo round it, and two cars decide between them by their own places alone, so a car near an edge comes out the same from either side.
// Type imports only: plants.ts takes TRUNK from here, and the page should not carry the builder's code with it.
import type { P } from "./data.ts";

/** A trunk's thickness as a share of its crown's width, as plants.ts draws it (`plant`: small and big trees, birch and pine one size); how
 * much wider it stands at its very foot; and how much narrower or wider than its crown's width a plant is drawn, each way (`Growth`). */
export const TRUNK = { birch: .0125, pine: .0135, big: .019, small: .021, foot: 1.5, scale: [.9, 1.15] } as const;
/** The plan's kinds of plant, in its order (squares.ts prepare): 0 leaf, 1 birch, 2 spruce, 3 pine; 4 (a clump) has no trunk. */
const thick = [TRUNK.small, TRUNK.birch, TRUNK.small, TRUNK.pine];
/** m: the radius of a trunk at its foot, the thickest the page draws it (`K` the plan's kind, `wide` the crown's width); 0 for a clump. */
export const trunkAt = (K: number, wide: number) => K < 0 || K > 3 ? 0 : TRUNK.foot * thick[K]! * TRUNK.scale[1] * wide;

/** A box lying on the ground: its middle, the unit along its first half size, and its half sizes (across and along, for a car). */
export interface Foot { c: P; u: P; hu: number; hv: number }
/** How far a point lies outside a box (less than nothing: inside, by so much). */
export const outside = (b: Foot, p: P) => { const dx = p[0] - b.c[0], dz = p[1] - b.c[1], a = Math.abs(dx * b.u[0] + dz * b.u[1]) - b.hu, c = Math.abs(dz * b.u[0] - dx * b.u[1]) - b.hv; return a > 0 || c > 0 ? Math.hypot(Math.max(a, 0), Math.max(c, 0)) : Math.max(a, c); };
/** How far apart two boxes lie along the axis that parts them best (less than nothing: they overlap, by so much). Exact where they overlap;
 * where they are apart, never more than the true distance, so a gap below the margin is never missed. */
export const apart = (a: Foot, b: Foot) => { let most = -Infinity; for (const ax of [a.u, [-a.u[1], a.u[0]], b.u, [-b.u[1], b.u[0]]] as P[]) { const r = (q: Foot) => q.hu * Math.abs(ax[0] * q.u[0] + ax[1] * q.u[1]) + q.hv * Math.abs(ax[1] * q.u[0] - ax[0] * q.u[1]); most = Math.max(most, Math.abs((b.c[0] - a.c[0]) * ax[0] + (b.c[1] - a.c[1]) * ax[1]) - r(a) - r(b)); } return most; };

/** m: the cells walls, trunks and posts are kept in, to find what stands near a car (any size works: a car looks into every cell its reach touches). */
const CELL = 8;
const key = (i: number, j: number) => (j + 4096) * 8192 + i + 4096;
/** What stands on the ground and stays where it is: walls as boxes, trunks and posts as circles (middle and radius). */
export class Room {
  private walls = new Map<number, Foot[]>(); private discs = new Map<number, number[]>();
  constructor(readonly margin: number) {}
  private cells(x0: number, x1: number, z0: number, z1: number, each: (k: number) => void) { for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) each(key(i, j)); }
  /** A wall as drawn: one box of a building's shape. */
  wall(b: Foot) { const r = Math.hypot(b.hu, b.hv); this.cells(b.c[0] - r, b.c[0] + r, b.c[1] - r, b.c[1] + r, (k) => { (this.walls.get(k) ?? this.walls.set(k, []).get(k)!).push(b); }); return this; }
  /** A trunk or a post: a circle standing at x, z. */
  disc(x: number, z: number, r: number) { if (r <= 0) return this; const k = key(Math.floor(x / CELL), Math.floor(z / CELL)); (this.discs.get(k) ?? this.discs.set(k, []).get(k)!).push(x, z, r); this.reach = Math.max(this.reach, r); return this; }
  /** The largest radius of a disc kept: cells that far round a car are looked into too. */
  private reach = 0;
  /** Whether nothing that stays stands within the margin of this footprint. */
  free(f: Foot) {
    const m = this.margin, R = Math.hypot(f.hu, f.hv) + m; let ok = true;
    this.cells(f.c[0] - R, f.c[0] + R, f.c[1] - R, f.c[1] + R, (k) => { if (!ok) return; for (const w of this.walls.get(k) ?? []) if (apart(f, w) < m) { ok = false; return; } });
    if (!ok) return false;
    this.cells(f.c[0] - R - this.reach, f.c[0] + R + this.reach, f.c[1] - R - this.reach, f.c[1] + R + this.reach, (k) => { if (!ok) return; const d = this.discs.get(k); if (!d) return; for (let n = 0; n < d.length; n += 3) if (outside(f, [d[n]!, d[n + 1]!]) < d[n + 2]! + m) { ok = false; return; } });
    return ok;
  }
}

/** A car that wants to stand: where (its footprint), and its claim against another car: a higher `tier` wins, then the higher `lot`, then
 * the place further east, then north (as ./region.ts `thin`). */
export interface Stand { foot: Foot; tier: number; lot: number }
const wins = (a: Stand, b: Stand) => a.tier !== b.tier ? a.tier > b.tier : a.lot !== b.lot ? a.lot > b.lot : a.foot.c[0] !== b.foot.c[0] ? a.foot.c[0] > b.foot.c[0] : a.foot.c[1] > b.foot.c[1];
/** The cars of `all` that stand: free of what stays (`room`), and with no car that wins over them within the margin, of `all` or of `above`
 * (cars decided before, all of which win). A car that gives way is gone, but the cars it gave way to are only those that are free of what
 * stays: the choice of each car depends on the cars round it alone, never on a chain of them, so any piece of the country that sees the cars
 * round one decides it alike. */
export function standing<T extends Stand>(all: T[], room: Room, above: readonly Stand[] = []): T[] {
  const m = room.margin, open = all.filter((s) => room.free(s.foot)), by = new Map<number, Stand[]>();
  // cells as wide as two cars' half diagonals and the margin: a car that could come within the margin of another has its middle in one of the 3 x 3 cells round it
  const cell = 2 * Math.max(0, ...[...open, ...above].map((s) => Math.hypot(s.foot.hu, s.foot.hv))) + m || 1, at = (s: Stand) => key(Math.floor(s.foot.c[0] / cell), Math.floor(s.foot.c[1] / cell));
  for (const s of [...open, ...above]) { const k = at(s); (by.get(k) ?? by.set(k, []).get(k)!).push(s); }
  return open.filter((s) => { const i = Math.floor(s.foot.c[0] / cell), j = Math.floor(s.foot.c[1] / cell); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) for (const o of by.get(key(i + a, j + b)) ?? []) if (o !== s && wins(o, s) && apart(s.foot, o.foot) < m) return false; return true; });
}
