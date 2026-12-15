// The mast, its head and the laser scanner. The tubes are drawn as they stand when the mast is down, heights from the ground; the head from where it turns and tilts.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lens } from "../../../generator/lens.ts";
import { softBox } from "../../../generator/panels.ts";
import { bends, ringOf, rounded, turned } from "../../../generator/skin.ts";
import { aside, lay } from "./lib/plain.ts";

const SHELL = "shell_paint", BLACK = "hull_black", GLOSS = "gloss_black";
type Four = [number, number, number, number];
const NAMES = ["C_mast", "C_mast_first", "C_mast_second", "C_mast_third"];

/** A tube with its collar; the innermost has the plate under the head instead, the outermost a ring on the deck. */
function tube(c: Ctx): Part {
  const k = c.kit, i = NAMES.indexOf(c.id), list = (key: string) => (c.arr("mast." + key) as number[])[i]!, r = list("radii"), top = list("tops"), edge = c.p("fine.edge"), [, , , segments] = c.arr("fine.corners") as Four, inner = r - c.p("mast.wall"), [more, high] = c.arr("mast.collar") as Vec2;
  const [R, h] = i === NAMES.length - 1 ? c.arr("mast.plate") as Vec2 : [r * more, high], [foot, up] = c.arr("mast.foot") as Vec2, deck = c.p("whole.deck");
  return k.part(i ? "tube_satin" : "mast_satin", turned(k, rounded([[inner, list("from")], [r, list("from")], [r, top - h], [R, top - h, edge], [R, top, edge], [inner, top]]), segments), ...(i ? [] : [ringOf(k, r, foot, deck, deck + up, segments, edge)]));
}

function head(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), [, , round, segments] = c.arr("fine.corners") as Four, [deep, w, from, to] = c.arr("head.block") as Four, [, wide, , y] = c.arr("head.pod") as Four, low = (c.arr("mast.tops") as number[]).at(-1)! - c.p("head.height"), reach = y - wide / 2;
  return [k.part(SHELL, k.translate(softBox(deep, w, to - from, c.p("head.corner"), 2), [0, 0, from]), k.translate(k.cylinder(c.p("head.base"), from - low + edge, { segments, bevel: edge }), [0, 0, low]), aside(k, k.cylinder(c.p("head.axle"), 2 * reach, { segments: round }), reach)),
    k.part("lamp_amber", k.translate(k.cylinder(c.p("head.amber"), c.p("whole.height") - c.p("head.height") - to, { segments: round, bevel: 2 * edge }), [0, 0, to]))];
}
/** Left the eye for daylight over the range finder, right the one for heat: never two alike. The spot lamp hangs under the left one. */
function pods(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), [, , round, segments] = c.arr("fine.corners") as Four, [long, w, high, y] = c.arr("head.pod") as Four, pod = k.translate(softBox(long, w, high, c.p("head.corner"), 2), [0, 0, -high / 2]), at = (m: Mesh, side: number, up: number) => k.translate(lay(k, m), [long / 2, side * y, up]);
  const [up, radius, out, rim, deep, glass, dome] = c.arr("head.day") as [...Four, number, number, number], day = lens(k, { radius, high: out, rim, deep, steps: 3, glass, dome, corners: segments }), [fz, fr, fo] = c.arr("head.finder") as Vec3, [hz, hr, ho] = c.arr("head.heat") as Vec3, [sx, sr, sl, sg] = c.arr("head.spot") as Four;
  const spot = (r: number, from: number, l: number) => k.translate(lay(k, k.cylinder(r, l, { segments: round, bevel: edge })), [from, y, -high / 2 - sr]);
  return [k.part(SHELL, ...[-y, y].map((q) => k.translate(pod, [0, q, 0])), spot(sr, sx - sl, sl)), k.part(GLOSS, at(day.rings, 1, up), at(day.glass, 1, up), at(k.cylinder(fr, fo, { segments: round, bevel: edge }), 1, fz)),
    k.part("heat_window", at(k.cylinder(hr, ho, { segments, bevel: 2 * edge }), -1, hz)), k.part("lamp_white", spot(sg, sx, 2 * edge))];
}

/** A drum on a short post, alone in its hoop on the front deck. */
function scanner(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), deck = c.p("whole.deck"), [steps, rod, , segments] = c.arr("fine.corners") as Four, [x, z, r, high] = c.arr("scanner.drum") as Four, [pr, t] = c.arr("scanner.plates") as Vec2, [half, top, hr, bend] = c.arr("scanner.hoop") as Four;
  const upright = (R: number, from: number, to: number, bevel = 0) => k.translate(k.cylinder(R, to - from, { segments, bevel }), [x, 0, from]), over = top - hr;
  return [k.part(BLACK, upright(c.p("scanner.post"), deck, z - t + edge), upright(pr, z - t, z, 2 * edge), upright(pr, z + high, z + high + t, 2 * edge), k.tubePath(bends([[x, -half, deck], [x, -half, over], [x, half, over], [x, half, deck]], bend, steps), hr, { segments: rod })), k.part(GLOSS, upright(r, z, z + high))];
}

export const components: GroupModule["components"] = { ...Object.fromEntries(NAMES.map((n) => [n, tube])), C_camera_head: head, C_camera_pods: pods, C_laser_scanner: scanner };
