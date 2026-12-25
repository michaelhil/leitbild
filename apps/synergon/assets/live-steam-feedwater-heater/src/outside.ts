// The outside of the heater: shell, channel, tube plate and the two saddles. Sizes: params/outside.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, pierced, polar } from "../../../generator/skin.ts";
import { arcBlock, bar } from "../../../generator/lattice.ts";
import { type Branch, arc, branch, drum, lathe, look, lying, slab, stub, whole } from "./lib/shapes.ts";
import { count, rows } from "./lib/tubes.ts";

/** Rings of a round end. */
const dome = (c: Ctx) => whole(c) ? 9 : look(c).big / 8;
/** The light version of a round wall: full, closed, and its pipes with it. */
function closed(c: Ctx, line: Vec2[], branches: Branch[]): Mesh {
  const { k, big, hand, axis } = look(c);
  return k.merge(lying(c, lathe(k, line, big)), ...branches.map((b) => { const s = b.up ? 1 : -1; return stub(k, [b.at, 0, axis], [b.at, 0, axis + s * b.end], b.out, hand); }));
}
/** A saddle: foot, upright plate, ribs and the band that the heater lies in. `slots`: long holes in the foot. */
function saddle(c: Ctx, x: number, slots: boolean): Mesh {
  const { k, axis, hand } = look(c), [wide, long, t] = c.arr("saddle.foot") as Vec3, [r0, r1, band] = c.arr("saddle.band") as Vec3, half = c.p("saddle.band_half"), web = c.p("saddle.web"), [rib, reach] = c.arr("saddle.rib") as Vec2, g = c.p("look.gap");
  const corners: Vec2[] = [[-long / 2, -wide / 2], [long / 2, -wide / 2], [long / 2, wide / 2], [-long / 2, wide / 2]];
  const [side, off, sw, sl] = c.arr("saddle.slots") as number[], n = hand / 5, slot = (sx: number, sy: number): Vec2[] => [...arc(sw!, 0, -TAU / 2, n).map(([a, b]): Vec2 => [b - (sl! - sw!), a]), ...arc(sw!, TAU / 2, 0, n).map(([a, b]): Vec2 => [b + sl! - sw!, a])].map(([a, b]) => [a + sx * off!, b + sy * side!]);
  const foot = slots && whole(c) ? pierced(k, corners, [slot(-1, -1), slot(1, -1), slot(1, 1), slot(-1, 1)], t) : k.box(long, wide, t);
  const on = (y: number, r: number) => axis - Math.sqrt(r * r - y * y), low = r1 - g, edge = low * Math.sin(half), base = wide / 2 - t, up: Vec2[] = Array.from({ length: hand + 1 }, (_, i) => { const y = edge - 2 * edge * i / hand; return [y, on(y, low)]; });
  const plate = k.rotate(k.rotate(k.extrude([[-base, t], [base, t], ...up], web), [1, 0, 0], TAU / 4), [0, 0, 1], TAU / 4);
  const ribs = (c.arr("saddle.ribs") as number[]).flatMap((y) => [-1, 1].flatMap((s) => [-1, 1].map((e) => slab(k, [e > 0 ? web / 2 : -reach / 2, s * y - rib / 2, t], [e > 0 ? reach / 2 : -web / 2, s * y + rib / 2, on(Math.abs(y) - rib / 2, low)]))));
  return k.translate(k.merge(foot, k.translate(plate, [-web / 2, 0, 0]), ...ribs, k.translate(k.rotate(arcBlock(r0, r1, -band / 2, band / 2, -half, half, hand), [0, 1, 0], TAU / 4), [0, 0, axis])), [x, 0, 0]);
}

export const components: GroupModule["components"] = {
  C_shell(c) {
    const { k, g, big, small } = look(c), rings = dome(c), R = c.p("body.across") / 2, r = R - c.p("shell.wall"), [x0, x1] = c.arr("shell.from_to") as Vec2, [o, i] = c.arr("shell.dome") as Vec2;
    const line = (q: number, deep: number): Vec2[] => [[q, x0 + g], ...Array.from({ length: rings }, (_, n): Vec2 => { const a = n / rings * TAU / 4; return [q * Math.cos(a), x1 + deep * Math.sin(a)]; }), [0, x1 + deep]];
    const pipes = [branch(c, "shell.steam", true), branch(c, "shell.relief", true), branch(c, "shell.vent", true), branch(c, "shell.drain", false)];
    return k.part("shell_steel", whole(c) ? lying(c, drum(k, line(r, i), line(R, o), big, small, pipes)) : closed(c, [[0, x0 + g], ...line(R, o)], pipes));
  },
  C_channel(c) {
    const { k, big, hand, small } = look(c), rings = dome(c), R = c.p("body.across") / 2, r = R - c.p("channel.wall"), [x0, x1] = c.arr("channel.from_to") as Vec2, [face, no, ni] = c.arr("channel.neck") as Vec3, [pitch, thick, end] = c.arr("channel.studs") as Vec3, n = c.p("channel.stud_count"), g = c.p("look.gap");
    const line = (q: number, neck: number): Vec2[] => { const a = Math.acos(neck / q); return [[neck, face], ...Array.from({ length: rings + 1 }, (_, m): Vec2 => { const b = a * (1 - m / rings); return [q * Math.cos(b), x0 - q * Math.sin(b)]; }), [q, x1 - g]]; };
    const pipes = [branch(c, "channel.feed", true), branch(c, "channel.feed", false)];
    // the light version closes the channel with its cover, in one piece, without nuts
    if (!whole(c)) { const [front] = c.arr("cover.face") as Vec2; return k.part("feed_steel", closed(c, [[0, front], [no, front], ...line(R, no), [0, x1 - g]], pipes)); }
    const studs = k.merge(Array.from({ length: n }, (_, m) => k.translate(bar(thick, face - end, small), polar(pitch, (m + 1 / 2) / n * TAU, end))));
    return [k.part("feed_steel", lying(c, drum(k, line(r, ni), line(R, no), big, hand - small, pipes))), k.part("fastener", lying(c, studs))];
  },
  C_tube_plate(c) {
    const { k, big, small } = look(c), [x0, x1] = c.arr("plate.from_to") as Vec2, R = c.p("body.across") / 2, hole = c.p("plate.hole"), [mr, mt] = c.arr("plate.mouth") as Vec2, all = rows(c), sides = small * 5 / 8, corner = hole / Math.cos(TAU / 2 / sides);
    if (!whole(c)) return k.part("plate_steel", lying(c, lathe(k, [[0, x0], [R, x0], [R, x1], [0, x1]], big)));
    if (count(all) !== c.p("tubes.count")) throw new Error(`the tubes: ${count(all)} fit in the circle, and ${c.p("tubes.count")} are said to be there`);
    const holes = all[0]!.radii.flatMap((z) => [z, -z]).map((z) => Array.from({ length: sides }, (_, i): Vec2 => { const a = (i + 1 / 2) / sides * TAU; return [z + corner * Math.cos(a), corner * Math.sin(a)]; }));
    const mouth = bar(mr, mt, 6), dots = all.slice(1).flatMap(({ y, radii }) => radii.flatMap((z) => [1, -1].flatMap((s) => [1, -1].map((t) => k.translate(mouth, [s * z, t * y, x0 - mt])))));
    return [k.part("plate_steel", lying(c, k.translate(pierced(k, Array.from({ length: big }, (_, i) => polar(R, i / big * TAU, 0).slice(0, 2) as Vec2), holes, x1 - x0), [0, 0, x0]))), k.part("bore_dark", lying(c, k.merge(dots)))];
  },
  C_fixed_saddle: (c) => c.kit.part("saddle_steel", saddle(c, (c.arr("saddle.at") as Vec2)[0], false)),
  C_sliding_saddle: (c) => c.kit.part("saddle_steel", saddle(c, (c.arr("saddle.at") as Vec2)[1], true)),
};
