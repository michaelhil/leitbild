// The belt with its rollers and the stone on it.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec3 } from "../../../shared/math.ts";
import { bar, belt, rod, row, wires } from "./lib/pieces.ts";

/** Across the belt's upper side in its trough: y and height, from one edge to the other. `part` of the trough's height, 0 where it lies flat. */
function trough(c: Ctx, part: number): [number, number][] {
  const B = c.p("belt.width"), a = c.p("belt.trough") * part, flat = c.p("rollers.middle") / 2, wing = B / 2 - flat, y = flat + wing * Math.cos(a), z = wing * Math.sin(a);
  return [[-y, z], [-flat, 0], [flat, 0], [y, z]];
}
/** A strip of belt through cross-sections one after the other along x. */
function strip(c: Ctx, sections: { x: number; part: number }[]) {
  const t = c.p("belt.thick"); return c.kit.loft(sections.map(({ x, part }) => { const top = trough(c, part), a = c.p("belt.trough") * part, tilt = t * Math.tan(a / 2); return [...top.map(([y, z]) => [x, y, z] as Vec3), ...[...top].reverse().map(([y, z], i) => { const out = i === 0 || i === 3, s = Math.sign(y); return [x, y + s * (out ? t * Math.sin(a) : tilt), z - t * (out ? Math.cos(a) : 1)] as Vec3; })]; }), { capStart: true, capEnd: true });
}
export const components: GroupModule["components"] = {
  C_belt: (c) => row(c, [c.kit.part("belt_rubber", strip(c, [{ x: 0, part: 1 }, { x: 1, part: 1 }]))]),
  C_belt_ramps: (c) => { const n = c.p("belt.steps"), long = c.p("ends.length"); return row(c, [c.kit.part("belt_rubber", strip(c, Array.from({ length: n + 1 }, (_, i) => ({ x: (long * i) / n, part: i / n }))))]); },
  C_belt_turns: (c) => {
    const k = c.kit, [R] = c.arr("ends.drum"), t = c.p("belt.thick"), b = c.p("belt.width") / 2, n = c.p("belt.round");
    return row(c, [k.part("belt_rubber", k.loft(Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI / 2 + (Math.PI * i) / n, at = (r: number, y: number): Vec3 => [r * Math.cos(a), y, -R + r * Math.sin(a)]; return [at(R, -b), at(R, b), at(R - t, b), at(R - t, -b)]; }), { capStart: true, capEnd: true }))]);
  },
  C_belt_return: (c) => { const k = c.kit, t = c.p("belt.thick"), b = c.p("belt.width"); return row(c, [k.part("belt_rubber", k.translate(k.box(1, b, t), [.5, 0, 0]))]); },
  C_carrying_rollers: (c) => {
    const k = c.kit, [r, shaft] = c.arr("rollers.round"), t = c.p("belt.thick"), a = c.p("belt.trough"), m = c.p("rollers.middle"), gap = c.p("rollers.gap"), n = c.p("rollers.faces"), side = c.p("frame.side"), [w, h, plate] = c.arr("rollers.bar"), low = -c.p("frame.top"), z = -t - r;
    // the wing's axis runs beside the belt's underside, one radius below it
    const from = m / 2 + gap, foot: Vec3 = [0, m / 2 + (t + r) * Math.sin(a), -(t + r) * Math.cos(a)], along = (d: number, y: number): Vec3 => [0, y * (foot[1] + d * Math.cos(a)), foot[2] + d * Math.sin(a)], wing = c.p("rollers.wing");
    const rollers = [rod(k, [0, -m / 2 + gap, z], [0, m / 2 - gap, z], r, n, shaft / 4), ...[-1, 1].map((y) => rod(k, along(gap, y), along(wing, y), r, n, shaft / 4))], pins = [rod(k, [0, -from, z], [0, from, z], shaft / 2, c.p("rollers.pins")), ...[-1, 1].map((y) => rod(k, along(-gap / 2, y), along(wing + gap * 2, y), shaft / 2, c.p("rollers.pins")))];
    const stands = [-1, 1].flatMap((y) => { const e = along(wing + gap * 1.5, y); return [bar(k, [0, y * from, low + h / 2], [0, y * from, z + shaft], plate, w * .7, [1, 0, 0]), bar(k, [0, e[1], low + h / 2], [0, e[1], e[2] + shaft], plate, w * .7, [1, 0, 0])]; });
    return row(c, [k.part("roller_steel", rollers), k.part("frame_steel", pins, bar(k, [0, -side, low + h / 2], [0, side, low + h / 2], w, h), stands)]);
  },
  C_return_rollers: (c) => {
    const k = c.kit, [r, shaft] = c.arr("rollers.round"), b = c.p("belt.width") / 2, side = c.p("frame.side"), [w, , plate] = c.arr("rollers.bar"), up = c.p("rollers.hanger");
    return row(c, [k.part("roller_steel", rod(k, [0, -b - .02, -r], [0, b + .02, -r], r, c.p("rollers.faces"), shaft / 4)), k.part("frame_steel", rod(k, [0, -side, -r], [0, side, -r], shaft / 2, c.p("rollers.pins")), [-1, 1].map((y) => bar(k, [0, y * side, -r - shaft], [0, y * side, up], plate, w, [1, 0, 0])))]);
  },
  C_roller_guards: (c) => {
    // a basket round the return roller where a hand can reach the place at which the belt runs onto it
    const k = c.kit, [r] = c.arr("rollers.round"), b = c.p("frame.side"), [ahead, below, frame, wire] = c.arr("guard.basket"), mesh = c.p("guard.mesh"), z = -2 * r - below;
    return row(c, [k.part("guard_yellow", wires(k, [-ahead, -b, z], [2 * ahead, 0, 0], [0, 2 * b, 0], frame, wire, mesh), [-1, 1].flatMap((y) => [-1, 1].map((x) => bar(k, [x * ahead, y * b, z], [0, y * b, 0], frame, frame, [0, 1, 0]))))]);
  },
  C_stone: (c) => {
    // one length of the ribbon: broken stone in the trough, as high as it lies on a moving belt; both ends are alike, so that the lengths join
    const k = c.kit, [, , long] = c.arr("stone.run"), nx = c.p("stone.along"), ny = c.p("stone.across"), [edge, rough] = c.arr("stone.lies"), a = c.p("belt.trough"), flat = c.p("rollers.middle") / 2, wing = c.p("belt.width") / 2 - flat - edge, w = flat + wing * Math.cos(a), h = wing * Math.sin(a), rest = Math.tan(c.p("stone.surcharge"));
    let seed = 7; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647, noise = Array.from({ length: nx }, () => Array.from({ length: ny + 1 }, () => [chance() - .5, chance() - .5, chance() - .5]));
    const lift = .002, under = (y: number) => lift + Math.max(0, Math.abs(y) - flat) * Math.tan(a), heap = (y: number) => h + (rest * (w * w - y * y)) / (2 * w);
    const rings = Array.from({ length: nx + 1 }, (_, i): Vec3[] => { const at = (long * i) / nx, end = i === 0 || i === nx, own = noise[i % nx]!; const top = Array.from({ length: ny + 1 }, (_, j): Vec3 => { const y = -w + (2 * w * j) / ny, [dx, dy, dz] = own[j]!, inside = j > 0 && j < ny; return [at + (end ? 0 : dx! * long / nx * .7), y + (inside ? dy! * w / ny : 0), inside ? Math.max(under(y) + .01, heap(y) + dz! * rough) : h + lift]; }); return [...top.reverse(), [at, -flat, lift], [at, flat, lift]]; });
    // single stones that stand out of it, none across a joint
    const lumps = Array.from({ length: c.p("stone.lumps") }, () => { const [least, most] = c.arr("stone.sizes"), r = least + (most - least) * chance() ** 2, x = .1 + (long - .2) * chance(), y = (chance() - .5) * 1.3 * w; const o = Array.from({ length: 6 }, (_, i) => { const q = (i / 6) * 2 * Math.PI, d = r * (.7 + .5 * chance()); return [d * Math.cos(q), d * Math.sin(q)] as [number, number]; }); return k.place(k.extrude(o, r * 1.3, { bevel: r * .3 }), [x, y, heap(y) - r * .75], [chance() - .5, chance() - .5, chance() * 6]); });
    return row(c, [k.part("stone_grey", k.loft(rings, { capStart: true, capEnd: true, crease: 20 }), lumps)], belt(c, 0, 0));
  },
};
