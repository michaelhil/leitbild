// What is in the vessel: heaters with their plates, the screen over the surge nozzle, the spray head, and water and steam as they are drawn.
// Sizes are in params/inside.toml; where the heaters stand is in params/vessel.toml (sleeves).
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Window, arcBlock, casing, lattice } from "../../../generator/lattice.ts";
import { Skin, TAU, around, polar, ringOf, turned } from "../../../generator/skin.ts";
import { AROUND, NECK, type Place, ROD, SMALL, chosen, heaterFace, heaterPlaces, level, walls } from "./lib/head.ts";

/** Every heater points the same way as its sleeve, so that the gap round it is even. */
const set = (c: Ctx, m: Mesh, p: Place) => c.kit.translate(c.kit.rotate(m, [0, 0, 1], p.a + TAU / ROD / 2), [p.at[0], p.at[1], 0]);
/** A rod in three pieces: the part that heats in the middle, the plain ends with the collar that is welded to the sleeve. */
function rod(c: Ctx) {
  const k = c.kit, r = c.p("rod.thick") / 2, [top, tip, low] = c.arr("rod.ends") as Vec3, [rc, h] = c.arr("rod.cap") as Vec2, hot1 = top - tip, hot0 = hot1 - c.p("rod.heated"), e = r / 4, gap = c.p("fits.gap"), bar = (z0: number, z1: number) => turned(k, [[0, z0], [r, z0], [r, z1], [0, z1]], ROD, { crease: 50 });
  const under = c.p("sleeves.low") - gap, foot = low - h;
  return { cold: k.merge(bar(low, hot0), turned(k, [[0, hot1], [r, hot1], [r, top - 2 * e], [r - e, top - e / 2], [0, top]], ROD, { crease: 50 }), turned(k, [[0, foot], [rc - e, foot], [rc, foot + e], [rc, under], [0, under]], ROD, { crease: 50 })), hot: bar(hot0, hot1) };
}
/** The plug under a heater, with the sleeve of its cable. */
function plug(c: Ctx) {
  const k = c.kit, [r, long, thin] = c.arr("rod.plug") as Vec3, z = (c.arr("rod.ends") as Vec3)[2] - (c.arr("rod.cap") as Vec2)[1] - c.p("fits.gap"), e = r / 6;
  return turned(k, [[0, z], [r - e, z], [r, z - e], [r, z - long / 2], [r - e, z - long / 2 - e], [thin, z - long / 2 - e], [thin, z - long], [0, z - long]], ROD + 2);
}
/** A sheet of colour on the wall behind the cut, the `i`th inward, over a height. */
function sheet(c: Ctx, i: number, z0: number, z1: number) { const [r, t, step] = c.arr("water.sheet") as Vec3, a = c.p("water.ends"), ro = r - i * step; return arcBlock(ro - t, ro, z0, z1, a, Math.PI - a, SMALL * 2); }
const piece = (c: Ctx) => c.p("shell.straight") / c.p("water.pieces");
/** The water: pieces drawn evenly spread from the bottom to the level at full power, one inside the other. The lowest never moves;
 *  the highest carries the surface. */
const wet = (i: number) => (c: Ctx) => {
  const k = c.kit, n = c.p("water.pieces"), z = (i - 1) / (n - 1) * (c.p("water.level") - piece(c)), body = k.part("water_blue", sheet(c, i, z, z + piece(c))); if (i < n) return body;
  const [r, t] = c.arr("water.top") as Vec2, a = c.p("water.ends"), half = Array.from({ length: NECK + 1 }, (_, j): Vec2 => { const b = a + (Math.PI - 2 * a) * j / NECK; return [r * Math.cos(b), r * Math.sin(b)]; });
  return [body, k.part("water_top", k.translate(k.extrude(half, t), [0, 0, z + piece(c) - t]))];
};
/** A ring of drops, each ring turned a little against the last. All wait in the head while there is no spray. */
const drops = (i: number) => (c: Ctx) => {
  const k = c.kit, count = c.arr("drops.count") as Vec2, radii = c.arr("drops.radii") as Vec2, [r, long, z] = c.arr("drops.size") as Vec3, one = turned(k, [[0, 0], [r, long / 4], [0, long]], ROD - 2, { crease: 80 });
  return k.part("drop_blue", ...count.map((n, j) => k.translate(around(k, k.translate(one, [radii[j]!, 0, 0]), n, i / c.p("drops.rings") / n * TAU), [0, 0, z])));
};
/** Bubbles behind the cut, between the rings of heaters; the last group waits highest and climbs furthest. */
const bubbles = (i: number) => (c: Ctx) => {
  const k = c.kit, n = c.p("bubbles.count"), [r0, r1, z, r] = c.arr("bubbles.place") as number[];
  return k.part("bubble_white", ...Array.from({ length: n }, (_, j) => k.translate(k.sphere(r! * (j % 3 + 2) / 4, { segments: ROD }), polar(j % 2 ? r1! : r0!, (j + i / 4) / n * Math.PI, z! - (3 - i) * c.p("bubbles.apart")))));
};

export const components: GroupModule["components"] = {
  C_surge_screen(c) {
    const k = c.kit, [ro, ri, low] = c.arr("screen.sleeve") as Vec3, [Ro, Ri, z0, z1] = c.arr("screen.basket") as number[], t = c.p("screen.lid"), [n, rows] = c.arr("screen.slots") as Vec2, [share, bar] = c.arr("screen.web") as Vec2;
    const from = z0! + t + bar, tall = (z1! - from) / rows, windows: Window[] = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) windows.push([(i + .5) / n * TAU, share * TAU / n, from + j * tall, from + (j + 1) * tall - bar]);
    return k.part("inner_steel", ringOf(k, ri, ro, low, z0!, SMALL * 2), ringOf(k, ri, Ro!, z0!, z0! + t, SMALL * 2), casing(n * 6, 1, [[Ri!, z0! + t], [Ri!, z1!]], [[Ro!, z0! + t], [Ro!, z1!]], windows), k.translate(k.cylinder(Ro!, t, { segments: SMALL * 2, bevel: t / 4 }), [0, 0, z1!]));
  },
  C_support_plates(c) {
    const k = c.kit, heights = c.arr("plates.heights") as Vec2, [R, open, t] = c.arr("plates.size") as Vec3, hole = c.p("plates.hole"), [pitch, thick, deep] = c.arr("plates.rods") as Vec3, [f0, f1, wide] = c.arr("plates.feet") as Vec3, six = TAU / 6;
    const plates = heights.map((top) => {
      const s = new Skin(), [a, b] = [top, top - t].map((z) => { const inner = s.circle(open, z, NECK), outer = s.circle(R, z, AROUND); return { inner, outer, holes: heaterFace(c, s, level(z), hole, inner, outer) }; });
      s.strip(a!.inner, b!.inner); s.strip(a!.outer, b!.outer); walls(s, a!.holes, b!.holes); return s.solid(k);
    });
    // six rods carry the upper plate on the lower one, which rests on six feet at the wall
    const rods = around(k, k.translate(k.cylinder(thick, heights[1] - t - heights[0], { segments: ROD }), [pitch, 0, heights[0]]), 6, six / 2), feet = around(k, k.translate(k.box(f1 - f0, wide, deep), [(f0 + f1) / 2, 0, heights[0] - t - deep]), 6, six / 2);
    return k.part("inner_steel", ...plates, rods, feet);
  },
  C_heaters(c) {
    const k = c.kit, one = chosen(c), others = heaterPlaces(c).filter((p) => !one(p)), { cold, hot } = rod(c), low = plug(c), all = (m: Mesh) => others.map((p) => set(c, m, p));
    return [k.part("rod_steel", ...all(cold)), k.part("rod_hot", ...all(hot)), k.part("plug_dark", ...all(low))];
  },
  C_heater(c) { const k = c.kit, p = heaterPlaces(c).find(chosen(c))!, { cold, hot } = rod(c); return [k.part("rod_steel", set(c, cold, p)), k.part("rod_hot", set(c, hot, p))]; },
  C_heater_plug(c) { return c.kit.part("plug_dark", set(c, plug(c), heaterPlaces(c).find(chosen(c))!)); },
  C_spray_head(c) {
    const [ro, ri, high, under, opens] = c.arr("spray.sleeve") as number[], collar = c.p("spray.collar"), [Ro, Ri, shoulder, low] = c.arr("spray.bell") as number[], t = c.p("spray.roof");
    return c.kit.part("spray_steel", turned(c.kit, [[ri!, high!], [ri!, opens!], [Ri!, shoulder! - t], [Ri!, low!], [Ro!, low!], [Ro!, shoulder!], [ro!, opens! + t], [ro!, under!], [collar, under! + (collar - ro!)], [collar, high!]], NECK));
  },
  // ---- water and steam: colour on the rear half of the wall, so that the cut shows it. The round bottom, always full, is left bare: the heaters stand there.
  /** Up the straight wall and over the round top, as far as the spray's pipe: steam fills the vessel to its highest point. */
  C_steam(c) {
    const [r, t] = c.arr("water.sheet") as Vec2, [R, near] = c.arr("water.dome") as Vec2, a = c.p("water.ends"), H = c.p("shell.straight"), n = SMALL * 2, m = SMALL / 2, last = Math.acos(near / R), line: Vec2[] = [[r, 0], [r, H], ...Array.from({ length: m }, (_, i): Vec2 => { const q = last * (i + 1) / m; return [R * Math.cos(q), H + R * Math.sin(q)]; })];
    return c.kit.part("steam_pale", lattice(n, line.length - 1, (i, j, s) => { const [q, z] = line[j]!, d = s ? 0 : t, up = Math.max(0, z - H) / R; return polar(q - d * Math.sqrt(1 - up * up), a + (Math.PI - 2 * a) * i / n, z - d * up); }));
  },
  C_water_1: wet(1), C_water_2: wet(2), C_water_3: wet(3), C_water_4: wet(4), C_water_5: wet(5), C_water_6: wet(6),
  C_drops_1: drops(1), C_drops_2: drops(2), C_drops_3: drops(3), C_drops_4: drops(4), C_drops_5: drops(5),
  C_bubbles_1: bubbles(1), C_bubbles_2: bubbles(2), C_bubbles_3: bubbles(3),
};
