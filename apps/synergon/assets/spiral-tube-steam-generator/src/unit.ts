// The steam generator without its tubes: the head that everything hangs from, the shell, the collector, the feed ring with its eight pipes. This much is built for the light version too. Sizes: params/unit.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, around, pierced, polar, turned } from "../../../generator/skin.ts";
import { arcBlock, hollow, lattice, pipe } from "../../../generator/lattice.ts";
import { heads, lathe, look, ring } from "./lib/shapes.ts";
import { winding } from "./lib/spiral.ts";

/** Into how many flat pieces a round thing is drawn: a large one, one a hand spans, a small one. */
export const seg = (c: Ctx) => c.arr("look.round") as Vec3;
/** Whether what lies inside is drawn too: not in the light version, which is closed and only seen from outside. */
const whole = (c: Ctx) => c.p("look.inside") > 0;
export const circle = (r: number, n: number, [x, y]: Vec2 = [0, 0]): Vec2[] => Array.from({ length: n }, (_, i) => [x + r * Math.cos(i / n * TAU), y + r * Math.sin(i / n * TAU)]);
export const round = (r: number, a: number): Vec2 => [r * Math.cos(a), r * Math.sin(a)];
/** A round plate and the holes in it for what goes through: the collector, if it is asked for, the eight feed pipes, the thermometer. A pipe that stands across its rim leaves a
 *  notch there instead of a hole. */
export function plate(c: Ctx, R: number, collector: boolean): { rim: Vec2[]; holes: Vec2[][] } {
  const g = c.p("look.gap"), [r] = c.arr("feed.pipe") as Vec2, at = c.p("feed.pipe_at"), [t] = c.arr("thermometer.sleeve") as Vec2, [q] = c.arr("collector.r") as Vec2, ro = r + g, angles = c.arr("tubes.group_at") as number[], inside = [...collector ? [circle(q + g, seg(c)[1])] : [], circle(t + g, seg(c)[2], round(at, c.p("thermometer.at")))];
  if (R > at + ro) return { rim: circle(R, seg(c)[0]), holes: [...inside, ...angles.map((a) => circle(ro, seg(c)[2], round(at, a)))] };
  // where the rim meets a pipe's hole, seen from the middle and from the pipe
  const half = Math.acos((R * R + at * at - ro * ro) / (2 * R * at)), far = Math.PI - Math.acos((at * at + ro * ro - R * R) / (2 * at * ro)), turn = (a: number) => (a % TAU + TAU) % TAU, rim: { a: number; p: Vec2 }[] = [];
  for (let i = 0; i < seg(c)[0]; i++) { const a = i / seg(c)[0] * TAU; if (angles.every((b) => Math.abs(turn(a - b + Math.PI) - Math.PI) > half + TAU / seg(c)[0] / 4)) rim.push({ a, p: round(R, a) }); }
  for (const b of angles) for (let i = 0; i <= seg(c)[2]; i++) { const q = far + (TAU - 2 * far) * i / seg(c)[2], [x, y] = round(at, b); rim.push({ a: turn(b) - half + 2 * half * (1 - i / seg(c)[2]) + (turn(b) - half < 0 ? TAU : 0), p: [x + ro * Math.cos(b + q), y + ro * Math.sin(b + q)] }); }
  return { rim: rim.sort((x, y) => x.a - y.a).map((x) => x.p), holes: inside };
}
/** A ring of pipe lying flat: a torus with its bore. */
const tyre = (c: Ctx, R: number, z: number, ro: number, ri: number): Mesh[] => { const one = (r: number) => turned(c.kit, Array.from({ length: seg(c)[1] / 2 }, (_, i): Vec2 => [R + r * Math.cos(i / (seg(c)[1] / 2) * TAU), z + r * Math.sin(i / (seg(c)[1] / 2) * TAU)]), seg(c)[1]); return whole(c) ? [one(ro), hollow(one(ri))] : [one(ro)]; };
const stub = (c: Ctx, at: number, z: number, from: number, to: number, ro: number, ri: number): Mesh[] => { const [wide, thick] = c.arr("feed.flange") as Vec2, k = c.kit, way = (r: number): Vec3 => polar(r, at, z); return [pipe([way(from), way(to)], ro, whole(c) ? ri : 0, seg(c)[1]), aim(k, ring(k, ro + c.p("look.gap"), ro + wide / 2, 0, thick, (c.arr("look.edge") as Vec3)[0], seg(c)[1]), way(to - thick), polar(1, at, 0))]; };

export const components: GroupModule["components"] = {
  C_head(c) {
    const { k, e } = look(c), R = c.p("head.across") / 2, [z0, z1] = c.arr("head.plate") as Vec2, n = c.p("head.bolt_count"), [pitch, thread] = c.arr("head.bolts") as Vec2, [rs, t, first, last] = c.arr("head.sheets") as number[], sheets = c.p("head.sheet_count"), [rr, rod] = c.arr("head.rods") as Vec2, rods = c.p("head.rod_count"), a0 = TAU / rods / 2;
    const bolts = Array.from({ length: n }, (_, i) => circle(thread / 2 + e / 2, seg(c)[2] / 2, round(pitch, (i + 1 / 2) / n * TAU)));
    const top = plate(c, R, true); if (!whole(c)) return k.part("head_steel", turned(k, [[0, last!], [rs!, last!], [rs!, z0], [R, z0], [R, z1], [0, z1]], seg(c)[0]));
    const under = plate(c, rs!, true), body = k.translate(pierced(k, top.rim, [...top.holes, ...bolts], z1 - z0, e), [0, 0, z0]);
    const thin = pierced(k, under.rim, under.holes, t!), stay = around(k, k.translate(k.cylinder(rod, z0 - last! + t!, { segments: seg(c)[2] }), [rr, 0, last! - t!]), rods, a0);
    return [k.part("head_steel", body, stay), k.part("shield_steel", ...Array.from({ length: sheets }, (_, i) => k.translate(thin, [0, 0, first! + (last! - first!) * i / (sheets - 1)])))];
  },
  /** One wall with the opening for the hot lead, the window to the pump and the four gas holes. */
  C_shell(c) {
    const { k } = look(c), g = c.p("look.gap"), ro = c.p("shell.across") / 2, ri = ro - c.p("shell.wall"), [low, high, foot] = c.arr("shell.z") as Vec3, [i0, i1, iw] = c.arr("shell.inlet") as Vec3, [w0, w1, ww] = c.arr("shell.window") as Vec3, [v0, v1, vw] = c.arr("shell.vents") as Vec3;
    const half = (w: number) => Math.asin(w / ro), open = [{ row: 3, at: [c.p("shell.inlet_at")], half: half(iw) }, { row: 1, at: [Math.PI], half: half(ww) }, { row: 5, at: c.arr("shell.vents_at") as number[], half: half(vw) }], turn = (a: number) => (a % TAU + TAU) % TAU;
    const cuts = open.flatMap((o) => o.at.flatMap((a) => [turn(a - o.half), turn(a + o.half)])), step = TAU / seg(c)[0], angles = [...cuts, ...Array.from({ length: seg(c)[0] }, (_, i) => i * step).filter((a) => !cuts.some((q) => Math.abs(q - a) < step / 3))].sort((a, b) => a - b), rows = [low + foot + g, w0, w1, i0, i1, v0, v1, high];
    const mid = (i: number) => (angles[i]! + (angles[i + 1] ?? angles[0]! + TAU)) / 2, apart = (a: number, b: number) => Math.abs(turn(a - b + Math.PI) - Math.PI);
    const wall = lattice(angles.length, rows.length - 1, (i, j, s) => polar(s ? ro : ri, angles[i]!, rows[j]!), { wrap: true, open: (i, j) => open.some((o) => o.row === j && o.at.some((a) => apart(mid(i), a) < o.half)) });
    const steel = k.part("shell_steel", wall, turned(k, [[0, low], [ro, low], [ro, low + foot], [0, low + foot]], seg(c)[0]));
    if (whole(c)) return steel;
    // the light version is empty inside: a dark field behind each opening, a little larger than it
    const t = ro - ri, dark = open.flatMap((o) => o.at.map((a) => arcBlock(ri - t, ri - t / 4, rows[o.row]! - t, rows[o.row + 1]! + t, a - o.half - t / ro, a + o.half + t / ro, 4)));
    return [steel, k.part("bore_dark", ...dark)];
  },
  C_steam_collector(c) {
    const { k, e } = look(c), g = c.p("look.gap"), [ro, ri] = c.arr("collector.r") as Vec2, [low, top, foot] = c.arr("collector.z") as Vec3, [rf, f0] = c.arr("collector.flange") as Vec2, so = c.p("collector.steam_across") / 2, [si, z, far] = c.arr("collector.steam") as number[], [mr, mt] = c.arr("collector.mouth") as Vec2, w = winding(c), pipes = stub(c, c.p("collector.steam_at"), z!, ro - e, far!, so, si!);
    if (!whole(c)) return k.part("collector_steel", turned(k, [[0, low], [ro, low], [ro, f0], [rf, f0], [rf, top], [0, top]], seg(c)[1]), ...pipes);
    const body = turned(k, [[0, low], [ro - e, low], [ro, low + e], [ro, f0], [rf, f0], [rf, top], [ri, top], [ri, low + foot], [0, low + foot]], seg(c)[1]);
    const mouth = k.extrude(circle(mr, 6), mt), mouths = Array.from({ length: w.count }, (_, i) => { const a = w.mouth(i); return aim(k, mouth, polar(ri * Math.cos(Math.PI / seg(c)[1]) - mt - g / 4, a, w.height(i)), polar(1, a, 0)); });
    return [k.part("collector_steel", body, ...pipes), k.part("bore_dark", ...mouths)];
  },
  C_feed_ring(c) {
    const k = c.kit, ro = c.p("feed.ring_across") / 2, [R, z, ri] = c.arr("feed.ring") as number[], [bo, bi] = c.arr("feed.branch") as Vec2, far = c.p("feed.inlet"), at = c.p("feed.pipe_at"), neck = (c.arr("feed.neck") as Vec2)[0], g = c.p("look.gap");
    const branches = (c.arr("tubes.group_at") as number[]).map((a) => pipe([polar(R! + ro - bo, a, z!), polar(at - neck - g, a, z!)], bo, whole(c) ? bi : 0, seg(c)[2]));
    return k.part("feed_steel", ...tyre(c, R!, z!, ro, ri!), ...branches, ...stub(c, c.p("feed.inlet_at"), z!, R! + ro * 3 / 4, far, ro, ri!));
  },
  C_feed_pipes(c) {
    const k = c.kit, [ro, ri, low, top] = c.arr("feed.pipe") as number[], [rn, from] = c.arr("feed.neck") as Vec2, at = c.p("feed.pipe_at");
    const one = turned(k, !whole(c) ? [[0, low!], [ro!, low!], [ro!, from], [rn, from], [rn, top!], [0, top!]] : [[0, low!], [ro!, low!], [ro!, from], [rn, from], [rn, top!], [ri!, top!], [ri!, low! + ri!], [0, low! + ri!]], seg(c)[2]);
    return k.part("feed_steel", ...(c.arr("tubes.group_at") as number[]).map((a) => k.translate(one, polar(at, a, 0))));
  },
};
