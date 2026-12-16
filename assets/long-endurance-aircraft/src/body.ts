// The body: a tub in front with the round opening for the camera ball, a whole body behind it, a thin cover round the engine. On the tub lies the hood, a thin shell;
// under it the dish and the boxes. Below the belly the trough of the radar, which follows the skin.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { aim, mix, ringOf, turned } from "../../../generator/skin.ts";
import { belly, places, row, shell, side, tub, whole } from "./lib/hull.ts";
import { laid, pair, sided, x } from "./lib/place.ts";

const SHELL = "shell_paint", HOOD = "hood_paint", BLACK = "frame_black", SMOOTH = { crease: 40 };

/** Where each point of the body lies in its picture: from the nose back, and by its height; the left side has the upper half of it, the right side the lower. */
function soiled(c: Ctx, m: Mesh): Mesh {
  const [long, low, high] = c.arr("body.picture") as Vec3, nose = x(c, 0), inside = c.p("body.picture_edge");
  return sided(m, ([ahead, , up], left) => [(nose - ahead) / long, (Math.min(1 - inside, Math.max(inside, 1 - (up - low) / high)) + (left ? 0 : 1)) / 2]);
}
function body(c: Ctx): Part[] {
  const k = c.kit, to = c.p("body.hood_to"), bay = c.p("body.bay_from"), end = (c.arr("body.rows") as number[][]).at(-1)![0]!, axis = c.p("engine.axis"), thick = c.p("body.skin"), [at] = c.arr("camera.at") as Vec2, [r] = c.arr("body.pocket") as Vec2, steps = c.p("body.pocket_steps"), segments = c.p("body.collar_corners");
  // where the opening is, rings of its own; elsewhere those of the skin
  const opening = Array.from({ length: steps + 1 }, (_, i) => at - r * Math.cos((Math.PI * i) / steps)), front = [...places(c, 0, to).filter((b) => Math.abs(b - at) > r + c.p("body.seam")), ...opening].sort((a, b) => a - b);
  const [plate, deep] = c.arr("body.end") as Vec2, [ri, ro, low, top] = c.arr("body.collar") as [number, number, number, number];
  // the blocks from which the legs come out
  const [along, across, reach] = c.arr("body.cuff") as Vec3, [py, pz] = c.arr("main.pin") as Vec2, [wheel, wy, wz] = c.arr("main.wheel") as Vec3, cuff = k.translate(k.rotate(k.box(along, across, reach, { bevel: across / 5 }), [1, 0, 0], Math.atan2(py - wy, wz - pz)), [x(c, wheel), py, pz]);
  const [nr, under] = c.arr("body.nose_cuff") as Vec2, [nb, nz] = c.arr("nose.pin") as Vec2, [fb, fz] = c.arr("nose.wheel") as Vec2, foot = k.translate(k.cylinder(nr, nz - under, { segments }), [x(c, mix(nb, fb, (nz - under) / (nz - fz))), 0, under]);
  return [k.part("body_used", ...[k.loft(front.map((b) => tub(c, b)), SMOOTH), k.loft(places(c, to, bay).map((b) => whole(c, b)), SMOOTH), ...[true, false].map((over) => k.loft(places(c, bay, end).map((b) => shell(c, b, axis, thick, over)), SMOOTH)), laid(c, k.cylinder(plate, deep, { segments }), end - deep, 0, axis), ...pair(k, cuff), foot].map((m) => soiled(c, m))),
    k.part(BLACK, ...pair(k, ...marks(c)), k.translate(ringOf(k, ri, ro, low, top, segments), [x(c, at), 0, 0]))];
}
/** On the left side of the skin: the screws under the hood's joint, the lines and screws of the service doors. */
function marks(c: Ctx): Mesh[] {
  const k = c.kit, [r, h] = c.arr("body.screw") as Vec2, [thin, step, inside] = c.arr("body.panel_line") as Vec3, on = (back: number, z: number): Vec3 => [x(c, back), side(c, row(c, back), z), z], screw = (back: number, z: number) => { const p = on(back, z); return aim(k, k.cylinder(r, 2 * h, { segments: c.p("body.corners") / 4, bevel: h / 3 }), [p[0], p[1] - h, p[2]], [0, 1, 0]); };
  const doors = (c.arr("body.panels") as [number, number, number, number][]).flatMap(([a, b, low, top]) => { const n = Math.round((b - a) / step), m = Math.round((top - low) / step), go = (count: number, f: (t: number) => Vec3) => Array.from({ length: count }, (_, i) => f(i / count));
    const line = [...go(n, (t) => on(mix(a, b, t), low)), ...go(m, (t) => on(b, mix(low, top, t))), ...go(n, (t) => on(mix(b, a, t), top)), ...go(m, (t) => on(a, mix(top, low, t))), on(a, low)];
    return [k.tubePath(line, thin, { segments: c.p("body.corners") / 5 }), ...[a + inside, (a + b) / 2, b - inside].flatMap((back) => [low + inside, top - inside].map((z) => screw(back, z)))]; });
  return [...(c.arr("body.hood_screws") as number[]).map((back) => screw(back, c.p("body.joint") - c.p("body.hood_under"))), ...doors];
}
/** Open behind, where it lies against the body; in front, where it is hardly higher than it is thick, it is nearly solid. */
function hood(c: Ctx): Part[] {
  const k = c.kit, z = c.p("body.joint"), thick = c.p("body.skin"), seam = c.p("body.seam") / 4;
  return [k.part(HOOD, k.loft(places(c, 0, c.p("body.hood_to")).map((b, i) => shell(c, b, z, i ? thick : row(c, b).top - z - seam, true)), SMOOTH))];
}
function dish(c: Ctx): Part[] {
  const k = c.kit, segments = c.p("dish.corners"), [back, z] = c.arr("dish.at") as Vec2, [r, deep, thick] = c.arr("dish.size") as Vec3, [ring, high, post] = c.arr("dish.mount") as Vec3, base = c.p("body.joint") + c.p("boxes.gap"), n = 8;
  const bowl = Array.from({ length: n + 1 }, (_, i): Vec2 => [(r * i) / n, deep * (i / n) ** 2]), outline = [...bowl.map(([a, b]): Vec2 => [a, b - thick]), ...bowl.reverse()];
  return [k.part("dish_white", k.translate(k.rotate(turned(k, outline, segments), [0, 1, 0], c.p("dish.tilt")), [x(c, back), 0, z]), k.translate(k.cylinder(ring, high, { segments, bevel: high / 6 }), [x(c, back), 0, base]), k.translate(k.cylinder(post, z - base, { segments }), [x(c, back), 0, base]))];
}
function boxes(c: Ctx): Part[] {
  const k = c.kit, bevel = c.p("boxes.bevel"), base = c.p("body.joint") + c.p("boxes.gap");
  return [k.part("box_grey", ...["boxes.rear", "boxes.front"].map((key) => { const [from, to, wide, high] = c.arr(key) as [number, number, number, number]; return k.translate(k.box(to - from, wide, high, { bevel }), [x(c, (from + to) / 2), 0, base]); }))];
}
/** Its upper side is the belly's own shape, a hair below it; its ends are blunt. */
function pod(c: Ctx): Part[] {
  const k = c.kit, [from, to] = c.arr("pod.at") as Vec2, [half, lowest] = c.arr("pod.size") as Vec2, [plan, height] = c.arr("pod.round") as Vec2, gap = c.p("pod.gap"), steps = c.p("pod.steps"), n = c.p("pod.corners"), full = (t: number, e: number) => (1 - Math.abs(t) ** e) ** (1 / e);
  const rings = Array.from({ length: steps - 1 }, (_, i): Vec3[] => {
    const t = -Math.cos((Math.PI * (i + 1)) / steps), back = mix(from, to, (t + 1) / 2), r = row(c, back), wide = half * full(t, plan), low = r.low - (r.low - lowest) * full(t, height), edge = belly(c, r, wide) - gap, ys = Array.from({ length: n + 1 }, (_, j) => wide * Math.cos((Math.PI * j) / n));
    return [...ys.map((y): Vec3 => [x(c, back), -y, belly(c, r, y) - gap]), ...ys.slice(1, -1).map((y): Vec3 => [x(c, back), y, edge - (edge - low) * full(y / wide, plan)])];
  });
  return [k.part(HOOD, k.loft(rings, SMOOTH))];
}

export const components: GroupModule["components"] = { C_body: body, C_nose_hood: hood, C_satellite_dish: dish, C_electronics: boxes, C_radar_pod: pod };
