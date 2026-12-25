// The hull with deck, cabin roof and cockpit as one shell, the keel under it and the windscreen on it.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import { cross, mul, norm, sub, type Vec2, type Vec3 } from "../../../generator/math.ts";
import { piece, type Wing } from "../../../generator/wing.ts";
import { hullOf } from "./lib/boat.ts";
import { curve, hull, plate, shell, type Hull } from "./lib/hull.ts";

const QUARTER = Math.PI / 2;

/** The fin: a wing that hangs down. A wing runs along y with its thickness along z; a quarter turn about the boat's length stands it on its tip. */
function fin(c: Ctx): Mesh {
  const k = c.kit, rows = c.arr("keel.fin") as number[][], [points] = c.arr("keel.facets") as Vec2;
  const wing: Wing = { sections: rows.map(([down, front, chord, thick]) => ({ y: down!, x: front!, z: 0, chord: chord!, thick: thick! })), camber: 0, points };
  return k.translate(k.rotate(piece(k, wing, { span: [rows[0]![0]!, rows.at(-1)![0]!] }), [1, 0, 0], -QUARTER), [0, 0, c.p("keel.root")]);
}
/** What lies on the shell: the way down into the cabin with its sliding hatch, two hatches in roof and foredeck, and the anchor on its sprit. */
function onDeck(c: Ctx, h: Hull, plain: boolean): Part[] {
  const k = c.kit, s = hull(h), top = (x: number) => s.ring(x).at(-1)![1], front = c.p("pit.from") * c.p("hull.length") / 2, [wide, sill, thick] = c.arr("way.board") as Vec3, [aft, gap, far, high] = c.arr("way.slide") as number[];
  const head = top(front + thick), boards = k.translate(k.box(thick, wide, head - sill), [front - thick / 2, 0, sill]);
  // a flat box on the deck between two places, half sunk where the deck slopes or curves
  const flat = (x0: number, x1: number, across: number, tall: number) => { const x = (x0 + x1) / 2, z = Math.min(top(x0), top(x1)); return k.translate(k.box(x1 - x0, across, tall + Math.abs(top(x1) - top(x0)), { bevel: tall / 4 }), [x, 0, z - tall / 4]); };
  const slide = [flat(front, front + aft!, wide + 2 * thick, high!), flat(front + aft! + gap!, front + aft! + gap! + far!, wide + 4 * thick, high!)];
  const hatches = (c.arr("way.hatches") as Vec2[]).map(([x, size]) => ({ frame: flat(x - size / 2, x + size / 2, size, thick * 2), pane: flat(x - size / 2 + thick, x + size / 2 - thick, size - 2 * thick, thick * 3) }));
  // from far away the way down, its sliding hatch and the hatches' panes are enough: a pane is the highest thing on the shell
  if (plain) return [k.part("glass_dark", boards, hatches.map((x) => x.pane)), k.part("hull_white", slide)];
  const shank = c.arr("anchor.shank") as Vec3[], [r, long, half, deep] = c.arr("anchor.plough") as number[], tip = shank.at(-1)!;
  // the plough: two plates that meet in a ridge below, its point aft and down
  const plough = [1, -1].map((side) => { const a: Vec3 = [tip[0], 0, tip[2]], p: Vec3 = [tip[0] - long!, 0, tip[2] - deep!], w: Vec3 = [tip[0] - long! / 3, side * half!, tip[2] - deep! / 4], back = (q: Vec3): Vec3 => [q[0], q[1], q[2] + r!]; return k.prism([a, w, p], [a, w, p].map(back)); });
  return [k.part("glass_dark", boards, hatches.map((x) => x.pane)), k.part("hull_white", slide), k.part("metal_bright", hatches.map((x) => x.frame), k.tubePath(shank, r!, { segments: 6 }), plough)];
}
/** The bulb: a round body along the boat, wider than high, its underside the boat's draught. */
function bulb(c: Ctx): Mesh {
  const k = c.kit, [long, from, wide, high] = c.arr("keel.bulb") as number[], shape = c.arr("keel.bulb_shape") as Vec2[], [, round] = c.arr("keel.facets") as Vec2, thick = curve(shape);
  const steps = 2 * (shape.length - 1), body = k.revolve(Array.from({ length: steps + 1 }, (_, i): Vec2 => [Math.max(0, thick(i / steps)), (i / steps) * long!]), { segments: round });
  // turned about z, then laid along the boat with its tail aft, and pressed to its width and height
  return k.translate(k.scale(k.rotate(body, [0, 1, 0], QUARTER), [1, wide!, high!]), [from!, 0, high! - c.p("keel.draught")]);
}

function windscreen(c: Ctx): Part[] {
  const k = c.kit, foot = c.arr("windscreen.foot") as Vec3[], head = c.arr("windscreen.head") as Vec2[], top = c.p("windscreen.height"), end = c.p("windscreen.side_end"), t = c.p("windscreen.glass"), r = c.p("windscreen.frame");
  const up: Vec3[] = head.map(([x, y], i) => [x, y, i === head.length - 1 ? end : top]), other = (p: Vec3): Vec3 => [p[0], -p[1], p[2]];
  // a pane: four corners, counted so that it faces outward, as thick as the glass, the thickness towards the cockpit
  const pane = (a: Vec3, b: Vec3, d: Vec3, e: Vec3) => { const inward = mul(norm(cross(sub(b, a), sub(e, a))), -t), back = (p: Vec3): Vec3 => [p[0] + inward[0], p[1] + inward[1], p[2] + inward[2]]; return k.prism([a, b, d, e], [a, b, d, e].map(back)); };
  const [f0, f1, f2] = foot as [Vec3, Vec3, Vec3], [u0, u1, u2] = up as [Vec3, Vec3, Vec3];
  const glass = [pane(f0, f1, u1, u0), pane(other(f1), f0, u0, other(u1)), pane(f1, f2, u2, u1), pane(other(f2), other(f1), other(u1), other(u2))];
  const bars = [[other(f2), other(f1), f0, f1, f2], [other(u2), other(u1), u0, u1, u2], [f0, u0], [f1, u1], [other(f1), other(u1)], [f2, u2], [other(f2), other(u2)]].map((line) => k.tubePath(line, r, { segments: 6 }));
  return [k.part("glass_clear", glass), k.part("metal_bright", bars)];
}

export const components: GroupModule["components"] = {
  C_hull: (c) => {
    const k = c.kit, h = hullOf(c), s = hull(h), face = c.p("skin.inside") < 0.5, stern = h.stations[0]!, stem = h.stations.at(-1)!, [back, wide, tip, thick] = c.arr("hull.sprit") as number[], reach = c.p("hull.over_all") - c.p("hull.length"), z = s.sheer(stem) + h.camber;
    const sprit = k.translate(k.extrude([[stem - back!, -wide! / 2], [stem + reach, -tip! / 2], [stem + reach, tip! / 2], [stem - back!, wide! / 2]], thick!), [0, 0, z]);
    return [...shell(k, h, { bottom: "paint_bottom", side: "hull_white", stripe: "stripe_blue", deck: "deck_white", wood: "teak", window: "glass_dark" }, face), k.part("hull_white", plate(k, h, stern, false, !face), plate(k, h, stem, true), sprit), ...onDeck(c, h, face)];
  },
  C_keel: (c) => c.kit.part("paint_bottom", fin(c), bulb(c)),
  C_windscreen: windscreen,
  // the rails are the hull's, so that the light version has them: its lamps hang on them
  C_rails: (c) => {
    const k = c.kit, h = hullOf(c), s = hull(h), half = c.p("hull.length") / 2, [high, low] = c.arr("rails.height") as Vec2, inset = c.p("rails.inset"), [tube, wire] = c.arr("rails.tube") as Vec2;
    const posts = (c.arr("rails.posts") as number[]).map((x) => x * half), [b0, b1, b2] = (c.arr("rails.bow") as number[]).map((x) => x * half), [s0, s1, s2] = (c.arr("rails.stern") as number[]).slice(0, 3).map((x) => x * half), gap = (c.arr("rails.stern") as number[])[3]!;
    const foot = (x: number): Vec3 => { const y = Math.max(0, s.breadth(x) - inset); return [x, y, s.deck(x, y)]; }, up = (p: Vec3, by: number): Vec3 => [p[0], p[1], p[2] + by], bar = (line: Vec3[], r = tube) => k.tubePath(line, r, { segments: 6 });
    const port: Mesh[] = [
      ...posts.map((x) => bar([foot(x), up(foot(x), high)])),
      // round the bow: two legs and the rail over them to the middle
      bar([foot(b0!), up(foot(b0!), high), up(foot(b1!), high), [b2!, 0, foot(b2!)[2] + high]]), bar([foot(b1!), up(foot(b1!), high)]),
      // round the stern, as far as the way through
      bar([foot(s0!), up(foot(s0!), high), up(foot(s1!), high), up(foot(s2!), high), [s2!, gap, foot(s2!)[2] + high], [s2!, gap, s.deck(s2!, gap)]]), bar([foot(s1!), up(foot(s1!), high)]),
      ...[high, low].map((z) => bar([up(foot(s0!), z), ...posts.map((x) => up(foot(x), z)), up(foot(b0!), z)], wire)),
    ];
    const all = k.merge(port);
    return k.part("metal_bright", all, k.mirrorY(all));
  },
};
