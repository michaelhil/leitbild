// What is in the heater: tubes, the plates that carry them, the plate under the steam pipe, the wall between cold and hot water in the channel. Sizes: params/inside.toml.
// The page takes the front half away (Y below 0). The middle row of tubes is cut lengthwise, and only a few of them are drawn in full; two rows behind it are drawn tube by tube; all others are ribbed bodies of the same outline.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, Skin, pierced } from "../../../generator/skin.ts";
import { arcBlock, pipe } from "../../../generator/lattice.ts";
import { along, arc, heads, look, lying, slab } from "./lib/shapes.ts";
import { rows } from "./lib/tubes.ts";

/** Outline of the tubes that are not drawn one by one, [across, up], above the wall: from row `first` outwards, on one side. */
function rest(c: Ctx, first: number, side: 1 | -1): Vec2[] {
  const all = rows(c).slice(first), r = c.p("tubes.across") / 2, out = (c.arr("tubes.rows") as Vec2)[1], low = c.p("tubes.nearest") - r, top = (i: number) => all[i]!.radii.at(-1)!, last = all.length - 1;
  const ribs = all.map((_, n) => last - n).flatMap((i): Vec2[] => [[all[i]!.y, top(i) + r], ...(i ? [[all[i]!.y - out / 2, Math.min(top(i), top(i - 1)) + r / 2] as Vec2] : [])]);
  const o: Vec2[] = [[all[0]!.y - r, low], [all[last]!.y + r, low], [all[last]!.y + r, top(last)], ...ribs, [all[0]!.y - r, top(0) + r / 2]];
  return side > 0 ? o : o.map(([y, z]): Vec2 => [-y, z]).reverse();
}
/** That outline carried round the bend: from the lower legs to the upper ones. */
function bend(c: Ctx, o: Vec2[], x: number): Mesh {
  const k = c.kit, s = new Skin(), n = (c.arr("tubes.sides") as Vec3)[2], axis = c.p("body.axis"), rings = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU / 2; return s.loop(o.map(([y, z]): Vec3 => [x + z * Math.sin(a), y, axis + z * Math.cos(a)])); });
  for (let i = 0; i < n; i++) s.strip(rings[i]!, rings[i + 1]!);
  const ears = k.earclip(o); for (let t = 0; t < ears.length; t += 3) for (const L of [rings[0]!, rings[n]!]) s.tri(L[ears[t]!]!, L[ears[t + 1]!]!, L[ears[t + 2]!]!);
  return s.solid(k);
}

export const components: GroupModule["components"] = {
  /** In five pieces along the way of the water, each of its own colour in the run. */
  C_tube_bundle(c) {
    const { k, g, axis } = look(c), all = rows(c), drawn = c.p("tubes.drawn"), ro = c.p("tubes.across") / 2, ri = c.p("tubes.bore") / 2, [a, b] = c.arr("tubes.parts") as Vec2, xb = c.p("tubes.bend_at"), [plateIn, plateOut] = c.arr("plate.from_to") as Vec2, [fine, coarse, steps] = c.arr("tubes.sides") as Vec3;
    const pieces: Mesh[][] = [[], [], [], [], []], put = (i: number, ...m: Mesh[]) => pieces[i]!.push(...m);
    const whole = c.arr("tubes.whole") as number[];
    all.slice(0, drawn).forEach(({ y, radii }, row) => radii.forEach((z, nth) => {
      const from = row ? plateOut + g : plateIn, tube = (...p: Vec2[]) => pipe(p.map(([x, h]): Vec3 => [x, y, axis + h]), ro, row ? 0 : ri, row ? coarse : fine);
      // the row that is cut: most of its tubes end behind the plate, or their edges would hide the others and the colours of the run
      if (!row && !whole.includes(nth)) { put(0, tube([from, -z], [plateOut, -z])); put(4, tube([plateOut, z], [from, z])); return; }
      put(0, tube([from, -z], [a - g, -z])); put(1, tube([a, -z], [b - g, -z])); put(3, tube([b - g, z], [a, z])); put(4, tube([a - g, z], [from, z]));
      put(2, tube([b, -z], ...Array.from({ length: steps + 1 }, (_, i): Vec2 => { const t = i / steps * TAU / 2; return [xb + z * Math.sin(t), -z * Math.cos(t)]; }), [b, z]));
    }));
    const t = (c.arr("supports.size") as Vec3)[1] / 2 + g, at = c.arr("supports.at") as number[], stops = [plateOut + g, ...at.flatMap((x) => [x - t, x + t]), xb];
    for (const [first, side] of [[drawn, 1], [1, -1]] as const) {
      const up = rest(c, first, side), down = up.map(([y, z]): Vec2 => [y, -z]).reverse();
      for (let i = 0; i < stops.length; i += 2) { const [x0, x1] = [stops[i]!, stops[i + 1]!], cell = x1 <= a + t ? 0 : x1 <= b + t ? 1 : 2; put(cell, along(k, down, x0, x1, axis)); put(4 - cell, along(k, up, x0, x1, axis)); }
      put(2, bend(c, up, xb));
    }
    return pieces.map((m, i) => k.part(`tube_${i + 1}`, ...m));
  },
  /** Each plate: its front half, its back half behind the rows that are drawn, and between them the rim, the middle and what is left between two tubes of the row that is cut. */
  C_support_plates(c) {
    const { k, axis, hand } = look(c), all = rows(c), drawn = c.p("tubes.drawn"), r = c.p("tubes.across") / 2, [R, t, low] = c.arr("supports.size") as Vec3, half = c.p("supports.bar"), g = c.p("look.gap"), front = -all[1]!.y + r + g, back = all[drawn]!.y - r - g, near = c.p("tubes.nearest") - r - g, [up] = c.arr("tubes.rows") as Vec2;
    const far = all[1]!.radii.at(-1)! + r + g, deep = Math.asin(low / R), cut = (y: number, s: 1 | -1): Vec2[] => [[y, -low], ...arc(R, -deep, Math.acos(Math.abs(y) / R), hand).map(([p, q]): Vec2 => [s * p, q])];
    const one = [along(k, cut(front, -1), 0, t), along(k, cut(back, 1), 0, t), slab(k, [0, front, -near], [t, back, near]), along(k, [[front, far], [back, far], ...Array.from({ length: hand / 8 + 1 }, (_, i): Vec2 => { const y = back + (front - back) * i / (hand / 8); return [y, Math.sqrt(R * R - y * y)]; })], 0, t), slab(k, [0, front, -low], [t, back, -far]),
      ...all[0]!.radii.slice(1).flatMap((z) => [1, -1].map((s) => slab(k, [0, front, s * (z - up / 2) - half], [t, r + g, s * (z - up / 2) + half])))];
    return k.part("support_steel", ...(c.arr("supports.at") as number[]).map((x) => k.translate(k.merge(...one), [x - t / 2, 0, axis])));
  },
  C_steam_guard(c) { const k = c.kit, [r0, r1, x0, x1] = c.arr("guard.size") as number[], half = c.p("guard.half"); return k.part("guard_steel", lying(c, arcBlock(r0!, r1!, x0!, x1!, TAU / 2 - half, TAU / 2 + half, look(c).small))); },
  /** A level wall from the tube plate, and an upright one that closes the lower half: so the cold water has a room of its own. */
  C_partition(c) {
    const { k, g, axis, hand } = look(c), [x, t] = c.arr("wall.flat") as Vec2, R = c.p("wall.radius"), [plate] = c.arr("plate.from_to") as Vec2, [zm, w, h] = c.arr("wall.door") as Vec3, wide = Math.sqrt(R * R - t * t), a = Math.asin(t / 2 / R);
    const door = ([[-w, zm - h], [w, zm - h], [w, zm + h], [-w, zm + h]] as Vec2[]).map(([y, z]): Vec2 => [-z, y]), outline = arc(R, -a, a - TAU / 2, hand).map(([y, z]): Vec2 => [-z, y]);
    return k.part("wall_steel", slab(k, [x, -wide, axis - t / 2], [plate - g, wide, axis + t / 2]), lying(c, k.translate(pierced(k, outline, [door], t), [0, 0, x])));
  },
  C_partition_cover(c) {
    const { k, g, axis } = look(c), [x] = c.arr("wall.flat") as Vec2, [zm] = c.arr("wall.door") as Vec3, [w, h, t] = c.arr("wall.cover") as Vec3, [by, bz, flats, high] = c.arr("wall.bolts") as number[], head = k.rotate(heads(k, 1, 0, flats!, high!, 0), [0, 1, 0], -TAU / 4);
    const places = [-1, 1].flatMap((y) => [-1, 0, 1].map((z): Vec2 => [y * by!, z * bz!]));
    return [k.part("cap_steel", slab(k, [x - g - t, -w, axis + zm - h], [x - g, w, axis + zm + h])), k.part("fastener", ...places.map(([y, z]) => k.translate(head, [x - g - t, y, axis + zm + z])))];
  },
};
