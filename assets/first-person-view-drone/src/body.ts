// The plates with their posts and cheeks, what lies on and between them, the camera, the aerial, and the parcel.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Kit, Mesh, Part } from "../../../generator/kit.ts";
import { lens } from "../../../generator/lens.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { softBox } from "../../../generator/panels.ts";
import { aim, bends, pierced } from "../../../generator/skin.ts";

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
  return [k.part("carbon_black", k.translate(k.extrude(stick, thick, { bevel: edge }), [mid, 0, low]), k.translate(k.roundedBox(c.p("plates.middle"), wide, thick, r, { segments: n, bevel: edge }), [0, 0, floor(c) + c.p("arms.thick")]), k.translate(pierced(k, stick, slots, thick, edge), [mid, 0, top]),
      ...(c.arr("plates.posts") as number[]).flatMap((x) => SIDES.map((s) => k.translate(post, [x, s * py, floor(c)]))), k.translate(k.roundedBox(ml, mw, mt, r, { segments: n, bevel: edge }), [0, 0, deck(c)])),
    k.part("shell_paint", ...[inner + t, -inner].map((y) => k.translate(cheek, [(from + to) / 2, y, (floor(c) + top) / 2])))];
}

const onMat = (c: Ctx) => deck(c) + (c.arr("plates.mat") as Vec3)[2];
function battery(c: Ctx): Part { const k = c.kit, [long, wide, high, r] = c.arr("battery.size") as Four; return k.part("battery_dark", k.translate(softBox(long, wide, high, r), [0, 0, onMat(c)])); }

/** Two loops round battery and top plate, each with a tab to pull. */
function straps(c: Ctx): Part[] {
  const k = c.kit, [, wide, high, r] = c.arr("battery.size") as Four, [band, t, gap] = c.arr("strap.size") as Vec3, [a, b, thick] = c.arr("strap.tab") as Vec3, low = c.p("plates.top") - gap, top = onMat(c) + high + gap, half = wide / 2 + gap;
  const ring = (by: number) => k.roundedRectOutline(2 * (half + by), top - low + 2 * by, r + by, steps(c)), loop = k.translate(ahead(k, pierced(k, ring(t), [ring(0)], band)), [-band / 2, 0, (low + top) / 2]), tab = k.translate(k.box(band, b - a, thick, { bevel: bevel(c) }), [0, (a + b) / 2, top + t]);
  const both = (m: Mesh) => (c.arr("strap.at") as Vec2).map((x) => k.translate(m, [x, 0, 0]));
  return [k.part(BLACK, ...both(loop)), k.part(HAND, ...both(tab))];
}

/** Each wire goes from the battery into the plug, and out of it below and in between the plates. */
function lead(c: Ctx): Part[] {
  const k = c.kit, [r, bend] = c.arr("lead.wire") as Vec2, [x, y, z, long, wide, high] = c.arr("lead.plug") as Six, line = (points: Vec3[]) => k.tubePath(bends(points, bend, steps(c)), r, { segments: segments(c) / 2 });
  const wire = (key: string) => { const points = c.arr(key) as Vec3[], at = points.at(-1)![0]; return [line(points), line((c.arr("lead.inward") as Vec3[]).map(([a, b, h]): Vec3 => [at + a, b, h]))]; };
  return [k.part("wire_red", ...wire("lead.red")), k.part(BLACK, ...wire("lead.black")), k.part(HAND, k.translate(k.box(long, wide, high, { bevel: 2 * bevel(c) }), [x, y, z]))];
}

/** Two boards one over the other on rubber feet, and the can that smooths the current. */
function boards(c: Ctx): Part[] {
  const k = c.kit, [long, wide, t] = c.arr("boards.size") as Vec3, [x, low, high] = c.arr("boards.at") as Vec3, [r, out] = c.arr("boards.ring") as Vec2, [from, reach, cr] = c.arr("boards.can") as Vec3, start = floor(c) + c.p("arms.thick") + c.p("plates.thick");
  const board = k.box(long, wide, t, { bevel: bevel(c) }), feet = (a: number, b: number) => SIDES.flatMap((s) => SIDES.map((u) => k.translate(k.cylinder(r, b - a, { segments: segments(c) / 2 }), [x + s * out, u * out, a])));
  return [k.part("board_green", k.translate(board, [x, 0, low]), k.translate(board, [x, 0, high]), ...feet(start, low), ...feet(low + t, high)), k.part("bare_alu", aim(k, k.cylinder(cr, reach, { segments: segments(c), bevel: 2 * bevel(c) }), [from, 0, floor(c) + cr], [1, 0, 0]))];
}

/** A cube with its lens, looking up by as much as it is set to. */
function camera(c: Ctx): Part[] {
  const k = c.kit, side = c.p("camera.size"), [x, z] = c.arr("camera.at") as Vec2, [radius, high, rim, deep, glass, dome] = c.arr("camera.lens") as Six, l = lens(k, { radius, high, rim, deep, glass, dome, steps: c.p("camera.steps"), corners: segments(c) });
  const put = (m: Mesh) => k.translate(k.rotate(m, [0, 1, 0], -c.p("camera.up")), [x, 0, z]);
  return [k.part(BLACK, put(k.translate(k.box(side, side, side, { bevel: 2 * bevel(c) }), [0, 0, -side / 2]))), k.part("gloss_black", ...[l.rings, l.glass].map((m) => put(aim(k, m, [side / 2, 0, 0], [1, 0, 0]))))];
}

/** The printed holder on the tail, the rod that leans back from it with its round-ended head, and the sender between the plates. */
function aerial(c: Ctx): Part[] {
  const k = c.kit, [rear, long, wide, high, round] = c.arr("aerial.holder") as Five, [x, r] = c.arr("aerial.rod") as Vec2, [R, head] = c.arr("aerial.head") as Vec2, [sx, sl, sw, sh] = c.arr("aerial.sender") as Four, lean = c.p("aerial.lean"), n = 2 * steps(c), edge = bevel(c);
  // it begins a little inside the holder and is as long as it takes to reach the stated height
  const start: Vec3 = [x, 0, deck(c) + high - r], reach = (c.p("aerial.top") - R - start[2]) / Math.cos(lean) + R, ball = (z: number, from: number) => Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = from + ((i / n) * Math.PI) / 2; return [i === (from < 0 ? 0 : n) ? 0 : R * Math.cos(a), z + R * Math.sin(a)]; });
  const rod = k.merge(k.cylinder(r, reach - head + r, { segments: segments(c) / 2 }), k.translate(k.revolve([...ball(R, -Math.PI / 2), ...ball(head - R, 0)], { segments: segments(c), crease: 60 }), [0, 0, reach - head]));
  return [k.part("shell_paint", k.translate(k.roundedBox(long, wide, high, round, { segments: steps(c), bevel: 2 * edge }), [rear + long / 2, 0, deck(c)])), k.part(BLACK, aim(k, rod, start, [-Math.sin(lean), 0, Math.cos(lean)]), k.translate(k.box(sl, sw, sh, { bevel: edge }), [sx + sl / 2, 0, floor(c)]))];
}

/** Drawn from the middle of its upper side, which meets the machine. */
function parcel(c: Ctx): Part[] {
  const k = c.kit, [long, wide, high] = c.arr("load.parcel") as Vec3, [band, t] = c.arr("load.strap") as Vec2, edge = { bevel: 2 * bevel(c) };
  return [k.part("parcel_grey", k.translate(k.box(long, wide - 2 * t, high - 2 * t, edge), [0, 0, t - high])), k.part(BLACK, k.translate(k.box(band, wide, high, edge), [0, 0, -high]))];
}

export const components: GroupModule["components"] = { C_body_plates: plates, C_battery: battery, C_battery_strap: straps, C_power_lead: lead, C_electronics: boards, C_camera: camera, C_video_aerial: aerial, C_load_parcel: parcel };
