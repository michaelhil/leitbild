// The fuel, the control rods and their shafts. Sizes are in params/core.toml. In the middle row three assemblies are drawn with single rods where the cut opens them,
// and the one that is lifted has all its rods; the others are closed bodies. Rods and shafts are drawn as they stand when they are quite out.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { bar } from "../../../generator/lattice.ts";
import { ringOf } from "../../../generator/skin.ts";
import { type Place, among, block, clusters, isSlot, middle, places, tube } from "./lib/grid.ts";

const ROD = 6, TUBE = 8, HOT = ["fuel_low", "fuel_middle", "fuel_top"] as const;
/** Heights at which the three colours of the fuel meet. */
const thirds = (c: Ctx): [number, number][] => { const long = c.p("core.heated"), [low, top] = c.arr("assembly.body") as Vec2; return [[low, -2 * long / 3], [-2 * long / 3, -long / 3], [-long / 3, top]]; };
const set = (c: Ctx, m: Mesh, p: Place) => { const [x, y] = middle(c, p); return c.kit.translate(m, [x, y, 0]); };
const upright = (c: Ctx, r: number, z0: number, z1: number, x: number, y: number, n = ROD) => c.kit.translate(bar(r, z1 - z0, n), [x, y, z0]);
const slab = (c: Ctx, half: Vec2, z0: number, z1: number, x = 0, y = 0) => c.kit.translate(c.kit.box(2 * half[0], 2 * half[1], z1 - z0), [x, y, z0]);

/** The places of the guide tubes in the square of 17 by 17, counted from its middle: [column, row]. */
const guides = (c: Ctx): Place[] => (c.arr("assembly.guides") as Place[]).flatMap(([a, b]) => [[a, b], [-a, b], [a, -b], [-a, -b]] as Place[]).filter((p, i, all) => all.findIndex((q) => q[0] === p[0] && q[1] === p[1]) === i);
/** Those of the middle row, where the cut goes through: the control rods that are drawn. */
const comb = (c: Ctx): number[] => guides(c).filter(([a, b]) => b === 0 && a !== 0).map(([a]) => a * c.p("assembly.pitch"));
/** Fuel rods in these rows, from one height to another. */
function rods(c: Ctx, rows: number[], z0: number, z1: number): Mesh[] {
  const n = c.p("assembly.reach"), p = c.p("assembly.pitch"), r = c.p("core.rod") / 2, taken = among(guides(c));
  return rows.flatMap((b) => Array.from({ length: 2 * n + 1 }, (_, i) => i - n).filter((a) => !taken([a, b])).map((a) => upright(c, r, z0, z1, a * p, b * p)));
}
const tubes = (c: Ctx, of: Place[], n: number): Mesh[] => { const [ro, ri] = c.arr("assembly.tube") as Vec2, p = c.p("assembly.pitch"), [z0, z1] = c.arr("assembly.body") as Vec2; return of.map(([a, b]) => c.kit.translate(ringOf(c.kit, ri, ro, z0, z1, n), [a * p, b * p, 0])); };
const upper = (c: Ctx) => { const h = c.p("assembly.half"), i = c.p("assembly.opening"), [z0, z1] = c.arr("assembly.top") as Vec2; return tube(c.kit, h, i, z0, z1); };
/** The lower end: a plate on four feet. */
const lower = (c: Ctx) => { const h = c.p("assembly.half"), [z0, z1] = c.arr("assembly.bottom") as Vec2, f = c.p("assembly.foot"), at = h - f; return [slab(c, [h, h], z1, (c.arr("assembly.body") as Vec2)[0]), ...[[at, at], [-at, at], [at, -at], [-at, -at]].map(([x, y]) => slab(c, [f, f], z0, z1, x, y))]; };
const heights = (c: Ctx) => c.arr("assembly.grids") as number[];

export const components: GroupModule["components"] = {
  C_fuel(c) {
    const k = c.kit, all = places(c), rodded = among(clusters(c)), slot = isSlot(c), open = among(c.arr("core.open") as Place[]), one = among([c.arr("core.lifted") as Vec2]), h = c.p("assembly.half"), p = c.p("assembly.pitch"), n = c.p("assembly.rows"), [y0, y1] = c.arr("core.slot_back") as Vec2, play = c.p("rods.play"), post = c.p("rods.post") + play, thin = c.p("rods.thick") / 2 + play;
    const cut = Array.from({ length: n }, (_, b) => b), behind = (n - 1 + 1 / 2) * p, before = p / 2 + c.p("assembly.skin"), rest = all.filter((q) => !one(q) && !slot(q)), third = thirds(c), [foot] = c.arr("assembly.bottom") as Vec2;
    const body = (q: Place, from: number, z1: number): Mesh[] => {
      const z0 = open(q) || from > third[0]![0] ? from : foot;   // a closed body stands on the plate itself
      if (open(q)) return [...rods(c, cut, z0, z1), slab(c, [h, (h - behind) / 2], z0, z1, 0, (h + behind) / 2), slab(c, [h, (h - before) / 2], z0, z1, 0, -(h + before) / 2)];
      if (!rodded(q)) return [slab(c, [h, h], z0, z1)];
      return [q[1] === 0 ? block(k, [h, h], z0, z1, comb(c).map((x) => [[x, 0], [thin, thin]] as const)) : tube(k, h, post, z0, z1)];
    };
    const backs = all.filter(slot), [end0, end1] = c.arr("assembly.top") as Vec2, sheet = c.p("assembly.skin") / 2, strips = heights(c).flatMap((z) => cut.slice(1).map((b) => slab(c, [h, sheet], z, z + c.p("assembly.grid"), 0, (b - 1 / 2) * p)));
    return [
      ...HOT.map((name, i) => k.part(name, ...rest.flatMap((q) => body(q, ...third[i]!).map((m) => set(c, m, q))), ...backs.map((q) => set(c, slab(c, [h, (y1 - y0) / 2], ...third[i]!, 0, (y0 + y1) / 2), q)))),
      k.part("nozzle_steel", ...rest.map((q) => set(c, upper(c), q)), ...backs.map((q) => set(c, slab(c, [h, (y1 - y0) / 2], end0, end1, 0, (y0 + y1) / 2), q)), ...rest.filter((q) => open(q)).flatMap((q) => [...tubes(c, [...comb(c).map((x) => [Math.round(x / p), 0] as Place), [0, 0]], TUBE), ...strips].map((m) => set(c, m, q))), ...rest.filter((q) => open(q)).map((q) => set(c, slab(c, [h, h], foot, third[0]![0]), q))),
    ];
  },
  C_fuel_assembly(c) {
    const k = c.kit, q = c.arr("core.lifted") as Vec2, n = c.p("assembly.reach"), rows = Array.from({ length: 2 * n + 1 }, (_, i) => i - n), h = c.p("assembly.half"), inner = h - c.p("assembly.skin"), third = thirds(c);
    const bands = heights(c).map((z) => tube(k, h, inner, z, z + c.p("assembly.grid")));
    return [...HOT.map((name, i) => k.part(name, ...rods(c, rows, ...third[i]!).map((m) => set(c, m, q)))), k.part("nozzle_steel", ...[upper(c), ...lower(c), ...bands, ...tubes(c, [...guides(c), [0, 0]], ROD)].map((m) => set(c, m, q)))];
  },
  C_rods_back: (c) => cluster(c, (j) => j >= 0), C_rods_front: (c) => cluster(c, (j) => j < 0),
  C_shafts_back: (c) => shafts(c, (j) => j >= 0), C_shafts_front: (c) => shafts(c, (j) => j < 0),
};
/** Rods with their spider: four beside one another at the cut, elsewhere one that stands for all. */
function cluster(c: Ctx, mine: (j: number) => boolean) {
  const k = c.kit, up = c.p("rods.travel"), [z0, z1] = c.arr("rods.ends") as Vec2, [half, w, s0] = c.arr("rods.spider") as Vec3;
  const row = [...comb(c).map((x) => upright(c, c.p("rods.thick") / 2, z0, z1, x, 0)), slab(c, [half, w], s0, z1)], single = [upright(c, c.p("rods.post"), z0, z1, 0, 0), slab(c, [half, w], s0, z1), slab(c, [w, half], s0, z1)];
  return k.part("rod_dark", ...clusters(c).filter(([, j]) => mine(j)).flatMap((q) => (q[1] === 0 ? row : single).map((m) => k.translate(set(c, m, q), [0, 0, up]))));
}
function shafts(c: Ctx, mine: (j: number) => boolean) {
  const k = c.kit, [r, z0, z1] = c.arr("shafts.size") as Vec3, one = k.translate(bar(r, z1 - z0, TUBE), [0, 0, z0 + c.p("rods.travel")]);
  return k.part("shaft_steel", ...clusters(c).filter(([, j]) => mine(j)).map((q) => set(c, one, q)));
}
