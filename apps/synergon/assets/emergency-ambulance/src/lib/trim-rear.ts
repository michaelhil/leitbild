// The rear: bumper round the corners, step, number plate, tail lamps. Drawn round the tail (trim-fit.ts).
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import type { Surface } from "../../../../generator/panels.ts";
import { smooth } from "../../../../generator/skin.ts";
import { archEnd, block, both, of, range, skirt, steps, tile, type Level } from "./trim-fit.ts";

/** `lit`: the lamps that light by themselves, drawn on the left. */
export function stern(c: Ctx, back: Level): { parts: Part[]; lit: { brake: Mesh[]; high: Mesh[]; tail: Mesh[]; indicator: Mesh[]; reverse: Mesh[] } } {
  const k = c.kit, { n, a, l } = of(c, "trim"), at = back.at, lift = n("lift"), dark: Mesh[] = [], clear: Mesh[] = [], red: Mesh[] = [], b = n("edge");
  // the bumper, from arch to arch round the corners; along the sides it stands out less
  const section = l("rear_bumper"), [c0, c1] = a("rear_corner") as [number, number], pieces = n("rear_corner_pieces"), out = section[2]![1]!, places = [...steps(c0, c1, pieces), back.over(n("rear_bumper_end"), section[2]![0]!)];
  dark.push(skirt(at, [...places.map((v) => -v).reverse(), ...places], c1, archEnd(c, back, -1), section, lift, n("bumper_crease"), (p, s, d) => at(s, p[2], Math.max(lift * 2, d * (1 - (1 - n("side_share")) * smooth(c0, c1, Math.abs(s)))))));
  // the step, with ribs on its tread, on two arms that hang from the frame
  const [x0, x1, half, z0, z1, r] = a("rear_step") as [number, number, number, number, number, number], [ribs, rw, rh] = a("tread") as [number, number, number], [by, bw, bx, bz, top] = a("step_arms") as [number, number, number, number, number];
  dark.push(k.place(k.roundedBox(x1 - x0, 2 * half, z1 - z0, r, { bevel: b, segments: 3 }), [(x0 + x1) / 2, 0, z0]), ...range(n("small_trim") ? ribs : 0).map((i) => { const x = x0 + ((x1 - x0) * (i + 1)) / (ribs + 1); return block(k, [x - rw / 2, x + rw / 2], [-half + r, half - r], [z1 - rh, z1 + rh]); }), both(k, block(k, [x0 + r, bx], [by - bw, by + bw], [bz, z0 + b / 2]), block(k, [bx - 2 * bw, bx], [by - bw, by + bw], [bz, top])));
  const [ph, p0, p1, pt] = a("rear_plate") as [number, number, number, number], px = at(0, p0, out)[0]; clear.push(block(k, [px - pt, px + pt], [-ph, ph], [p0, p1]));
  red.push(both(k, ...l("reflectors").map(([s0, q0, s1, q1]) => tile(at, [s0!, s1!], [q0!, q1!], out / 2, out + pt / 2))));
  // tail lamps: a dark housing round the corner; on it three chambers, red above and below, clear between, their lenses 5 mm proud;
  // dark ribs between them and down the clear one, between its wide inner piece, which faces the back, and its narrow outer one on the side wrap. The
  // photographs do not tell which lamp is where, both lenses being clear; indicator and reversing lamp must both be seen from straight behind, so the inner
  // piece holds both, the indicator above, the reversing lamp below, two lenses meeting flush in its middle, and the indicator also has the outer piece. Along the side all of it
  // stands out less, as the bumper does. The upper red one is the brake lamp, the lower one the tail lamp. The third brake lamp, `high`, lies across
  // the middle, on the curved edge between the doors and the roof; it is drawn whole, not on the left only.
  const [s0, q0, s1, q1] = a("tail_lamp") as [number, number, number, number], [foot, from, lens, line, bevel, rib, ribOut] = a("tail_lamp_out") as [number, number, number, number, number, number, number], split = a("tail_lamp_at"), bend = a("tail_lamp_bends");
  const on: Surface = (p, q, d) => at(p, q, lift + (d - lift) * (1 - (1 - n("side_share")) * smooth(c0, c1, Math.abs(p)))), round = [...steps(s0, c1, pieces), s1], inner = round.map((s, i) => i ? (i < round.length - 1 ? s : s - line) : s + line), mid = (s0 + s1) / 2;
  dark.push(both(k, tile(on, round, [q0, ...split, ...bend, q1], lift, foot), ...split.map((z) => tile(on, inner, [z - rib / 2, z + rib / 2], from, ribOut)), tile(on, [mid - rib / 2, mid + rib / 2], split, from, ribOut)));
  // the lenses on the housing, a seat's width off it, and up to the ribs, not under them
  const field = (s: number[], z: number[], b: number | [number, number] = bevel) => [tile(on, s, z, foot + n("seat"), lens, b)], [lo, hi] = split.map((z) => [z - rib / 2, z + rib / 2]) as [[number, number], [number, number]], row = [lo[1], hi[0]], wide = [...inner.filter((s) => s < mid - rib / 2), mid - rib / 2], split2 = (row[0]! + row[1]!) / 2;
  const [hw, h0, h1] = a("high_brake") as [number, number, number], across = [-hw, 0, hw], housing = [-hw - line, 0, hw + line];
  dark.push(tile(at, housing, [h0 - line, (h0 + h1) / 2, h1 + line], lift, foot, bevel));
  return { parts: [k.part("trim_dark", ...dark), k.part("lamp_clear", ...clear), k.part("lamp_red", ...red)], lit: { brake: field(inner, [hi[1], ...bend, q1 - line]), tail: field(inner, [q0 + line, lo[0]]), high: [tile(at, across, [h0, (h0 + h1) / 2, h1], foot + n("seat"), lens, bevel)], indicator: [...field(wide, [split2, row[1]!], [0, bevel]), ...field([mid + rib / 2, ...inner.filter((s) => s > mid + rib / 2)], row)], reverse: field(wide, [row[0]!, split2], [bevel, 0]) } };
}
