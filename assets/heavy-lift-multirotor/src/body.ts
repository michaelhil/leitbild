// Nose, body and lid of the shell, the batteries under the lid, the pilot's camera, the satellite aerial.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lamp, lens } from "../../../generator/lens.ts";
import { softBox } from "../../../generator/panels.ts";
import { aim, mix } from "../../../generator/skin.ts";
import { hood } from "./lib/hood.ts";
import { aside, both, lay, pair } from "./lib/plain.ts";

const SHELL = "shell_paint", GLOSS = "gloss_black", WHITE = "lamp_white", BLACK = "frame_black", HAND = "hand_orange";

function nose(c: Ctx): Part[] {
  const k = c.kit, half = c.arr("shell.nose") as Vec2[], parted = c.p("shell.parted"), front = half.at(-1)![0], outline = both([[parted + c.p("shell.joint") / 2, half[0]![1]], ...half.slice(1)]);
  const [from, to] = c.arr("window.height") as Vec2, [sunk, glass] = c.arr("window.depth") as Vec2, corners = (c.arr("window.corners") as number[]).flatMap((i) => [i, outline.length - 1 - i]).sort((a, b) => a - b);
  const skin = hood(c, outline, { roof: (x) => mix(c.p("shell.top"), c.p("shell.nose_top"), (x - parted) / (front - parted)), groove: { from, to, deep: sunk + glass, corners } });
  const [face, back] = [sunk, sunk + glass].map((d) => { const o = k.offsetOutline(outline, d); return corners.map((i) => o[i]!); }) as [Vec2[], Vec2[]], window = k.translate(k.extrude([...face, ...back.reverse()], to - from), [0, 0, from]);
  const [radius, high, rim, deep, pane, dome] = c.arr("eyes.size") as [number, number, number, number, number, number], [steps, round] = c.arr("eyes.round") as Vec2, eye = lens(k, { radius, high, rim, deep, steps, glass: pane, dome, corners: round });
  const eyes = (c.arr("eyes.places") as number[]).flatMap((y) => [eye.rings, eye.glass].map((m) => aim(k, m, [front - sunk, y, (from + to) / 2], [1, 0, 0])));
  const [y, z, r, h] = c.arr("eyes.work_lamp") as [number, number, number, number], work = lamp(k, r, h, round), light = (m: Mesh) => pair(k, aim(k, m, [front, y, z], [1, 0, 0]));
  return [k.part(SHELL, skin), k.part(GLOSS, window, ...pair(k, ...eyes), ...light(work.rings)), k.part(WHITE, ...light(work.glass))];
}

function body(c: Ctx): Part[] {
  const k = c.kit, half = c.arr("shell.tail") as Vec2[], top = c.p("shell.top"), end = half.at(-1)![0], round = (c.arr("fine.corners") as Vec2)[1], joint = c.p("shell.joint"), edge = c.p("fine.edge");
  const [long, wide] = c.arr("lid.size") as Vec2, [steps] = c.arr("fine.corners") as Vec2, mid = c.p("lid.front") - long / 2, hole = k.roundedRectOutline(long + 2 * joint, wide + 2 * joint, c.p("lid.corner") + joint, steps).map(([x, y]): Vec2 => [x + mid, y]);
  const skin = hood(c, both([[c.p("shell.parted") - joint / 2, half[0]![1]], ...half.slice(1)]), { roof: () => top, hole });
  const plate = ([y, z, w, h, d]: number[]) => k.translate(k.box(d!, w!, h!, { bevel: edge }), [end - d! / 2, y!, z! - h! / 2]), [rz, rw, rh, rd] = c.arr("tail.radar") as number[];
  const [ly, lz, lr, lh] = c.arr("tail.lamp") as [number, number, number, number], tail = lamp(k, lr, lh, round), behind = (m: Mesh) => aim(k, m, [end, ly, lz], [-1, 0, 0]);
  const [fx, fy, fr, fh] = c.arr("tail.flash") as [number, number, number, number], flash = lamp(k, fr, fh, round), above = (m: Mesh) => k.translate(m, [fx, fy, top]);
  const [px, py, pr, ph] = c.arr("tail.puck") as [number, number, number, number], puck = k.translate(k.cylinder(pr, ph, { segments: round, bevel: 2 * edge }), [px, py, top]);
  const side = Math.max(...half.map((p) => p[1])), on = (m: Mesh, x: number, z: number, out = 0) => k.translate(m, [x, side + out, z]), [vx, vz, vl, vh, vd] = c.arr("fittings.vent") as number[] as [number, number, number, number, number], n = c.p("fittings.slat_count"), [st, sd] = c.arr("fittings.slats") as Vec2;
  const slat = k.rotate(k.box(vl - 4 * sd, sd, st), [1, 0, 0], -c.p("fittings.slat_lean")), vent = [on(k.box(vl, vd, vh, { bevel: vd / 3 }), vx, vz - vh / 2, vd / 2), ...Array.from({ length: n }, (_, i) => on(slat, vx, vz - vh / 2 + ((i + .6) * vh) / (n + .4), vd + sd / 4))];
  const [sz, sr, sh] = c.arr("fittings.screw") as Vec3, screws = (c.arr("fittings.screws") as number[]).map((x) => aim(k, k.cylinder(sr, sh, { segments: round / 2 }), [x, side, sz], [0, 1, 0]));
  const [nx, nz, nl, nh, nt] = c.arr("fittings.number") as [number, number, number, number, number], [fw, fh2, pen, step] = c.arr("fittings.figure") as [number, number, number, number], digits = c.arr("fittings.figures") as number[];
  // a figure of straight strokes: top, upper left and right, middle, lower left and right, bottom
  const STROKES = ["1110111", "0010010", "1011101", "1011011", "0111010", "1101011", "1101111", "1010010", "1111111", "1111011"], bar = (x: number, z: number, w: number, h: number) => on(k.box(w, nt / 2, h), x, z, nt + nt / 4);
  const figure = (d: number, way: number, i: number) => { const x0 = nx - way * (i - (digits.length - 1) / 2) * step, X = (u: number) => x0 - way * u * (fw - pen) / 2, H = (fh2 - pen) / 2, has = [...STROKES[d]!].map((s) => s === "1"), lines: [number, number, number, number][] = [[X(0), 1, fw, pen], [X(-1), .5, pen, 0], [X(1), .5, pen, 0], [X(0), 0, fw, pen], [X(-1), -.5, pen, 0], [X(1), -.5, pen, 0], [X(0), -1, fw, pen]]; return lines.flatMap(([x, at, w, h], s) => has[s] ? [h ? bar(x, nz + at * H - pen / 2, w, h) : bar(x, nz + at * H - (H - pen) / 2, w, H - pen)] : []); };
  // seen from the left its nose points to the left, from the right to the right: so each side is written for itself
  const written = [1, -1].flatMap((way) => digits.flatMap((d, i) => figure(d, way, i)).map((m) => way > 0 ? m : k.mirrorY(m)));
  return [k.part(SHELL, skin, ...pair(k, puck)), k.part(BLACK, ...pair(k, ...vent, ...screws), ...written), k.part("plate_white", ...pair(k, on(k.box(nl, nt, nh, { bevel: nt / 3 }), nx, nz - nh / 2, nt / 2))), k.part(GLOSS, plate([0, rz!, rw!, rh!, rd!]), plate(c.arr("tail.switch")), behind(tail.rings), above(flash.rings)), k.part(WHITE, behind(tail.glass), above(flash.glass))];
}

/** Drawn from its hinge: it lies behind it, its upper side at nought. */
function lid(c: Ctx): Part[] {
  const k = c.kit, [long, wide] = c.arr("lid.size") as Vec2, t = c.p("lid.thick"), [steps] = c.arr("fine.corners") as Vec2, edge = c.p("fine.edge"), [y, l, w, h] = c.arr("lid.latch") as [number, number, number, number];
  const [rl, rw, rh, ry] = c.arr("lid.ribs") as [number, number, number, number], ribs = pair(k, k.translate(k.box(rl, rw, rh, { bevel: rh / 3 }), [-long / 2, ry, 0]));
  return [k.part(SHELL, ...ribs, k.translate(k.extrude(k.roundedRectOutline(long, wide, c.p("lid.corner"), steps), t, { bevelTop: edge }), [-long / 2, 0, -t])), k.part(HAND, ...pair(k, k.translate(k.box(l, w, h, { bevel: edge }), [-long, y, 0])))];
}

function batteries(c: Ctx): Part[] {
  const k = c.kit, [long, wide, high] = c.arr("battery.size") as Vec3, at: Vec3 = [0, c.p("battery.aside"), c.p("battery.low")], [steps] = c.arr("fine.corners") as Vec2;
  const [foot, top, up, t, w] = c.arr("battery.strap") as [number, number, number, number, number], line = (a: number, b: number, h: number): Vec2[] => [[-a / 2, 0], [-b / 2, h], [b / 2, h], [a / 2, 0]];
  const strap = k.translate(aside(k, k.extrude([...line(foot, top, up), ...line(foot - 2 * t, top - t, up - t).reverse()], w)), [0, w / 2, high]);
  const [along, across] = c.arr("battery.rib_count") as Vec2, [w2, deep, free] = c.arr("battery.ribs") as Vec3, rib = (n: number, span: number, on: (q: number, f: number) => Mesh) => Array.from({ length: n }, (_, i) => ((i + .5) / n - .5) * (span - 2 * c.p("battery.corner"))).flatMap((q) => [on(q, -1), on(q, 1)]);
  const ribs = [...rib(along, long, (q, f) => k.translate(k.box(w2, deep, high - 2 * free), [q, f * (wide - deep) / 2, free])), ...rib(across, wide, (q, f) => k.translate(k.box(deep, w2, high - 2 * free), [f * (long - deep) / 2, q, free]))];
  return [k.part("battery_dark", ...pair(k, ...ribs.map((m) => k.translate(m, at)), k.translate(k.roundedBox(long - 2 * deep, wide - 2 * deep, high, c.p("battery.corner"), { segments: steps, bevel: 2 * c.p("fine.edge") }), at))), k.part(HAND, ...pair(k, k.translate(strap, at)))];
}

/** Drawn round its tilting axis, looking ahead. */
function camera(c: Ctx): Part {
  const k = c.kit, [long, wide, high] = c.arr("camera.size") as Vec3, [radius, out, rim, deep, glass, dome] = c.arr("camera.lens") as [number, number, number, number, number, number], [steps, corners] = c.arr("camera.round") as Vec2, eye = lens(k, { radius, high: out, rim, deep, steps, glass, dome, corners });
  return k.part(GLOSS, k.translate(softBox(long, wide, high, c.p("camera.corner"), 2), [0, 0, -high / 2]), ...[eye.rings, eye.glass].map((m) => k.translate(lay(k, m), [long / 2, 0, 0])));
}

function aerial(c: Ctx): Part {
  const k = c.kit, [long, wide, high] = c.arr("aerial.size") as Vec3, [x, y, r, h] = c.arr("aerial.foot") as [number, number, number, number], [steps, round] = c.arr("fine.corners") as Vec2, foot = k.cylinder(r, h, { segments: round });
  return k.part(BLACK, k.translate(k.roundedBox(long, wide, high, c.p("aerial.corner"), { segments: steps, bevel: 2 * c.p("fine.edge") }), [0, 0, h]), ...[-x, x].flatMap((q) => pair(k, k.translate(foot, [q, y, 0]))));
}

export const components: GroupModule["components"] = { C_nose_shell: nose, C_body_shell: body, C_lid: lid, C_battery: batteries, C_pilot_camera: camera, C_satellite_aerial: aerial };
