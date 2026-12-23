// The vessel with its nozzles, the head and what stands on it, and the concrete round it. Sizes are in params/vessel.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { arcBlock, bar } from "../../../generator/lattice.ts";
import { Skin, type Holes, around, holeWalls, holedRing, pipe, ringOf, turned } from "../../../generator/skin.ts";
import { ball, clusters, among, face, middle, places, round } from "./lib/grid.ts";
import { course, type Nozzle } from "./lib/ports.ts";

const FINE = 96, STUDS = 2, ROUND = 24, SMALL = 8;   // points round the wall, for each stud at the flange, round a nozzle, round a drive
const count = (c: Ctx) => c.p("studs.count");
const studHoles = (c: Ctx, more: Partial<Holes> = {}): Holes => ({ count: count(c), pitch: c.p("studs.pitch"), radius: c.p("studs.hole"), sides: SMALL + STUDS, ...more });
/** Points of a ball's wall from one angle below the level to another, [radius, height]. */
const bowl = (r: number, z: number, from: number, to: number, n: number): Vec2[] => Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return [r * Math.cos(a), z + r * Math.sin(a)]; });

/** What stands in the middle of each eighth of the wall: an outlet or an inlet. */
export const nozzleAt = (c: Ctx) => { const kinds = c.arr("nozzles.kinds") as number[], [o, i] = [c.p("nozzles.outlet") / 2, c.p("nozzles.inlet") / 2], [wide, narrow] = c.arr("nozzles.outside") as Vec2; return (q: number): Nozzle => ({ bore: kinds[q] ? o : i, out: kinds[q] ? wide : narrow, weld: c.p("nozzles.weld"), end: c.p("nozzles.end") }); };

function vessel(c: Ctx) {
  const k = c.kit, s = new Skin(), n = count(c) * STUDS, ri = c.p("shell.inside") / 2, wall = c.p("shell.wall"), zb = c.p("shell.bowl"), rb = ri + c.p("shell.bottom");
  const [z0, z1] = c.arr("nozzles.course") as Vec2, thick = c.p("nozzles.belt"), [top, below, foot] = c.arr("flange.heights") as Vec3, [rf, rs] = c.arr("flange.radii") as Vec2, [rl, zl, zlow] = c.arr("flange.ledge") as Vec3, steep = Math.PI / 2, shallow = wall / ri;
  const joins = (P: Vec2[], seg: number) => P.map(([r, z]) => s.circle(r, z, seg)), chain = (...L: number[][]) => { for (let i = 0; i + 1 < L.length; i++) s.strip(L[i]!, L[i + 1]!); };
  const belt = course(s, { inner: ri, outer: thick, z0, z1, at: c.p("nozzles.height"), seg: FINE, count: (c.arr("nozzles.kinds") as number[]).length, nozzle: nozzleAt(c), sides: ROUND });
  // outside, from the lowest point up to the flange
  const under = bowl(rb, zb, -steep, -shallow, SMALL + 1).slice(1), out = joins([...under, [ri + wall, zb + wall], [ri + wall, z0 - wall / 2]], FINE);
  s.fan(out[0]!, [0, 0, zb - rb]); chain(...out, belt.outside.low);
  const [neck] = joins([[thick, foot]], FINE), rim = joins([[rf, below], [rf, top]], n) as [number[], number[]]; chain(belt.outside.high, neck!); s.zip(neck!, rim[0]); chain(...rim);
  // the upper face with the holes of the studs, the step on which the barrel hangs, and down the inside
  const [seat, step] = joins([[rs, top], [rs, zl]], n) as [number[], number[]]; holeWalls(s, holedRing(s, seat, rim[1], top, studHoles(c)), null, c.p("studs.deep")); chain(seat, step);
  const ledge = joins([[rl, zl], [rl, zlow], [ri, zlow - (ri - rl)]], FINE); s.zip(step, ledge[0]!); chain(...ledge, belt.inside.high);
  const inner = joins(bowl(ri, zb, 0, -steep, SMALL + 2).slice(0, -1), FINE); chain(belt.inside.low, ...inner); s.fan(inner.at(-1)!, [0, 0, zb - ri]);
  // the thin tubes for instruments; they go through the wall, which is not drawn
  const [r, low] = c.arr("shell.tubes") as Vec2, reach = c.p("shell.tubes_reach") * c.p("core.pitch"), three = 1 + STUDS, sticks = places(c).filter(([i, j]) => (i + j + 2 * places(c).length) % three === 0 && Math.hypot(...middle(c, [i, j])) < reach);
  const tubes = sticks.map((p) => { const [x, y] = middle(c, p), z = zb - Math.sqrt(rb * rb - x * x - y * y) + c.p("shell.bottom") / 2; return k.translate(bar(r, z - low, SMALL - STUDS), [x, y, low]); });
  return k.part("vessel_steel", s.solid(k), ...tubes);
}

function head(c: Ctx) {
  const k = c.kit, s = new Skin(), n = count(c) * STUDS, [rf, rs] = c.arr("flange.radii") as Vec2, z0 = c.arr("flange.heights")[0] as number + c.p("rings.high"), z1 = z0 + c.p("head.flange"), zc = c.p("head.middle"), ri = c.p("head.inside"), ro = ri + c.p("head.wall"), [land, lift] = c.arr("head.foot") as Vec2;
  const inside = ball(ri, zc), outside = ball(ro, zc), has = among(clusters(c)), r = c.p("drives.nozzle") - c.p("drives.nozzle_wall") / 2, grid = { pitch: c.p("core.pitch"), cells: places(c), hole: (p: Vec2) => has(p) ? round(r, SMALL) : null };
  const rOut = Math.sqrt(ro * ro - (z1 + lift - zc) ** 2), rIn = ri - c.p("head.wall") / SMALL, C = (q: number, z: number) => s.circle(q, z, n), rings = c.arr("head.rings") as number[];
  const low = C(rs, z0), rim0 = C(rf, z0), rim1 = C(rf, z1), top = C(land, z1), foot = C(rOut, z1 + lift), waist = C(ri, zc), brim = C(rIn, inside(rIn));
  const a = holedRing(s, low, rim0, z0, studHoles(c)), b = holedRing(s, top, rim1, z1, studHoles(c)); holeWalls(s, a, b); s.strip(rim0, rim1); s.strip(top, foot);
  const up = face(s, grid, outside, rings, foot, n), down = face(s, grid, inside, rings, brim, n); up.forEach((L, i) => s.strip(L, down[i]!)); s.strip(brim, waist); s.strip(waist, low);
  // the nozzles of the drives stand in the openings and are welded in
  const end = c.p("drives.from"), pipes = clusters(c).map((p) => { const [x, y] = middle(c, p); return k.translate(ringOf(k, c.p("drives.bore"), c.p("drives.nozzle"), inside(Math.hypot(x, y)) - c.p("head.wall") / STUDS, end, SMALL), [x, y, 0]); });
  return k.part("head_steel", s.solid(k), ...pipes);
}

export const components: GroupModule["components"] = {
  C_vessel: vessel,
  C_closure_head: head,
  /** Two rings in the gap between the flanges. */
  C_head_gaskets(c) { const k = c.kit, z = c.arr("flange.heights")[0] as number, w = c.p("rings.wide"); return k.part("ring_silver", ...(c.arr("rings.radii") as number[]).map((r) => ringOf(k, r, r + w, z, z + c.p("rings.high"), FINE))); },
  /** One turned body for each stud with its nut. */
  C_head_studs(c) {
    const k = c.kit, r = c.p("studs.thick") / 2, [z0, z1, z2, z3] = c.arr("studs.heights") as [number, number, number, number], q = c.p("studs.nut"), one = turned(k, [[0, z0], [r, z0], [r, z1], [q, z1], [q, z2], [r, z2], [r, z3], [0, z3]], SMALL + STUDS, { crease: 50 });
    return k.part("stud_steel", around(k, k.translate(one, [c.p("studs.pitch"), 0, 0]), count(c)));
  },
  /** Closed outlines with a bore for the shaft: how a drive works is not shown here. */
  C_drives(c) {
    const k = c.kit, z0 = c.p("drives.from"), [z1, z2, z3] = c.arr("drives.heights") as Vec3, [a, b, d] = c.arr("drives.radii") as Vec3, bore = c.p("drives.bore"), roof = c.p("drives.roof");
    const one = turned(k, [[0, z3], [d, z3], [d, z2], [b, z2], [b, z1], [a, z1], [a, z0], [bore, z0], [bore, z3 - roof], [0, z3 - roof]], SMALL, { crease: 50 });
    return k.part("drive_paint", ...clusters(c).map((p) => { const [x, y] = middle(c, p); return k.translate(one, [x, y, 0]); }));
  },
  /** A ring over the drives in which the cables gather, the tray that leads them away, and the vent pipe between two drives. */
  C_head_cables(c) {
    const k = c.kit, [ri, ro, z0, z1] = c.arr("cables.ring") as [number, number, number, number], [from, to, half] = c.arr("cables.tray") as Vec3, [r, wall] = c.arr("cables.vent") as Vec2, [x, y] = middle(c, c.arr("cables.vent_place") as Vec2);
    const start = ball(c.p("head.inside") + c.p("head.wall"), c.p("head.middle"))(Math.hypot(x, y)) + r, box = k.translate(k.box(to - from, 2 * half, z1 - z0), [-(from + to) / 2, 0, z0]);
    return [k.part("cable_dark", ringOf(k, ri, ro, z0, z1, FINE / 2), box), k.part("head_steel", pipe(k, [[x, y, start], [x, y, z1 + r], [x + ri, y, z1 + r + wall]], r, r - wall, SMALL))];
  },
  /** The back half only, so that it never hides the vessel. */
  C_pit(c) {
    const [ri, ro, floor, top] = c.arr("pit.wall") as [number, number, number, number], slab = c.p("pit.slab"), a = c.p("pit.ends"), hole = c.p("pit.drain");
    return c.kit.part("concrete", arcBlock(ri, ro, floor - slab, top, a, Math.PI - a, ROUND), arcBlock(hole, ri, floor - slab, floor, a, Math.PI - a, ROUND));
  },
};
