// What people sit on and stand at. Plain bodies in the right places.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { softBox } from "../../../generator/panels.ts";
import { rounded, TAU, type Corner } from "../../../generator/skin.ts";

function seat(c: Ctx): Mesh[] {
  const { kit } = c, [r, high] = c.arr("seats.foot") as Vec2, [cl, cw, ch] = c.arr("seats.cushion") as Vec3, [bt, bw, bh] = c.arr("seats.back") as Vec3, e = c.p("seats.round"), n = c.p("fine.turn");
  const [sl, st, sh] = c.arr("seats.sides") as Vec3;
  return [kit.cylinder(r, high, { segments: 4 * n }), kit.translate(softBox(cl, cw, ch, e, n), [0, 0, high]), ...[1, -1].map((s) => kit.translate(softBox(sl, st, sh, e, n), [(cl - sl) / 2, (s * (cw - st)) / 2, high + ch])), kit.translate(softBox(bt!, bw!, bh!, e, n), [-(cl - bt!) / 2, 0, high + ch])];
}

export const components: GroupModule["components"] = {
  C_console: (c) => {
    const { kit } = c, half = c.p("console.half"), sole = c.p("deck.sole"), [x, y, long, wide, from, to] = c.arr("console.base") as number[];
    const body = kit.translate(kit.rotate(kit.extrude(rounded(c.arr("console.profile") as Corner[]), 2 * half), [1, 0, 0], TAU / 4), [0, half, sole]);
    const [px, py, pz, ph, pw, pt] = c.arr("console.panel") as number[], panel = kit.translate(kit.rotate(softBox(ph!, pw!, pt!, pt! / 2), [0, 1, 0], -c.p("helm.lean")), [px!, py!, sole + pz!]);
    const [sx, sy, sz, sr, sh] = c.arr("console.switch") as number[], stop = kit.translate(kit.rotate(kit.cylinder(sr!, sh!, { segments: c.p("fine.round") }), [0, 1, 0], -c.p("helm.lean")), [sx!, sy!, sole + sz!]);
    return [kit.part("gelcoat", body), kit.part("trim_dark", panel, kit.translate(softBox(long!, wide!, to! - from!, c.p("small.round")), [x!, y!, sole + from!])), kit.part("switch_red", stop)];
  },
  C_windscreen: (c) => {
    const { kit } = c, [back, front, half, t, r] = c.arr("screen.plan") as number[], aft = c.p("screen.lean"), narrow = c.p("screen.narrow"), profile = c.arr("console.profile") as number[][], foot = c.p("deck.sole") + Math.max(...profile.map((p) => p[1]!));
    const u = rounded([[back!, -half!, 0], [front!, -half!, r!], [front!, half!, r!], [back!, half!, 0], [back!, half! - t!, 0], [front! - t!, half! - t!, r! - t!], [front! - t!, -(half! - t!), r! - t!], [back!, -(half! - t!), 0]] as Corner[]);
    return kit.part("screen_tint", kit.loft([u.map(([x, y]): Vec3 => [x, y, foot]), u.map(([x, y]): Vec3 => [x - aft, y * narrow, c.p("screen.top")])], { crease: c.p("fine.crease") }));
  },
  C_helm_seat_port: (c) => [c.kit.part("cushion_grey", ...seat(c))],
  C_helm_seat_starboard: (c) => [c.kit.part("cushion_grey", ...seat(c))],
  C_bench_lid: (c) => {
    const { kit } = c, [x0, x1, half, low] = c.arr("bench.lid") as number[], [board, cushion] = c.arr("bench.thick") as Vec2, long = x1! - x0!, at = (m: Mesh, z: number) => kit.translate(m, [(x0! + x1!) / 2, 0, z]);
    return [kit.part("gelcoat", at(kit.box(long, 2 * half!, board), low!)), kit.part("cushion_grey", at(softBox(long, 2 * half!, cushion, c.p("seats.round"), c.p("fine.turn")), low! + board))];
  },
  C_bow_cushion: (c) => { const { kit } = c, [low, thick] = c.arr("bow.high") as Vec2; return kit.part("cushion_grey", kit.translate(kit.extrude(rounded(c.arr("bow.cushion") as Corner[]), thick, { bevelTop: thick / 4 }), [0, 0, low])); },
};
