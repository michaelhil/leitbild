// The plates with their posts and cheeks, what lies on and between them, the camera, the aerial, and the parcel.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Kit, Mesh, Part } from "../../../generator/kit.ts";
import { lens } from "../../../generator/lens.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { softBox } from "../../../generator/panels.ts";
import { aim, bends, pictured, pierced } from "../../../generator/skin.ts";

type Four = [number, number, number, number]; type Five = [number, number, number, number, number]; type Six = [number, number, number, number, number, number];
const BLACK = "frame_black", HAND = "hand_orange", SIDES = [1, -1];
const steps = (c: Ctx) => (c.arr("fine.corners") as Vec2)[0], segments = (c: Ctx) => (c.arr("fine.corners") as Vec2)[1], bevel = (c: Ctx) => c.p("fine.edge");
/** Upper side of the lower plate, and of the top plate. */
const floor = (c: Ctx) => c.p("plates.low") + c.p("plates.thick"), deck = (c: Ctx) => c.p("plates.top") + c.p("plates.thick");
/** Drawn as [to the left, up] and pushed up: now pushed ahead. */
const ahead = (k: Kit, m: Mesh): Mesh => k.rotate(k.rotate(m, [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2);

/** A long hole with round ends. The kit's outline has the point at the middle of each end twice, which a plate cannot be cut round. */
const oval = (k: Kit, long: number, wide: number, n: number) => k.obroundOutline(long, wide, n).filter(([x, y], i, all) => { const [a, b] = all[(i + 1) % all.length]!; return Math.hypot(a - x, b - y) > 1e-6; });

function plates(c: Ctx): Part[] {
  const k = c.kit, [tail, front, wide, r] = c.arr("plates.size") as Four, low = c.p("plates.low"), thick = c.p("plates.thick"), top = c.p("plates.top"), mid = (tail + front) / 2, n = steps(c), edge = bevel(c), stick = k.roundedRectOutline(front - tail, wide, r, n);
  const [long, across] = c.arr("plates.slot") as Vec2, slots = (c.arr("plates.slots") as Vec2[]).map(([x, y]) => oval(k, long, across, n).map(([a, b]): Vec2 => [a + x - mid, b + y]));
  const [pr, py] = c.arr("plates.post") as Vec2, post = k.cylinder(pr, top - floor(c), { segments: segments(c) }), [ml, mw, mt] = c.arr("plates.mat") as Vec3;
  const [from, to, inner, t, round] = c.arr("plates.cheek") as Five, cheek = k.rotate(k.extrude(k.roundedRectOutline(to - from, top - floor(c), round, n), t, { bevel: edge }), [1, 0, 0], Math.PI / 2);
  const [er, eh] = c.arr("plates.post_end") as Vec2, end = k.cylinder(er, eh, { segments: segments(c), bevel: edge }), [sr, sh, sy] = c.arr("plates.screw") as Vec3, head = k.cylinder(sr, sh, { segments: segments(c) / 2, bevel: sh / 3 }), heads = (key: string, z: number) => (c.arr(key) as number[]).flatMap((x) => SIDES.map((s) => k.translate(head, [x, s * sy, z])));
  const [hr, hh] = c.arr("plates.cheek_screw") as Vec2, [lx, lz, ll, lw, lt] = c.arr("plates.cheek_slot") as Five, [cx, cz] = c.arr("camera.at") as Vec2, side = [k.translate(k.cylinder(hr, hh, { segments: segments(c), bevel: hh / 3 }), [cx, cz, 0]), k.translate(k.rotate(k.extrude(k.obroundOutline(ll, lw, n), lt), [0, 0, 1], Math.PI / 2), [lx, lz, 0])];
  // drawn as [ahead, up] and pushed up: now pushed out to the left; the right side is its mirror image
  const left = side.map((m) => k.translate(k.mirrorY(k.rotate(m, [1, 0, 0], Math.PI / 2)), [0, inner + t, 0])), fittings = [...heads("plates.belly", low - sh), ...heads("plates.deck", deck(c)), ...left, ...left.map((m) => k.mirrorY(m)), ...(c.arr("plates.posts") as number[]).flatMap((x) => SIDES.flatMap((s) => [floor(c), top - eh].map((z) => k.translate(end, [x, s * py, z]))))];
  return [k.part("carbon_black", ...fittings, k.translate(k.extrude(stick, thick, { bevel: edge }), [mid, 0, low]), k.translate(k.roundedBox(c.p("plates.middle"), wide, thick, r, { segments: n, bevel: edge }), [0, 0, floor(c) + c.p("arms.thick")]), k.translate(pierced(k, stick, slots, thick, edge), [mid, 0, top]),
      ...(c.arr("plates.posts") as number[]).flatMap((x) => SIDES.map((s) => k.translate(post, [x, s * py, floor(c)]))), k.translate(k.roundedBox(ml, mw, mt, r, { segments: n, bevel: edge }), [0, 0, deck(c)])),
    k.part("shell_paint", ...[inner + t, -inner].map((y) => k.translate(cheek, [(from + to) / 2, y, (floor(c) + top) / 2])))];
}

const onMat = (c: Ctx) => deck(c) + (c.arr("plates.mat") as Vec3)[2];
function battery(c: Ctx): Part[] {
  const k = c.kit, [long, wide, high, r] = c.arr("battery.size") as Four, [x, ll, lw, lt] = c.arr("battery.label") as Four, [sl, sh, st] = c.arr("battery.seam") as Vec3, seams = SIDES.map((s) => k.translate(k.box(sl, 2 * st, sh), [0, (s * wide) / 2, onMat(c) + (high - sh) / 2]));
  return [k.part("battery_dark", ...seams, k.translate(softBox(long, wide, high, r), [0, 0, onMat(c)])), /* its print and scuffs lie on it as a picture, seen from above */ k.part("label_used", pictured(k.translate(k.extrude(k.roundedRectOutline(ll, lw, r / 2, steps(c)), lt), [x, 0, onMat(c) + high]), ([ahead, left]) => [1 / 2 - left / lw, 1 / 2 - (ahead - x) / ll]))];
}

/** Two loops round battery and top plate, each with a tab to pull. */
function straps(c: Ctx): Part[] {
  const k = c.kit, [, wide, high, r] = c.arr("battery.size") as Four, [band, t, gap] = c.arr("strap.size") as Vec3, [a, b, thick] = c.arr("strap.tab") as Vec3, low = c.p("plates.top") - gap, top = onMat(c) + high + gap, half = wide / 2 + gap;
  const ring = (by: number) => k.roundedRectOutline(2 * (half + by), top - low + 2 * by, r + by, steps(c)), loop = k.translate(ahead(k, pierced(k, ring(t), [ring(0)], band)), [-band / 2, 0, (low + top) / 2]), tab = k.translate(k.box(band, b - a, thick, { bevel: bevel(c) }), [0, (a + b) / 2, top + t]);
  const both = (m: Mesh) => (c.arr("strap.at") as Vec2).map((x) => k.translate(m, [x, 0, 0]));
  const [by, along, across, bt, frame] = c.arr("strap.buckle") as Five, [fa, fb, ft] = c.arr("strap.fold") as Vec3, rect = (x: number, y: number, round: number) => k.roundedRectOutline(x, y, round, steps(c)), buckle = k.translate(pierced(k, rect(across, along, frame / 2), [rect(across - 2 * frame, along - 2 * frame, frame / 4)], bt, bevel(c)), [0, by, top + t]), fold = k.translate(k.box(band - 2 * bevel(c), fb - fa, ft), [0, (fa + fb) / 2, top + t]);
  return [k.part(BLACK, ...both(fold), ...both(loop)), k.part(HAND, ...both(tab)), k.part("bare_alu", ...both(buckle))];
}

/** Each wire goes from the battery into the plug, and out of it below and in between the plates. */
function lead(c: Ctx): Part[] {
  const k = c.kit, [r, bend] = c.arr("lead.wire") as Vec2, [x, y, z, long, wide, high] = c.arr("lead.plug") as Six, line = (points: Vec3[]) => k.tubePath(bends(points, bend, steps(c)), r, { segments: segments(c) / 2 });
  const wire = (key: string) => { const points = c.arr(key) as Vec3[], at = points.at(-1)![0]; return [line(points), line((c.arr("lead.inward") as Vec3[]).map(([a, b, h]): Vec3 => [at + a, b, h]))]; };
  const [sr, sh] = c.arr("lead.sleeve") as Vec2, sleeves = ["lead.red", "lead.black"].map((key) => { const [a, b] = (c.arr(key) as Vec3[]).at(-1)!; return k.translate(k.cylinder(sr, sh, { segments: segments(c) / 2, bevel: bevel(c) }), [a, b, z + high]); });
  const [gw, gh, next] = c.arr("lead.grip") as Vec3, n = c.p("lead.grip_count"), ribs = SIDES.flatMap((s) => Array.from({ length: n }, (_, i) => k.translate(k.box(long - 4 * bevel(c), 2 * gh, gw), [x, y + (s * wide) / 2, z + high / 2 + (i - (n - 1) / 2) * next - gw / 2])));
  return [k.part("wire_red", ...wire("lead.red")), k.part(BLACK, ...sleeves, ...wire("lead.black")), k.part(HAND, ...ribs, k.translate(k.box(long, wide, high, { bevel: 2 * bevel(c) }), [x, y, z]))];
}

/** Two boards one over the other on rubber feet, and the can that smooths the current. */
function boards(c: Ctx): Part[] {
  const k = c.kit, [long, wide, t] = c.arr("boards.size") as Vec3, [x, low, high] = c.arr("boards.at") as Vec3, [r, out] = c.arr("boards.ring") as Vec2, [from, reach, cr] = c.arr("boards.can") as Vec3, start = floor(c) + c.p("arms.thick") + c.p("plates.thick");
  const board = k.box(long, wide, t, { bevel: bevel(c) }), feet = (a: number, b: number) => SIDES.flatMap((s) => SIDES.map((u) => k.translate(k.cylinder(r, b - a, { segments: segments(c) / 2 }), [x + s * out, u * out, a])));
  const on = (key: string) => (c.arr(key) as number[][]).map(([a, b, l, w, h]) => k.translate(k.box(l!, w!, h!, { bevel: h! / 8 }), [x + a!, b!, high + t]));
  return [k.part("board_green", k.translate(board, [x, 0, low]), k.translate(board, [x, 0, high])), k.part("wire_red", ...feet(start, low), ...feet(low + t, high)), k.part(BLACK, ...on("boards.chips")), k.part("bare_alu", ...on("boards.sockets"), aim(k, k.cylinder(cr, reach, { segments: segments(c), bevel: 2 * bevel(c) }), [from, 0, floor(c) + cr], [1, 0, 0]))];
}

/** A cube with its lens, looking up by as much as it is set to. */
function camera(c: Ctx): Part[] {
  const k = c.kit, side = c.p("camera.size"), [x, z] = c.arr("camera.at") as Vec2, [radius, high, rim, deep, glass, dome] = c.arr("camera.lens") as Six, l = lens(k, { radius, high, rim, deep, glass, dome, steps: c.p("camera.steps"), corners: segments(c) });
  const put = (m: Mesh) => k.translate(k.rotate(m, [0, 1, 0], -c.p("camera.up")), [x, 0, z]);
  const [off, sr, sh] = c.arr("camera.screw") as Vec3, screws = SIDES.flatMap((a) => SIDES.map((b) => put(aim(k, k.cylinder(sr, sh, { segments: segments(c) / 2 }), [side / 2, a * off, b * off], [1, 0, 0])))), look = (m: Mesh) => put(aim(k, m, [side / 2, 0, 0], [1, 0, 0]));
  return [k.part(BLACK, ...screws, put(k.translate(k.box(side, side, side, { bevel: 2 * bevel(c) }), [0, 0, -side / 2]))), k.part("gloss_black", look(l.rings)), k.part("lens_glass", look(l.glass))];
}

/** The printed holder on the tail, the rod that leans back from it with its round-ended head, and the sender between the plates. */
function aerial(c: Ctx): Part[] {
  const k = c.kit, [rear, long, wide, high, round] = c.arr("aerial.holder") as Five, [x, r] = c.arr("aerial.rod") as Vec2, [R, head] = c.arr("aerial.head") as Vec2, [sx, sl, sw, sh] = c.arr("aerial.sender") as Four, lean = c.p("aerial.lean"), n = 2 * steps(c), edge = bevel(c);
  // it begins a little inside the holder and is as long as it takes to reach the stated height
  const start: Vec3 = [x, 0, deck(c) + high - r], reach = (c.p("aerial.top") - R - start[2]) / Math.cos(lean) + R, ball = (z: number, from: number) => Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = from + ((i / n) * Math.PI) / 2; return [i === (from < 0 ? 0 : n) ? 0 : R * Math.cos(a), z + R * Math.sin(a)]; });
  const rod = k.merge(k.cylinder(r, reach - head + r, { segments: segments(c) / 2 }), k.translate(k.revolve([...ball(R, -Math.PI / 2), ...ball(head - R, 0)], { segments: segments(c), crease: 60 }), [0, 0, reach - head]));
  const [cr, cl] = c.arr("aerial.collar") as Vec2, [fl, fw, fh, next] = c.arr("aerial.fins") as Four, fins = c.p("aerial.fin_count"), [ax, ay, ar, ah] = c.arr("aerial.screw") as Four;
  const extra = [aim(k, k.cylinder(cr, cl, { segments: segments(c), bevel: edge }), start, [-Math.sin(lean), 0, Math.cos(lean)]), ...Array.from({ length: fins }, (_, i) => k.translate(k.box(fl, fw, fh), [sx + sl / 2, (i - (fins - 1) / 2) * next, floor(c) + sh])), ...SIDES.map((s) => k.translate(k.cylinder(ar, ah, { segments: segments(c) / 2, bevel: ah / 3 }), [ax, s * ay, deck(c) + high]))];
  return [k.part("shell_paint", k.translate(k.roundedBox(long, wide, high, round, { segments: steps(c), bevel: 2 * edge }), [rear + long / 2, 0, deck(c)])), k.part(BLACK, ...extra, aim(k, rod, start, [-Math.sin(lean), 0, Math.cos(lean)]), k.translate(k.box(sl, sw, sh, { bevel: edge }), [sx + sl / 2, 0, floor(c)]))];
}

/** Drawn from the middle of its upper side, which meets the machine. */
function parcel(c: Ctx): Part[] {
  const k = c.kit, [long, wide, high] = c.arr("load.parcel") as Vec3, [band, t] = c.arr("load.strap") as Vec2, edge = { bevel: 2 * bevel(c) };
  return [k.part("carton", k.translate(k.box(long, wide - 2 * t, high - 2 * t, edge), [0, 0, t - high])), k.part(BLACK, k.translate(k.box(band, wide, high, edge), [0, 0, -high]))];
}

export const components: GroupModule["components"] = { C_body_plates: plates, C_battery: battery, C_battery_strap: straps, C_power_lead: lead, C_electronics: boards, C_camera: camera, C_video_aerial: aerial, C_load_parcel: parcel };
