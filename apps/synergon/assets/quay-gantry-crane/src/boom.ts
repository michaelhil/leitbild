// The boom, drawn from its hinge, and the links of its two forestays (0 the outer, 1 the inner), each from the pin it hangs by. The pins that join them belong to the part named first in the way
// from the apex: apex (trestle), upper link, boom.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { across, lug, slab, stations } from "./lib/steel.ts";

/** A link of a forestay on both sides: from its pin at the origin along its slope, an eye at each end, and its own pin at the far one if `pin` says how far it reaches. */
function link(c: Ctx, stay: 0 | 1, i: 0 | 1, y: number, far?: Vec2): { bars: Mesh[]; pins: Mesh[] } {
  const { kit: k } = c, long = (c.arr("stays.length") as Vec2[])[stay]![i], slope = (c.arr("stays.slope") as Vec2[])[stay]![i], [t, deep, r, pr] = c.arr("stays.bar") as number[], e = c.p("fine.eye"), play = pr! + c.p("boom.gap");
  const lay = (m: Mesh) => k.rotate(m, [0, 1, 0], -slope), bars: Mesh[] = [], pins: Mesh[] = [];
  for (const s of [1, -1]) {
    const y0 = s * y, d: Vec2 = [-deep! / 2, deep! / 2], end = far ? pr! : pr! + c.p("stays.play");
    bars.push(lay(lug(k, r!, play, long / 2, d, y0, t!, e)), lay(k.translate(lug(k, r!, end, -long / 2, d, y0, t!, e), [long, 0, 0])));
    if (far) pins.push(lay(across(k, long, 0, s > 0 ? far : [-far[1], -far[0]], pr!, e)));
  }
  return { bars, pins };
}
const lanes = (c: Ctx, stay: 0 | 1) => (c.arr("stays.lane") as Vec2[])[stay]!;
const upper = (stay: 0 | 1) => (c: Ctx) => { const [near, lane] = lanes(c, stay), t = (c.arr("stays.bar") as number[])[0]!, { bars, pins } = link(c, stay, 0, near, [near - t / 2, lane + t / 2 + t / 5]); return [c.kit.part("boom_yellow", ...bars), c.kit.part("steel_dark", ...pins)]; };
const lower = (stay: 0 | 1) => (c: Ctx) => c.kit.part("boom_yellow", ...link(c, stay, 1, lanes(c, stay)[1]).bars);

export const components: GroupModule["components"] = {
  C_boom: (c) => {
    const { kit: k } = c, [x0, x1, half, z0, z1] = c.arr("boom.box") as number[], [fy, ft] = c.arr("girder.flange") as Vec2, [ty, tw, th] = c.arr("girder.track") as number[], [rt, rd, rp] = c.arr("girder.rib") as number[], e = c.p("fine.eye");
    const [ey, et, er, reach, block] = c.arr("boom.eye") as number[], [pr] = c.arr("hinge.pin") as number[], [sl, sh] = c.arr("boom.stop") as Vec2, [ll, lw, lt] = c.arr("boom.light") as Vec3, [bt, , br, ar] = c.arr("stays.bar") as number[];
    const body = [slab(k, [x0!, x1!], [-half!, half!], [z0!, z1!]), slab(k, [x0!, x1!], [-fy, fy], [z0! - ft, z0!]), slab(k, [x1! - sl, x1!], [-fy, fy], [z0!, z0! + sh]), slab(k, [x1!, x1! + ll], [-lw / 2, lw / 2], [z1! - lt, z1!])], pins: Mesh[] = [], tracks: Mesh[] = [];
    for (const s of [1, -1]) {
      const mirrored = (from: number, to: number): Vec2 => s > 0 ? [from, to] : [-to, -from];
      body.push(lug(k, er!, pr! + c.p("boom.gap"), reach!, [-2 * er!, z1!], s * ey!, et!, e), slab(k, [block!, reach!], mirrored(half!, ey! - et! / 2), [-2 * er!, z1!]));
      (c.arr("stays.anchor") as Vec2[]).forEach(([ax, az], i) => {      // the stays' plates stand on the boom's top
        const [near, lane] = lanes(c, i as 0 | 1); body.push(k.translate(k.rotate(lug(k, br!, ar!, az - z1!, [-br!, br!], s * near, bt!, e), [0, 1, 0], Math.PI / 2), [ax, 0, az]));
        pins.push(across(k, ax, az, mirrored(near - bt!, lane + bt! / 2 + bt! / 5), ar!, e));
      });
      tracks.push(slab(k, [x0!, x1! - sl], mirrored(ty! - tw! / 2, ty! + tw! / 2), [z0!, z0! + th!]));
      if (c.p("fine.detail")) for (const x of stations(reach!, x1!, rp!)) body.push(slab(k, [x - rt! / 2, x + rt! / 2], mirrored(half!, half! + rd!), [z0!, z1!]));
    }
    return [k.part("boom_yellow", ...body), k.part("steel_dark", ...pins, ...tracks)];
  },
  C_upper_stay_outer: upper(0), C_upper_stay_inner: upper(1),
  C_lower_stay_outer: lower(0), C_lower_stay_inner: lower(1),
};
