// The mast, its head and the laser scanner. The tubes are drawn as they stand when the mast is down, heights from the ground; the head from where it turns and tilts.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lens } from "../../../generator/lens.ts";
import { softBox } from "../../../generator/panels.ts";
import { aim, around, bends, hex, pierced, ringOf, rounded, turned } from "../../../generator/skin.ts";
import { about, aside, lay } from "./lib/plain.ts";

const SHELL = "shell_paint", BLACK = "hull_black", GLOSS = "gloss_black";
type Four = [number, number, number, number];
const NAMES = ["C_mast", "C_mast_first", "C_mast_second", "C_mast_third"];

/** A tube with its collar; the innermost has the plate under the head instead, the outermost a ring on the deck. */
function tube(c: Ctx): Part {
  const k = c.kit, i = NAMES.indexOf(c.id), list = (key: string) => (c.arr("mast." + key) as number[])[i]!, r = list("radii"), top = list("tops"), edge = c.p("fine.edge"), [, , , segments] = c.arr("fine.corners") as Four, inner = r - c.p("mast.wall"), [more, high] = c.arr("mast.collar") as Vec2;
  const [R, h] = i === NAMES.length - 1 ? c.arr("mast.plate") as Vec2 : [r * more, high], [foot, up] = c.arr("mast.foot") as Vec2, deck = c.p("whole.deck");
  const [out, line] = c.arr("mast.line") as Vec2, [nr, nl] = c.arr("mast.knob") as Vec2, [, , round] = c.arr("fine.corners") as Vec3, last = i === NAMES.length - 1, mid = top - h / 2, collar = last ? [] : [ringOf(k, R - edge, R + out, mid - line / 2, mid + line / 2, segments), aim(k, k.cylinder(nr, nl, { segments: round, bevel: edge }), [-R + edge, 0, mid], [-1, 0, 0])];
  // the outermost is bolted to the deck
  const [reach, thick, tall] = c.arr("mast.web") as Vec3, [at, flats, proud] = c.arr("mast.screw") as Vec3, n = 8, webs = i ? [] : [around(k, about(k, [(r + reach) / 2 - edge, 0, deck + up + tall / 2], [reach - r, thick, tall], edge), n / 2), around(k, k.translate(hex(k, flats, proud), [at, 0, deck + up]), n, Math.PI / n)];
  return k.part(i ? "tube_satin" : "mast_satin", ...collar, ...webs, turned(k, rounded([[inner, list("from")], [r, list("from")], [r, top - h], [R, top - h, edge], [R, top, edge], [inner, top]]), segments), ...(i ? [] : [ringOf(k, r, foot, deck, deck + up, segments, edge)]));
}

function head(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), [, , round, segments] = c.arr("fine.corners") as Four, [deep, w, from, to] = c.arr("head.block") as Four, [, wide, , y] = c.arr("head.pod") as Four, low = (c.arr("mast.tops") as number[]).at(-1)! - c.p("head.height"), reach = y - wide / 2, [ro, rh] = c.arr("head.ribs") as Vec2, n = c.p("head.rib_count"), R = c.p("head.base"), [foot, share] = c.arr("head.amber_foot") as Vec2, tall = c.p("whole.height") - c.p("head.height") - to, [, jw, jo] = c.arr("head.joint") as Vec3, [steps] = c.arr("fine.corners") as Vec2, outline = k.roundedRectOutline(deep, w, c.p("head.corner"), steps), ribs = Array.from({ length: n }, (_, i) => ringOf(k, R - edge, R + ro, low + ((i + .5) / n) * (from - low) - rh / 2, low + ((i + .5) / n) * (from - low) + rh / 2, segments));
  return [k.part(SHELL, ...ribs, k.translate(softBox(deep, w, to - from, c.p("head.corner"), 2), [0, 0, from]), k.translate(k.cylinder(c.p("head.base"), from - low + edge, { segments, bevel: edge }), [0, 0, low]), aside(k, k.cylinder(c.p("head.axle"), 2 * reach, { segments: round }), reach)),
    k.part(BLACK, k.translate(k.cylinder(foot, tall * share, { segments: round, bevel: edge }), [0, 0, to]), k.translate(pierced(k, k.offsetOutline(outline, -jo), [k.offsetOutline(outline, edge / 2)], jw), [0, 0, c.p("head.block_joint")])), k.part("lamp_amber", k.translate(k.cylinder(c.p("head.amber"), tall * (1 - share), { segments: round, bevel: 3 * edge }), [0, 0, to + tall * share]))];
}
/** Left the eye for daylight over the range finder, right the one for heat: never two alike. The spot lamp hangs under the left one. */
function pods(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), [, , round, segments] = c.arr("fine.corners") as Four, [long, w, high, y] = c.arr("head.pod") as Four, pod = k.translate(softBox(long, w, high, c.p("head.corner"), 2), [0, 0, -high / 2]), at = (m: Mesh, side: number, up: number) => k.translate(lay(k, m), [long / 2, side * y, up]);
  const [up, radius, out, rim, deep, glass, dome] = c.arr("head.day") as [...Four, number, number, number], day = lens(k, { radius, high: out, rim, deep, steps: 3, glass, dome, corners: segments }), [fz, fr, fo] = c.arr("head.finder") as Vec3, [hz, hr, ho, hrim, hdeep, hglass, hdome] = c.arr("head.heat") as number[] as [...Four, number, number, number], heat = lens(k, { radius: hr, high: ho, rim: hrim, deep: hdeep, steps: 2, glass: hglass, dome: hdome, corners: segments }), [sx, sr, sl, sg] = c.arr("head.spot") as Four;
  const spotRing = (r: number, from: number, l: number) => k.translate(lay(k, k.cylinder(r, l, { segments: round })), [from, y, -high / 2 - sr]);
  const spot = (r: number, from: number, l: number) => k.translate(lay(k, k.cylinder(r, l, { segments: round, bevel: edge })), [from, y, -high / 2 - sr]);
  const [hl, hw, ht] = c.arr("head.hood") as Vec3, [fl, ft, fh] = c.arr("head.fins") as Vec3, n = c.p("head.fin_count"), [so, st, next] = c.arr("head.spot_fins") as Vec3, [kr, back, bend] = c.arr("head.spot_cable") as Vec3, [steps, rod] = c.arr("fine.corners") as Vec2, zs = -high / 2 - sr, rear = sx - sl;
  const [pw, ph, pt, pr] = c.arr("head.face") as Four, [fy, fz2, fsr, fsh] = c.arr("head.face_screw") as Four, [back2, jw, jo] = c.arr("head.joint") as Vec3, corner = c.p("head.corner"), front = (m: Mesh, q: number, a = 0, b = 0) => k.translate(lay(k, m), [long / 2, q + a, b]), plate = k.extrude(k.roundedRectOutline(ph, pw, pr, steps), pt, { bevel: edge / 2 }), screw = k.translate(k.cylinder(fsr, fsh, { segments: rod }), [0, 0, pt]), section = k.roundedRectOutline(high, w, corner, steps);
  const dark = [-y, y].flatMap((q) => [front(plate, q), k.translate(lay(k, pierced(k, k.offsetOutline(section, -jo), [k.offsetOutline(section, edge / 2)], jw)), [long / 2 - back2, q, 0])]), bright = [-y, y].flatMap((q) => [-1, 1].flatMap((a) => [-1, 1].map((b) => front(screw, q, a * fy, b * fz2))));
  const extra = [-y, y].flatMap((q) => [about(k, [long / 2 + hl / 2 - edge, q, high / 2 - ht / 2], [hl, hw, ht], ht / 4), ...Array.from({ length: n }, (_, i) => about(k, [-long / 2 - fl / 2 + edge, q + ((i + .5) / n - .5) * (w - 2 * c.p("head.corner")), 0], [fl, ft, fh]))]), rings = Array.from({ length: c.p("head.spot_fin_count") }, (_, i) => spotRing(sr + so, rear + (i + 1) * next, st));
  return [k.part(SHELL, ...extra, ...rings, ...[-y, y].map((q) => k.translate(pod, [0, q, 0])), spot(sr, sx - sl, sl)), k.part("lens_glass", at(day.glass, 1, up)), k.part(GLOSS, k.tubePath(bends([[rear + edge, y, zs], [rear - back, y, zs], [rear - back, y, edge - high / 2]], bend, steps), kr, { segments: rod }), at(day.rings, 1, up), at(heat.rings, -1, hz), at(k.cylinder(fr, fo, { segments: round, bevel: edge }), 1, fz)),
    k.part("heat_window", at(heat.glass, -1, hz)), k.part(BLACK, ...dark), k.part("screw_steel", ...bright), k.part("lamp_white", spot(sg, sx, 2 * edge))];
}

/** A drum on a short post, alone in its hoop on the front deck. */
function scanner(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), deck = c.p("whole.deck"), [steps, rod, , segments] = c.arr("fine.corners") as Four, [x, z, r, high] = c.arr("scanner.drum") as Four, [pr, t] = c.arr("scanner.plates") as Vec2, [half, top, hr, bend] = c.arr("scanner.hoop") as Four;
  const upright = (R: number, from: number, to: number, bevel = 0) => k.translate(k.cylinder(R, to - from, { segments, bevel }), [x, 0, from]), over = top - hr;
  const [fr, fh] = c.arr("scanner.foot") as Vec2, feet = [-half, half].map((q) => k.translate(k.cylinder(fr, fh, { segments: 2 * rod, bevel: 2 * edge }), [x, q, deck]));
  return [k.part(BLACK, ...feet, upright(c.p("scanner.post"), deck, z - t + edge), upright(pr, z - t, z, 2 * edge), upright(pr, z + high, z + high + t, 2 * edge), k.tubePath(bends([[x, -half, deck], [x, -half, over], [x, half, over], [x, half, deck]], bend, steps), hr, { segments: rod })), k.part(GLOSS, upright(r, z, z + high))];
}

export const components: GroupModule["components"] = { ...Object.fromEntries(NAMES.map((n) => [n, tube])), C_camera_head: head, C_camera_pods: pods, C_laser_scanner: scanner };
