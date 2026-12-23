// What holds the core: the barrel with the plates under the fuel and the wall round it, and above the fuel the plates, columns and guide tubes that are lifted out.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { arcBlock, bar } from "../../../generator/lattice.ts";
import { Skin, TAU, around } from "../../../generator/skin.ts";
import { type Grid, type Place, among, clusters, isSlot, middle, mirrored, outline, places, plate, round, square, tube, wall } from "./lib/grid.ts";
import { course } from "./lib/ports.ts";
import { nozzleAt } from "./vessel.ts";

const FINE = 96, SMALL = 8;
/** A plate's openings: `at` says what stands in a place. The one where the water is seen is as wide as its square allows. */
const holed = (c: Ctx, at: (p: Place) => Vec2[] | null): Grid => { const slot = isSlot(c), wide = square(c.p("plates.slot")); return { pitch: c.p("core.pitch"), cells: places(c), hole: (p) => slot(p) ? wide : at(p) }; };

function barrel(c: Ctx): Mesh {
  const k = c.kit, s = new Skin(), [ri, ro] = c.arr("barrel.radii") as Vec2, [z0, z1] = c.arr("nozzles.course") as Vec2, low = c.arr("lower.support")[0] as number, [rf, zf, top] = c.arr("barrel.flange") as Vec3, at = nozzleAt(c), [out, weld, end] = c.arr("barrel.sleeve") as Vec3, bore = c.p("nozzles.outlet") / 2;
  const belt = course(s, { inner: ri, outer: ro, z0, z1, at: c.p("nozzles.height"), seg: FINE, count: (c.arr("nozzles.kinds") as number[]).length, nozzle: (q) => at(q).bore === bore ? { bore, out, weld, end } : null, sides: SMALL * 3 });
  const L = ([[ro, low], [ri, low], [ro, zf], [rf, zf], [rf, top], [ri, top]] as Vec2[]).map(([r, z]) => s.circle(r, z, FINE)) as [number[], number[], number[], number[], number[], number[]];
  s.strip(belt.outside.low, L[0]); s.strip(L[0], L[1]); s.strip(L[1], belt.inside.low); s.strip(belt.outside.high, L[2]); s.strip(L[2], L[3]); s.strip(L[3], L[4]); s.strip(L[4], L[5]); s.strip(L[5], belt.inside.high);
  return s.solid(k);
}

export const components: GroupModule["components"] = {
  /** Barrel, the two plates under the fuel, the wall with steps round it and what holds that, the four plates outside, and the foot far below. */
  C_core_barrel(c) {
    const k = c.kit, r = c.p("lower.radius"), near = c.p("lower.near"), hole = round(c.p("plates.hole"), SMALL), grid = holed(c, ([, j]) => Math.abs(j) <= near ? hole : null), [s0, s1] = c.arr("lower.support") as Vec2, [p0, p1] = c.arr("lower.plate") as Vec2;
    const [gap, thick, b0, b1] = c.arr("baffle.wall") as [number, number, number, number], edge = outline(places(c), c.p("core.pitch")), inner = k.offsetOutline(edge, -gap), outer = k.offsetOutline(edge, -gap - thick), t = c.p("baffle.former");
    const y0 = c.p("baffle.open"), a0 = Math.asin(y0 / r), side = Math.max(...outer.map(([x]) => x)), arc = Array.from({ length: FINE / 2 + 1 }, (_, i) => { const q = a0 + (TAU / 2 - 2 * a0) * i / (FINE / 2); return [r * Math.cos(q), r * Math.sin(q)] as Vec2; });
    // the half of a shelf behind the cut: along the barrel, and back along the wall round the fuel
    const back = outer.filter(([, y]) => y > y0).sort((p, q) => Math.atan2(q[1], q[0]) - Math.atan2(p[1], p[0])), shelf: Vec2[] = [...arc, [-side, y0], ...back, [side, y0]];
    const [a, wide, q0, q1] = c.arr("pads.size") as [number, number, number, number], half = wide / a / 2, pad = arcBlock(a, a + c.p("pads.thick"), q0, q1, -half, half, SMALL), [rd, z0, z1] = c.arr("foot.disc") as Vec3, [rc, pitch] = c.arr("foot.columns") as Vec2;
    return k.part("inner_steel", barrel(c), plate(k, grid, r, s0, s1, FINE), plate(k, grid, r, p0, p1, FINE), wall(k, inner, outer, b0, b1), ...(c.arr("baffle.formers") as number[]).flatMap((z) => [0, TAU / 2].map((a) => k.translate(k.rotate(k.extrude(shelf, t), [0, 0, 1], a), [0, 0, z]))),
      around(k, pad, c.p("pads.count"), TAU / SMALL), k.translate(k.cylinder(rd, z1 - z0, { segments: FINE / 2 }), [0, 0, z0]), around(k, k.translate(bar(rc, s0 - z1, SMALL), [pitch, 0, z1]), SMALL, TAU / SMALL / 2));
  },
  /** All in one piece, as it is lifted: the plate on the barrel's flange, the plate on the fuel, columns between them, and a square tube for each cluster. */
  C_upper_internals(c) {
    const k = c.kit, has = among(clusters(c)), way = square(c.p("guides.way")), hole = round(c.p("plates.hole"), SMALL), [r, z0, z1] = c.arr("upper.support") as Vec3, [rp, p0, p1] = c.arr("upper.plate") as Vec3, [out, inn, top] = c.arr("guides.tube") as Vec3, rc = c.p("upper.column");
    const over: Grid = { pitch: c.p("core.pitch"), cells: places(c), hole: (p) => has(p) ? way : null }, guide = tube(k, out, inn, p1, top), column = bar(rc, z0 - p1, SMALL);
    const set = (m: Mesh, p: Place, z = 0) => { const [x, y] = middle(c, p); return k.translate(m, [x, y, z]); };
    return k.part("upper_steel", plate(k, over, r, z0, z1, FINE), plate(k, holed(c, (p) => has(p) ? way : hole), rp, p0, p1, FINE), ...clusters(c).map((p) => set(guide, p)), ...mirrored(c.arr("upper.columns") as Place[]).map((p) => set(column, p, p1)));
  },
};
