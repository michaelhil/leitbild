// What hangs in the cage: frame with rings, electronics, battery, scanner, camera drum, work lamps, the small lamps that show where it is, aerials.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Kit, Mesh, Part } from "../../../generator/kit.ts";
import { lens } from "../../../generator/lens.ts";
import { type Vec2, type Vec3, add, len, mul, norm, sub } from "../../../generator/math.ts";
import { aim, around, bends, hex, turned } from "../../../generator/skin.ts";

type Four = [number, number, number, number]; type Five = [number, number, number, number, number]; type Six = [number, number, number, number, number, number];
const CARBON = "carbon_black", GLOSS = "gloss_black", ALU = "bare_alu", SIDES = [1, -1];
const steps = (c: Ctx) => (c.arr("fine.corners") as Vec2)[0], segments = (c: Ctx) => (c.arr("fine.corners") as Vec2)[1], bevel = (c: Ctx) => c.p("fine.edge");
/** What stands on the left, and the same on the right. */
const pair = (k: Kit, ...left: Mesh[]): Mesh[] => [...left, ...left.map((m) => k.mirrorY(m))];
/** A block between two heights, two places ahead and two to the left. */
const block = (c: Ctx, [x0, x1]: Vec2, [y0, y1]: Vec2, [z0, z1]: Vec2): Mesh => c.kit.translate(c.kit.box(x1 - x0, y1 - y0, z1 - z0, { bevel: bevel(c) }), [(x0 + x1) / 2, (y0 + y1) / 2, z0]);

/** The narrow body, four rings with their bars, the cross-piece in front that holds camera and lamps, and the rubber mounts out to the cage. */
function frame(c: Ctx): Part {
  const k = c.kit, [x, y] = c.arr("ring.at") as Vec2, low = c.p("ring.low"), [rear, front, half, under, over] = c.arr("body.size") as Five, [w, up, h, reach] = c.arr("ring.bar") as Four, [long, out, tall] = c.arr("ring.web") as Vec3;
  const ring = k.merge(turned(k, c.arr("ring.wall") as Vec2[], c.p("ring.corners")), ...[[2 * reach, w], [w, 2 * reach]].map(([a, b]) => k.translate(k.box(a!, b!, h, { bevel: bevel(c) }), [0, 0, up])));
  const [a, b, wide, z0, z1] = c.arr("body.cross") as Five, [ahead, thick] = c.arr("body.cheek") as Vec2, holder = k.tubePath(c.arr("body.holder") as Vec3[], c.p("body.holder_radius"), { segments: segments(c) });
  const [sr, sh, sy] = c.arr("body.screw") as Vec3, screws = (c.arr("body.screws") as number[]).map((q) => k.translate(k.cylinder(sr, sh, { segments: segments(c) / 2, bevel: sh / 3 }), [q, sy, over]));
  return k.part(CARBON, ...pair(k, ...screws), k.translate(k.roundedBox(front - rear, 2 * half, over - under, c.p("body.corner"), { segments: steps(c), bevel: bevel(c) }), [(front + rear) / 2, 0, under]),
    ...pair(k, ...SIDES.flatMap((s) => [k.translate(ring, [s * x, y, low]), block(c, [s * x - long / 2, s * x + long / 2], [half - bevel(c), out], [low, low + tall])])),
    block(c, [a, b], [-wide, wide], [z0, z1]), ...pair(k, block(c, [a, ahead], [wide - thick, wide], [z0, z1]), holder), ...mounts(c));
}
/** Two to a ring, each to the nearest place of a rod. Behind the cage is the mirror image of its front; its right half is the left one turned over. */
function mounts(c: Ctx): Mesh[] {
  const k = c.kit, [x, y] = c.arr("ring.at") as Vec2, [r, off, from, inside] = c.arr("ring.mount") as Four, low = c.p("ring.low"), top = low + Math.max(...(c.arr("ring.wall") as Vec2[]).map((p) => p[1]));
  return (c.arr("ring.mounts") as Vec3[]).flatMap(([a, b, z]) => SIDES.flatMap((s) => SIDES.map((t) => {
    const rod: Vec3 = [s * a, t * b, t > 0 ? z : c.p("cage.high") - z], mid: Vec3 = [s * x, t * y, 0], at = add(mid, mul(norm([rod[0] - mid[0], rod[1] - mid[1], 0]), from)), start: Vec3 = [at[0], at[1], Math.max(low + inside, Math.min(top - inside, rod[2]))], way = sub(rod, start);
    return aim(k, k.cylinder(r, len(way) - off, { segments: segments(c) / 2, bevel: bevel(c) }), start, way);
  })));
}

/** The round cover on the body, with its fins, and the hose that brings the scanner's cables into it. */
function electronics(c: Ctx): Part[] {
  const k = c.kit, [r, top] = c.arr("deck.size") as Vec2, low = (c.arr("body.size") as Five)[4], [long, thick, out] = c.arr("deck.fin") as Vec3, high = top - low;
  const [sr, sh, at] = c.arr("deck.screw") as Vec3, n = c.p("deck.screws"), [bx, br, bh] = c.arr("deck.button") as Vec3, line = c.arr("deck.hose") as Vec3[], [hr, bend, cr, ch] = c.arr("deck.hose_size") as Four, [ex, ey] = line.at(-1)!, round = { segments: segments(c) };
  return [k.part("shell_paint", k.translate(k.cylinder(r, high, { segments: 2 * segments(c), bevel: 2 * bevel(c) }), [0, 0, low]), around(k, k.translate(k.box(long, thick, high, { bevel: bevel(c) }), [r + out - long / 2, 0, low]), c.p("deck.fins"), c.p("deck.first"))),
    k.part("frame_black", around(k, k.translate(k.cylinder(sr, sh, { segments: segments(c) / 2, bevel: sh / 3 }), [at, 0, top]), n, Math.PI / n), k.translate(k.cylinder(br, bh, { ...round, bevel: bh / 3 }), [bx, 0, top]), k.tubePath(bends(line, bend, steps(c)), hr, round), k.translate(k.cylinder(cr, ch, { ...round, bevel: bevel(c) }), [ex, ey, top]))];
}

/** Under the body, its lever on the end that is drawn out behind. */
function battery(c: Ctx): Part[] {
  const k = c.kit, [long, wide, high] = c.arr("battery.size") as Vec3, rear = c.p("battery.rear"), top = (c.arr("body.size") as Five)[3], [l, w, t, down] = c.arr("battery.lever") as Four, z = top - high / 2, x: Vec2 = [rear - t, rear];
  const [rw, rh, rt] = c.arr("battery.ribs") as Vec3, n = c.p("battery.rib_count"), ribs = Array.from({ length: n }, (_, i) => k.translate(k.box(rw, 2 * rh, rt), [rear + ((i + .5) / n) * long, wide / 2, z - rt / 2]));
  const [under, next, lw, lh, lt] = c.arr("battery.lamps") as Five, m = c.p("battery.lamp_count"), lit = Array.from({ length: m }, (_, i) => block(c, [rear - lt, rear], [(i - (m - 1) / 2) * next - lw / 2, (i - (m - 1) / 2) * next + lw / 2], [top - under - lh / 2, top - under + lh / 2]));
  const [by, bz, br, bt] = c.arr("battery.button") as Four, button = aim(k, k.cylinder(br, bt, { segments: segments(c), bevel: bt / 3 }), [rear, by, top - bz], [-1, 0, 0]);
  return [k.part("lamp_white", ...lit), k.part("battery_dark", button, ...pair(k, ...ribs), k.translate(k.roundedBox(long, wide, high, c.p("battery.corner"), { segments: steps(c), bevel: bevel(c) }), [rear + long / 2, 0, top - high])),
    k.part("hand_orange", block(c, x, [-l / 2, l / 2], [z, z + w]), block(c, x, [l / 2 - w, l / 2], [z - down, z + w / 2]))];
}

function scanner(c: Ctx): Part[] {
  const k = c.kit, deck = (c.arr("deck.size") as Vec2)[1], [nr, from] = c.arr("scanner.neck") as Vec2, [r, top, cut] = c.arr("scanner.size") as Vec3, [a, b, glass] = c.arr("scanner.band") as Vec3, round = { segments: 2 * segments(c) };
  const [pr, ph] = c.arr("scanner.flange") as Vec2, [sa, sf, sh] = c.arr("scanner.screw") as Vec3, [ft, fo, fh, fz] = c.arr("scanner.fins") as Four, [ca, cl, cw, ch] = c.arr("scanner.crown") as Four, inside = 2 * fo;
  const extra = [k.translate(k.cylinder(pr, ph, { ...round, bevel: bevel(c) }), [0, 0, deck]), around(k, k.translate(hex(k, sf, sh), [sa, 0, deck + ph]), 6), around(k, k.translate(k.box(inside + fo, ft, fh), [r + fo - (inside + fo) / 2, 0, fz]), c.p("scanner.fin_count")), around(k, k.translate(k.box(cl, cw, ch), [ca, 0, top]), c.p("scanner.tooth_count"))];
  return [k.part(ALU, ...extra, k.translate(k.cylinder(nr, from - deck, round), [0, 0, deck]), k.translate(k.cylinder(r, top - from, { ...round, bevel: cut }), [0, 0, from])), k.part(GLOSS, turned(k, [[r - cut, a], [glass, a], [glass, b], [r - cut, b]], round.segments))];
}

/** Drawn round its axis, looking ahead: the large lens left of the middle, warmth camera and laser one over the other on the right. */
function drum(c: Ctx): Part[] {
  const k = c.kit, [r, wide, cut] = c.arr("camera.drum") as Vec3, [x, y] = c.arr("camera.lens_at") as Vec2, [sx, sy, sz] = c.arr("camera.small_at") as Vec3;
  const eye = (key: string, at: Vec3) => { const [radius, high, rim, deep, glass, dome] = c.arr(key) as Six, l = lens(k, { radius, high, rim, deep, glass, dome, steps: c.p("camera.steps"), corners: segments(c) }); return [l.rings, l.glass].map((m) => aim(k, m, at, [1, 0, 0])); }, eyes = [eye("camera.lens", [x, y, 0]), ...SIDES.map((s) => eye("camera.small", [sx, sy, s * sz]))];
  const [ry, rw, rh] = c.arr("camera.drum_rings") as Vec3, rings = SIDES.map((s) => aim(k, k.cylinder(r + rh, rw, { segments: 2 * segments(c), bevel: rh / 2 }), [0, s * ry - rw / 2, 0], [0, 1, 0]));
  return [k.part("shell_paint", ...rings, aim(k, k.cylinder(r, wide, { segments: 2 * segments(c), bevel: cut }), [0, -wide / 2, 0], [0, 1, 0])), k.part(GLOSS, ...eyes.map((e) => e[0]!)), k.part("lens_glass", ...eyes.map((e) => e[1]!))];
}

/** Short drums with rows of light fields over their front half, their outer ends turned back. Drawn along y, looking ahead, then put in place. */
function lamps(c: Ctx): Part[] {
  const k = c.kit, [r, long, cone] = c.arr("lamp.size") as Vec3, [l, w, t, out] = c.arr("lamp.field") as Four, end = long / 2, put = (m: Mesh) => pair(k, k.translate(k.rotate(m, [0, 0, 1], c.p("lamp.turned")), c.arr("lamp.at") as Vec3));
  const field = (y: number, a: number) => k.rotate(k.translate(k.box(t, l, w), [out - t / 2, y, -w / 2]), [0, 1, 0], -a);
  return [k.part(ALU, ...put(aim(k, turned(k, [[0, -end], [r / 2, -end], [r, cone - end], [r, end - cone], [r / 2, end], [0, end]], segments(c)), [0, 0, 0], [0, 1, 0]))),
    k.part("lamp_warm", ...put(k.merge((c.arr("lamp.rows") as number[]).flatMap((a) => (c.arr("lamp.places") as number[]).map((y) => field(y, a))))))];
}

/** Red in the walls of the left rings, green in the right ones, a white bar on the rear end of the body. */
function tail(c: Ctx): Part[] {
  const k = c.kit, [x, y] = c.arr("ring.at") as Vec2, rear = (c.arr("body.size") as Five)[0], [t, w, h, z] = c.arr("tail.bar") as Four, [long, thick, high, from, up] = c.arr("tail.window") as Five, low = c.p("ring.low") + up - high / 2;
  const left = k.merge(SIDES.map((s) => block(c, [s * x - long / 2, s * x + long / 2], [y + from, y + from + thick], [low, low + high])));
  return [k.part("lamp_red", left), k.part("lamp_green", k.mirrorY(left)), k.part("lamp_white", block(c, [rear - t, rear], [-w / 2, w / 2], [z - h / 2, z + h / 2]))];
}

/** Two upright fins, each on a foot at the lip of its ring. */
function aerials(c: Ctx): Part {
  const k = c.kit, [x, y, t, w, z, high] = c.arr("tail.fin") as Six, [to, foot, thick] = c.arr("tail.foot") as Vec3, across: Vec2 = [y - w / 2, y + w / 2];
  return k.part("frame_black", ...pair(k, block(c, [x - t / 2, x + t / 2], across, [z, z + high]), block(c, [x, to], across, [foot, foot + thick])));
}

export const components: GroupModule["components"] = { C_frame: frame, C_electronics: electronics, C_battery: battery, C_scanner: scanner, C_camera_drum: drum, C_lamp: lamps, C_tail_lamp: tail, C_link_aerial: aerials };
