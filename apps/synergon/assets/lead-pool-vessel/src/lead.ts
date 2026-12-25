// The lead as it is drawn: thin sheets behind the cut and colours on the wall, whose upper pieces move with the two surfaces; the lead that fills the gap when the vessel leaks,
// ring by ring; floats that tell of it; beads that run with the lead. Sizes: params/lead.toml. Everything stands behind the cut (Y above 0), for what moves gets no cut face.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { pierced } from "../../../generator/skin.ts";
import { arcBlock, web } from "../../../generator/lattice.ts";
import { BIG, HAND, SMALL, type Place, between, core, dish, eight, floorAt, lathe, look, place, put, ring, round } from "./lib/shapes.ts";

type Notch = { x: number; r: number };
const mirrored = (o: Vec2[]): Vec2[] => o.map(([x, z]): Vec2 => [-x, z]);
/** A thin sheet behind the cut; `still` ones stand further back than those that move. */
const sheet = (c: Ctx, outline: Vec2[], still: boolean): Mesh => { const [y, t, step] = c.arr("lead.sheet") as Vec3; return c.kit.translate(web(outline, t), [0, y + (still ? step : 0) + t / 2, 0]); };
const field = (x0: number, x1: number, z0: number, z1: number): Vec2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** What stands in the cold lead at the cut, seen square on: barrel, shield, heater well, pump, wall; each a little wider than it is. */
function row(c: Ctx) {
  const g = c.p("lead.off"), [, , , barrel] = c.arr("barrel.r") as number[], [, shield, s0, s1] = c.arr("shield.ring") as number[], [well, , wz] = c.arr("heater.well") as Vec3, [pump, , pz] = c.arr("pump.well") as Vec3, hx = (c.arr("places.outer") as Vec3)[0], px = (c.arr("places.pump") as Vec3)[0];
  return { barrel: barrel! + g, shield: shield! + g, s0: s0! - g, s1: s1! + g, h0: hx - well - g, h1: hx + well + g, hz: wz - g, p0: px - pump - g, p1: px + pump + g, pz: pz - g, wall: c.p("vessel.r") - g };
}
/** The edge of a half plate behind the cut from one x to another, round what stands there. */
function front(from: number, to: number, notches: Notch[], y: number): Vec2[] {
  return [[from, y], ...notches.filter((n) => n.x > from && n.x < to).sort((a, b) => a.x - b.x).flatMap(({ x, r: own }) => { const n = HAND / 2, r = own / Math.cos(Math.PI / n / 2), a = Math.asin(y / r); return Array.from({ length: n + 1 }, (_, i): Vec2 => { const q = Math.PI - a - (Math.PI - 2 * a) * i / n; return [x + r * Math.cos(q), r * Math.sin(q)]; }); }), [to, y]];
}
const bow = (r: number, y: number, n: number): Vec2[] => { const a = Math.asin(y / r); return Array.from({ length: n + 1 }, (_, i): Vec2 => { const q = a + (Math.PI - 2 * a) * i / n; return [r * Math.cos(q), r * Math.sin(q)]; }); };
/** Openings that lie wholly behind the cut. */
const behind = (c: Ctx, list: { at: Place; r: number }[]): Vec2[][] => { const [y] = c.arr("lead.sheet") as Vec3; return list.filter(({ at, r }) => at[1] - r > y).map(({ at, r }, i) => { const n = r * 3 > (c.arr("generator.shell") as Vec3)[0] ? HAND : SMALL; return round(at, r / Math.cos(Math.PI / n), n, (i + 1) / HAND / 9); }); };
const plate = (c: Ctx, outline: Vec2[], holes: Vec2[][], top: number): Mesh => { const t = c.p("lead.surface"); return c.kit.translate(pierced(c.kit, outline, holes, t), [0, 0, top - t]); };
const guides = (c: Ctx) => { const r = (c.arr("rods.guide") as Vec2)[0] + c.p("lead.off"); return core(c.p("core.pitch")).filter((p) => p.kind !== "fuel").map((p) => ({ at: p.at, r })); };

/** Between the outside of the vessel and the inside of the guard vessel, a little off both. */
const gap = (c: Ctx) => { const g = c.p("lead.off"), w = c.p("vessel.wall"); return [w + g, w + c.p("guard.gap") - g] as Vec2; };
/** Ring `i` of the leaked lead; 0 is the round bottom. They wait before the cut, where nobody sees them, and turn behind it when the lead has come so high. */
const leaked = (i: number) => (c: Ctx) => {
  const a = c.p("lead.ends"), [ri, ro] = gap(c), R = c.p("vessel.r"), low = c.p("leak.top"), high = c.p("leak.ring");
  if (!i) return c.kit.part("lead_cold", between(dish(c, ri), dish(c, ro), a, Math.PI - a));
  return c.kit.part("lead_cold", arcBlock(R + ri, R + ro, low + (i - 1) * high, low + i * high, a, Math.PI - a, BIG));
};
/** Half a bead, pressed flat, between the cut and the sheets of lead: what stands before the cut is cut away, and what stands deeper is in the sheets. */
const balls = (c: Ctx, places: Vec3[]) => { const r = c.p("beads.size"), t = c.p("beads.thick"), one = c.kit.rotate(lathe(c.kit, [[0, 0], [r, 0], [r * 5 / 6, t * 5 / 9], [r / 2, t * 7 / 8], [0, t]], HAND), [1, 0, 0], Math.PI / 2); return c.kit.part("bead", ...places.map((p) => c.kit.translate(one, p))); };
const lines = (c: Ctx, key: string): Vec3[] => { const [x, z0, z1] = c.arr(`beads.${key}`) as Vec3, d = c.p("beads.step"), y = c.p("beads.front"), n = Math.round((z1 - z0) / d) + 1; return Array.from({ length: n }, (_, i) => z0 + i * d).flatMap((z): Vec3[] => [[-x, y, z], [x, y, z]]); };

export const components: GroupModule["components"] = {
  C_cold_lead(c) {
    const { k } = look(c), q = row(c), g = c.p("lead.off"), [top] = c.arr("lead.still") as Vec2, floor = (c.arr("plate.disc") as Vec3)[1] - g, a = c.p("lead.ends"), t = c.p("lead.wall"), R = c.p("vessel.r"), bowl = dish(c, -g), [b0, b1, bt] = c.arr("vessel.guide") as Vec3, low = (r: number) => floorAt(c, -g, r);
    // the lead goes round the blocks that guide the foot of the barrel
    const block: Vec2[] = [low(b0 - g), [b0 - g, floor], [b0 - g, bt + g], [b1 + g, bt + g], low(b1 + g)], beyond = bowl.filter(([r]) => r > b1 + g), near = bowl.filter(([r]) => r < b0 - g), film = (from: Vec2[], to: Vec2[]) => between(from, to, a, Math.PI - a), inward = dish(c, -g - t);
    const left: Vec2[] = [[0, floor], [q.barrel, floor], [q.barrel, q.s0], [q.shield, q.s0], [q.shield, q.s1], [q.barrel, q.s1], [q.barrel, top], [q.h0, top], [q.h0, q.hz], [q.h1, q.hz], [q.h1, top], [q.p0, top], [q.p0, q.pz], [q.p1, q.pz], [q.p1, top], [q.wall, top], ...[...near, ...block.filter((p) => p[1] !== floor), ...beyond].reverse()], right: Vec2[] = [[0, floor], ...near.filter(([, z]) => z < floor - g), block[0]!, [b0 - g, floor]];
    return k.part("lead_cold", sheet(c, mirrored(left), true), sheet(c, right, true), arcBlock(R - g - t, R - g, bowl.at(-1)![1], top, a, Math.PI - a, BIG), film([...inward.slice(0, near.length), floorAt(c, -g - t, b0 - g)], [...near, low(b0 - g)]), film([floorAt(c, -g - t, b1 + g), ...inward.slice(-beyond.length)], [low(b1 + g), ...beyond]));
  },
  C_cold_surface(c) {
    const { k } = look(c), q = row(c), g = c.p("lead.off"), [top] = c.arr("lead.levels") as Vec2, [hang] = c.arr("lead.hang") as Vec2, a = c.p("lead.ends"), t = c.p("lead.wall"), [y] = c.arr("lead.sheet") as Vec3, wall = q.wall - t - g, low = top - hang;
    const hx = (c.arr("places.outer") as Vec3)[0], px = (c.arr("places.pump") as Vec3)[0], h = q.h1 - hx, p = q.p1 - px, notches: Notch[] = [hx, -hx].map((x) => ({ x, r: h })).concat([px, -px].map((x) => ({ x, r: p })));
    const holes = behind(c, [...eight.flatMap((i) => [{ at: place(c, "generator", i), r: (c.arr("generator.shell") as Vec3)[0] + g }, { at: place(c, "pump", i), r: p }, { at: place(c, "outer", i), r: h }]), ...(c.arr("places.gauges") as number[]).map((i) => ({ at: place(c, "inner", i), r: (c.arr("lance.collar") as number[])[0]! + g }))]);
    const outline = [...front(q.barrel, wall, notches, y), ...bow(wall, y, BIG).slice(1), ...front(-wall, -q.barrel, notches, y).slice(1), ...bow(q.barrel, y, BIG).reverse().slice(1, -1)];
    return k.part("lead_cold", plate(c, outline, holes, top), ...[[q.barrel, q.h0], [q.h1, q.p0], [q.p1, q.wall - t]].map(([x0, x1]) => sheet(c, mirrored(field(x0!, x1!, low, top - c.p("lead.surface") - g)), false)), arcBlock(wall - t, wall, low, top - c.p("lead.surface") - g, a, Math.PI - a, BIG));
  },
  C_hot_lead(c) {
    const { k } = look(c), g = c.p("lead.off"), [, top] = c.arr("lead.still") as Vec2, z = (c.arr("rods.guide") as Vec3)[2] - g, r = (c.arr("barrel.r") as number[])[0]! - g, across = guides(c).filter((p) => Math.abs(p.at[1]) < p.r && p.at[0] < p.r).sort((a, b) => a.at[0] - b.at[0]);
    const strips = across.map((p, i) => field(i ? across[i - 1]!.at[0] + p.r : -r, p.at[0] - p.r, z, top)), [ro, ri] = c.arr("generator.shell") as Vec3, [z0] = c.arr("generator.deck") as Vec3, low = (c.arr("generator.shell") as Vec3)[2] + c.p("generator.floor") + g, t = c.p("lead.wall"), [, a1] = c.arr("generator.open") as Vec2, w = Math.asin((c.arr("generator.window") as Vec3)[0] / ro), next = place(c, "pump", 0), here = place(c, "generator", 0), from = Math.atan2(next[1] - here[1], next[0] - here[0]) + w * 3 / 2;
    return [k.part("lead_hot", ...strips.map((o) => sheet(c, o, true))), k.part("lead_cold", put(k, arcBlock(ri - g - t, ri - g, low, z0 - g, from, a1, HAND), here))];
  },
  C_hot_surface(c) {
    const { k } = look(c), g = c.p("lead.off"), [, top] = c.arr("lead.levels") as Vec2, [, hang] = c.arr("lead.hang") as Vec2, r = (c.arr("barrel.r") as number[])[0]! - g, [y] = c.arr("lead.sheet") as Vec3, all = guides(c), across = all.filter((p) => Math.abs(p.at[1]) < p.r).sort((a, b) => a.at[0] - b.at[0]), left = across.filter((p) => p.at[0] < p.r), t = c.p("lead.surface");
    const edge = Math.sqrt(r * r - y * y), outline = [...front(-edge, edge, across.map((p) => ({ x: p.at[0], r: p.r })), y), ...bow(r, y, BIG).slice(1, -1)], strips = left.map((p, i) => field(i ? left[i - 1]!.at[0] + p.r : -r, p.at[0] - p.r, top - hang, top - t - g)), ri = (c.arr("generator.shell") as Vec3)[1], [cr] = c.arr("generator.collector") as Vec2;
    return k.part("lead_hot", plate(c, outline, behind(c, all), top), ...strips.map((o) => sheet(c, o, false)), put(k, ring(k, cr + g, ri - g * 3, top - t, top, 0, BIG), place(c, "generator", 0)));
  },
  C_leaked_bottom: leaked(0), C_leaked_1: leaked(1), C_leaked_2: leaked(2), C_leaked_3: leaked(3), C_leaked_4: leaked(4), C_leaked_5: leaked(5), C_leaked_6: leaked(6),
  C_leak_gauges(c) { const { k } = look(c), [r, z0, z1] = c.arr("leak.rail") as Vec3, x = (c.arr("leak.float") as Vec3)[2], one = k.translate(k.cylinder(r, z1 - z0, { segments: SMALL }), [0, 0, z0]); return k.part("pipe_steel", ...[-x, x].map((q) => put(k, one, [q, (c.arr("leak.float") as Vec3)[0] + r]))); },
  C_leak_floats(c) { const { k, e, gap: air } = look(c), [r, high, x] = c.arr("leak.float") as Vec3, thin = (c.arr("leak.rail") as Vec3)[0], one = k.translate(ring(k, thin + air, r, 0, high, e, HAND), [0, 0, c.p("leak.top")]); return k.part("bead", ...[-x, x].map((q) => put(k, one, [q, r + thin]))); },
  C_beads_down: (c) => balls(c, [...lines(c, "cold"), ...lines(c, "out")]),
  C_beads_up: (c) => balls(c, lines(c, "hot")),
};
