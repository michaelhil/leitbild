// The upright head across the front, the mast with its turning camera, the two laser scanners.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lamp, lens } from "../../../generator/lens.ts";
import { softBox } from "../../../generator/panels.ts";
import { aim } from "../../../generator/skin.ts";
import { about, aside, block, lay, pair, wide } from "./lib/plain.ts";
import { splashed } from "./lib/used.ts";

const SHELL = "shell_paint", BLACK = "hull_black", GLOSS = "gloss_black", HAND = "hand_orange";
type Four = [number, number, number, number]; type Five = [number, number, number, number, number];

/** Piece by piece across the machine, each with its own section seen from the left: with or without the slot in the front, with the narrow trough, the wide one or none. */
function head(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), [rear, foot] = c.arr("head.depth") as Vec2, half = c.p("head.width") / 2, low = c.p("whole.deck"), top = c.p("head.top"), e = c.p("head.edge"), cut = c.p("head.cut"), lean = Math.tan(c.p("head.lean")), front = (z: number) => foot - (z - low) * lean;
  const [s0, s1] = c.arr("slots.across") as Vec2, [z0, z1] = c.arr("slots.height") as Vec2, deep = c.p("slots.deep"), back = c.p("slots.back"), begins = c.p("trough.from"), widens = c.p("trough.widens");
  const section = (y: number): Vec2[] => {
    const [t0, t1, floor] = c.arr(y > widens ? "trough.wide" : "trough.narrow") as Vec3, slot = Math.abs(y) > s0 && Math.abs(y) < s1;
    return [[rear, low], [foot, low], ...(slot ? [[front(z0), z0], [front(z0) - deep, z0], [front(z1) - deep, z1], [front(z1), z1]] as Vec2[] : []), [front(top - e), top - e], [front(top) - e, top], ...(y > begins ? [[t1, top], [t1, floor], [t0, floor], [t0, top]] as Vec2[] : []), [rear + e, top], [rear, top - e]];
  };
  const places = [cut - half, -s1, -s0, begins, s0, widens, s1, half - cut], body = places.slice(1).map((to, i) => wide(k, section((places[i]! + to) / 2), places[i]!, to));
  // the outer pieces lose their upright corners
  const ends = [-1, 1].map((side) => { const line = section(side * half), drawn = (x: number) => x <= rear + e ? x + cut : x >= front(top) - e ? x - cut : x; return k.loft([line.map(([x, z]): Vec3 => [x, side * (half - cut), z]), line.map(([x, z]): Vec3 => [drawn(x), side * half, z])]); });
  const [, rod, round] = c.arr("fine.corners") as Vec3, [ly, lr, out] = c.arr("slots.lamp") as Vec3, zm = (z0 + z1) / 2, light = lamp(k, lr, out, round), set = (m: Mesh) => pair(k, aim(k, m, [front(zm) - deep + back, ly, zm], [1, 0, 0])), floor = [z0, z1].map((z): Vec2 => [front(z) - deep, z]);
  const [vw, vh, vt, vz] = c.arr("head.vent") as Four, [px, pa, pb, pr] = c.arr("head.puck") as Four, [wx, wy, wr, wh, r0, r1] = c.arr("head.whip") as [...Four, number, number], [sx, sz, sr, so] = c.arr("head.socket") as Four, [mx, mz, mw, mh, mo] = c.arr("head.switch") as Five;
  const black = [...pair(k, wide(k, [floor[0]!, [floor[0]![0] + back, z0], [floor[1]![0] + back, z1], floor[1]!], s0, s1)), ...set(light.rings), about(k, [rear - vt / 2, 0, vz], [vt, vw, vh]),
    ...[pa, pb].map((y) => k.translate(k.cylinder(pr, c.p("whole.height") - top, { segments: round, bevel: 2 * edge }), [px, y, top])),
    ...pair(k, k.translate(k.cylinder(wr, wh, { segments: rod, bevel: edge }), [wx, wy, low]), k.tubePath([[wx, wy, low + wh - edge], [wx, wy, c.p("whole.height_up")]], [r0, r1], { segments: rod })),
    aim(k, k.cylinder(sr, so, { segments: round, bevel: 2 * edge }), [sx, half, sz], [0, 1, 0]), about(k, [mx, half + mo / 2, mz], [mw, mo, mh], edge)];
  const [y, w, t, h, z] = c.arr("head.latch") as Five, [lh, ll, lw, la] = c.arr("mast.latch") as Four;
  // the sheet between the holes of the field behind, screws, outlets, and the row of lamps that shows how full the packs are
  const [bw, bo] = c.arr("head.vent_bars") as Vec2, [across, over] = c.arr("head.vent_grid") as Vec2, bar = (y: number, z: number, wy: number, hz: number) => about(k, [rear - (vt + bo) / 2, y, z], [vt + bo, wy, hz]);
  const grid = [...Array.from({ length: across + 1 }, (_, i) => bar((i / across - .5) * vw, vz, bw, vh + bw)), ...Array.from({ length: over + 1 }, (_, i) => bar(0, vz + (i / over - .5) * vh, vw + bw, bw))];
  const [cr, ch] = c.arr("head.screw") as Vec2, screw = k.cylinder(cr, ch, { segments: rod, bevel: ch / 3 }), tilt = c.p("head.lean"), [or, oo] = c.arr("head.outlet") as Vec2, [share, more] = c.arr("head.socket_lid") as Vec2, [qy, qz, qw, qh, qt] = c.arr("head.charge") as Five, [lw1, lh1, next, lo] = c.arr("head.charge_lamp") as Four, n = c.p("head.charge_lamps");
  black.push(...pair(k, ...(c.arr("head.screws_front") as Vec2[]).map(([a, b]) => aim(k, screw, [front(b), a, b], [Math.cos(tilt), 0, Math.sin(tilt)])), ...(c.arr("head.screws_rear") as Vec2[]).map(([a, b]) => aim(k, screw, [rear, a, b], [-1, 0, 0]))),
    ...(c.arr("head.outlets") as Vec2[]).map(([a, b]) => aim(k, k.cylinder(or, oo, { segments: round, bevel: edge }), [a, half, b], [0, 1, 0])), aim(k, k.cylinder(sr * share, so * (1 + more), { segments: round, bevel: edge }), [sx, half, sz], [0, 1, 0]), about(k, [rear - qt / 2, qy, qz], [qt, qw, qh]));
  const charge = Array.from({ length: n }, (_, i) => about(k, [rear - (qt + lo) / 2, qy + (i - (n - 1) / 2) * next, qz], [qt + lo, lw1, lh1]));
  return [k.part("shell_soiled", ...[...body, ...ends, ...grid].map(splashed(c))), k.part(BLACK, ...black), k.part("lamp_white", ...set(light.glass), ...charge), k.part(HAND, ...pair(k, about(k, [rear - t / 2, y, z], [t, w, h], edge)), about(k, [(c.arr("mast.foot") as Vec2)[0], la, top + lh / 2], [ll, lw, lh], edge))];
}

/** From its hinge up to the camera's base. */
function mast(c: Ctx): Part {
  const k = c.kit, [, , round] = c.arr("fine.corners") as Vec3, [r, long] = c.arr("mast.pin") as Vec2, [cr, ch] = c.arr("mast.collar") as Vec2, edge = c.p("fine.edge"), end = c.p("camera.height") - (c.arr("mast.foot") as Vec2)[1] + (c.arr("camera.base") as Vec3)[0];
  const [kr, far, from, over] = c.arr("mast.cable") as Four, turns = c.p("mast.cable_turns"), n = turns * round / 2, [, rod] = c.arr("fine.corners") as Vec2, cable = k.tubePath(Array.from({ length: n + 1 }, (_, i): Vec3 => { const a = (i / n) * turns * 2 * Math.PI; return [far * Math.cos(a), far * Math.sin(a), from + (i / n) * over]; }), kr, { segments: rod / 2 });
  return k.part(BLACK, cable, k.translate(lay(k, k.cylinder(r, long, { segments: round, bevel: edge })), [-long / 2, 0, 0]), k.cylinder(c.p("mast.tube"), end - ch + edge, { segments: round }), k.translate(k.cylinder(cr, ch, { segments: round, bevel: edge }), [0, 0, end - ch]));
}
/** The part that turns aside: round base, two cheeks, an axle between them, a plate over the camera with the lamp on it. Drawn from where the camera turns and tilts. */
function yoke(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), [, rod, round] = c.arr("fine.corners") as Vec3, [low, floor, r] = c.arr("camera.base") as Vec3, [inner, t, w] = c.arr("camera.cheek") as Vec3, [under, top] = c.arr("camera.bridge") as Vec2, outer = inner + t, side = (c.arr("camera.size") as Vec3)[1] / 2, x: Vec2 = [-w / 2, w / 2];
  return [k.part(BLACK, k.translate(k.cylinder(r, floor - low, { segments: round, bevel: edge }), [0, 0, low]), block(k, x, [-outer, outer], [low, floor], edge), block(k, x, [-outer, outer], [under, top], edge), ...pair(k, block(k, x, [inner, outer], [low, top], edge)), /* the axle is seen only between cheek and camera */ aside(k, k.cylinder(w / 4, inner - side, { segments: rod }), inner), aside(k, k.cylinder(w / 4, inner - side, { segments: rod }), -side)),
    k.part("lamp_amber", k.translate(k.cylinder(c.p("camera.amber"), c.p("whole.height_up") - c.p("camera.height") - top, { segments: round, bevel: 2 * edge }), [0, 0, top]))];
}
/** Two windows that are not alike: a deep one for daylight, a small dark one for heat. */
function camera(c: Ctx): Part[] {
  const k = c.kit, [deep, w, high] = c.arr("camera.size") as Vec3, [steps, , round] = c.arr("fine.corners") as Vec3, [y, radius, out, ridge, down, glass, dome] = c.arr("camera.day") as [...Four, number, number, number], [hy, hr, ho] = c.arr("camera.heat") as Vec3;
  const day = lens(k, { radius, high: out, rim: ridge, deep: down, steps, glass, dome, corners: round }), at = (m: Mesh, side: number) => k.translate(lay(k, m), [deep / 2, side, 0]);
  const [ho1, ht, hz] = c.arr("camera.hood") as Vec3, hood = block(k, [deep / 2 - ht, deep / 2 + ho1], [y - radius, y + radius], [hz, hz + ht], ht / 4);
  return [k.part(SHELL, hood, k.translate(softBox(deep, w, high, c.p("camera.corner"), 2), [0, 0, -high / 2])), k.part(GLOSS, at(day.rings, y)), k.part("lens_glass", at(day.glass, y)), k.part("heat_window", at(k.cylinder(hr, ho, { segments: round, bevel: c.p("fine.edge") }), hy))];
}

/** One stands on a bracket at the head, the other hangs under the deck's corner. */
function scanners(c: Ctx): Part[] {
  const k = c.kit, edge = c.p("fine.edge"), [, rod, , segments] = c.arr("fine.corners") as Four, [r, high] = c.arr("scanner.drum") as Vec2, [pr, t] = c.arr("scanner.plates") as Vec2, [front, rear] = c.arr("scanner.at") as [Vec3, Vec3], [x0, x1, w, bt] = c.arr("scanner.bracket") as Four;
  const plate = k.cylinder(pr, t, { segments, bevel: 2 * edge }), both = (m: Mesh, z: number) => [front, rear].map(([x, y, low]) => k.translate(m, [x, y, low + z])), over = rear[2] + high + t, deck = c.p("whole.deck") - (c.arr("deck.rim") as Vec3)[1];
  return [k.part(BLACK, ...both(plate, -t), ...both(plate, high), block(k, [x0, x1], [front[1] - w / 2, front[1] + w / 2], [front[2] - t - bt, front[2] - t], edge), k.translate(k.cylinder(c.p("scanner.post"), deck - over + edge, { segments: rod }), [rear[0], rear[1], over - edge])), k.part(GLOSS, ...both(k.cylinder(r, high, { segments }), 0))];
}

export const components: GroupModule["components"] = { C_head: head, C_mast: mast, C_camera_yoke: yoke, C_camera: camera, C_laser_scanner: scanners };
