// The dolphin: a concrete cap on six steel piles, fender panels on both long sides, and what stands on the cap.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { bar, block, panel, post, rail, spaced } from "./lib/plain.ts";

export const components: GroupModule["components"] = {
  C_piles(c) { const k = c.kit, [r, toe] = c.arr("piles.pile") as Vec2, top = (c.arr("cap.levels") as Vec2)[0]; return k.part("pile_steel", ...(c.arr("piles.at") as Vec2[]).map((at) => post(k, at, r, toe, top, c.p("piles.corners")))); },
  C_cap(c) {
    const k = c.kit, [x, y] = c.arr("cap.half") as Vec2, [low, high] = c.arr("cap.levels") as Vec2, [wall, foot, reach] = c.arr("cap.wall") as Vec3, edge = c.p("cap.edge"), [kw, kh] = c.arr("cap.kerb") as Vec2, gap = c.p("cap.gap");
    const kerb = [-1, 1].flatMap((s) => [block(k, [-x, x, s > 0 ? y - kw : -y, s > 0 ? y : kw - y, high, high + kh]), ...[-1, 1].map((t) => block(k, [s > 0 ? x - kw : -x, s > 0 ? x : kw - x, t > 0 ? gap : kw - y, t > 0 ? y - kw : -gap, high, high + kh]))]);
    return [k.part("concrete", block(k, [-x, x, -y, y, low, high], edge), ...[-1, 1].map((s) => block(k, [-reach, reach, s > 0 ? y - wall : -y, s > 0 ? y : wall - y, foot, low]))), k.part("signal_yellow", ...kerb)];
  },
  C_fender_panels(c) {
    const k = c.kit, y = (c.arr("cap.half") as Vec2)[1], face = c.p("panel.face"), steel: Mesh[] = [], black: Mesh[] = [];
    for (const x of c.arr("panel.at") as number[]) { const one = panel(c, x, face, y); steel.push(...one.steel, ...one.steel.map((m) => k.mirrorY(m))); black.push(...one.black, ...one.black.map((m) => k.mirrorY(m))); }
    return [k.part("zinc_grey", ...steel), k.part("rubber_black", ...black)];
  },
  C_bollard(c) {
    const k = c.kit, deck = (c.arr("cap.levels") as Vec2)[1], [x, y, apart] = c.arr("bollard.at") as Vec3, one = k.revolve(c.arr("bollard.shape") as Vec2[], { segments: c.p("piles.corners") }), [bx, by, bz] = c.arr("bollard.base") as Vec3;
    return k.part("signal_yellow", block(k, [x - bx / 2, x + bx / 2, y - by / 2, y + by / 2, deck, deck + bz]), ...[-1, 1].map((s) => k.translate(one, [x + s * apart / 2, y, deck + bz])));
  },
  C_railing(c) {
    const k = c.kit, deck = (c.arr("cap.levels") as Vec2)[1], [x, gap, end] = c.arr("railing.at") as Vec3, [r, high, middle] = c.arr("railing.tube") as Vec3, n = c.p("railing.corners"), count = c.p("railing.posts");
    return k.part("zinc_grey", ...[-1, 1].flatMap((s) => [-1, 1].flatMap((t) => { const a = Math.min(t * gap, t * end), b = Math.max(t * gap, t * end); return [...spaced(a, b, count).map((y) => post(k, [s * x, y], r, deck, deck + high - r, n)), ...[high - r, middle].map((z) => bar(k, [s * x, deck + z], r, a - r, b + r, n))]; })));
  },
  C_rescue_ladder(c) {
    const k = c.kit, [x, half, r, out] = c.arr("ladder.at") as number[], [foot, top, step, rung] = c.arr("ladder.up") as number[], side = (c.arr("cap.half") as Vec2)[1], y = side + out!, n = c.p("railing.corners"), [low, deck] = c.arr("cap.levels") as Vec2;
    const holds = [low + r! * 4, deck - r! * 4].flatMap((z) => [-1, 1].map((s) => block(k, [x! + s * half! - r!, x! + s * half! + r!, side, y, z - r!, z + r!])));
    return k.part("signal_yellow", ...[-1, 1].map((s) => post(k, [x! + s * half!, y], r!, foot!, top!, n)), ...spaced(foot! + step! / 2, deck - step! / 2, Math.round((deck - foot!) / step!)).map((z) => rail(k, [y, z], rung!, x! - half!, x! + half!, n)), ...holds);
  },
  C_marker_light(c) { const k = c.kit, deck = (c.arr("cap.levels") as Vec2)[1], [x, y] = c.arr("marker.at") as Vec2, [r, high] = c.arr("marker.post") as Vec2; return k.part("zinc_grey", post(k, [x, y], r, deck, deck + high, c.p("railing.corners"))); },
  C_marker_lamp(c) { const k = c.kit, deck = (c.arr("cap.levels") as Vec2)[1], [x, y] = c.arr("marker.at") as Vec2, high = (c.arr("marker.post") as Vec2)[1], [r, h] = c.arr("marker.light") as Vec2; return k.part("lamp_red", post(k, [x, y], r, deck + high, deck + high + h, c.p("railing.corners"))); },
};
