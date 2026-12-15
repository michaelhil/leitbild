// The camera head under the nose with its mount, the pilot's nose camera, the small eyes on all sides but the tail.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { softBox } from "../../../generator/panels.ts";
import { aim, bends } from "../../../generator/skin.ts";
import { type Five, type Four, ahead, eye, pair, roof } from "./lib/plain.ts";

const BLACK = "frame_black";
const steps = (c: Ctx) => (c.arr("fine.corners") as Vec2)[0], segments = (c: Ctx) => (c.arr("fine.corners") as Vec2)[1], belly = (c: Ctx) => (c.arr("hull.tray") as Vec3)[0];

function mount(c: Ctx): Part {
  const k = c.kit, x = (c.arr("camera.at") as Vec2)[0], [long, wide, thick, low] = c.arr("mount.plate") as Four, [a, b, r] = c.arr("mount.rubber") as Vec3, [R, end] = c.arr("mount.ring") as Vec2, up = low + thick;
  const rubber = k.cylinder(r, belly(c) - up, { segments: segments(c) });
  return k.part(BLACK, k.translate(k.box(long, wide, thick, { bevel: c.p("fine.edge") }), [x, 0, low]), ...[-a, a].flatMap((q) => pair(k, k.translate(rubber, [x + q, b, up]))), k.translate(k.cylinder(R, low - end, { segments: segments(c) }), [x, 0, end]));
}

/** What turns to the sides: the motor under the ring, one bent arm down behind the head, the fork that holds it left and right. Drawn from where the two axes cross. */
function head(c: Ctx): Part {
  const k = c.kit, top = (c.arr("mount.ring") as Vec2)[1] - (c.arr("camera.at") as Vec2)[1], [R, high] = c.arr("camera.housing") as Vec2, [back, r, bend] = c.arr("camera.arm") as Vec3, [side, hub, out] = c.arr("camera.fork") as Vec3, inner = (c.arr("camera.body") as Four)[1] / 2;
  const bar = (...points: Vec3[]) => k.tubePath(bends(points, bend, steps(c)), r, { segments: segments(c) }), up = top - high / 2, round = { segments: segments(c), bevel: c.p("fine.edge") };
  return k.part(BLACK, k.translate(k.cylinder(R, high, round), [0, 0, top - high]), bar([0, 0, up], [-back, 0, up], [-back, 0, 0]), bar([0, side, 0], [-back, side, 0], [-back, -side, 0], [0, -side, 0]), ...pair(k, aim(k, k.cylinder(hub, out - inner, round), [0, inner, 0], [0, 1, 0])));
}
/** What tilts: a soft-edged box with two large lenses, a small one and a window in its face. */
function body(c: Ctx): Part {
  const k = c.kit, [long, wide, high, r] = c.arr("camera.body") as Four, face = long / 2, [y, z, w, h, t] = c.arr("camera.window") as Five, edge = c.p("fine.edge");
  const look = (m: Mesh, [a, b]: Vec2) => aim(k, m, [face - edge, a, b], [1, 0, 0]), large = eye(c, "camera.lens"), small = eye(c, "camera.small");
  return k.part(BLACK, k.translate(softBox(long, wide, high, r), [0, 0, -high / 2]), ...(c.arr("camera.lenses") as Vec2[]).flatMap((at) => large.map((m) => look(m, at))), ...small.map((m) => look(m, c.arr("camera.small_at") as Vec2)), k.translate(k.box(t + edge, w, h, { bevel: edge }), [face + (t - edge) / 2, y, z - h / 2]));
}

/** One dark plate on the nose with the pilot's camera and an eye on each side of it, a long window under it, and pairs of eyes on the flanks, under the belly and on the lid. */
function eyes(c: Ctx): Part {
  const k = c.kit, half = c.arr("hull.outline") as Vec2[], nose = half.at(-1)![0], over = c.p("lid.over"), flank = Math.max(...half.map((p) => p[1])) + over, n = steps(c);
  const [z, w, h, r, t] = c.arr("eyes.mask") as Five, [pz, pw, ph, pt] = c.arr("eyes.pill") as Four, [long, wide, thick, apart] = c.arr("eyes.pair") as Four, small = eye(c, "eyes.small"), beside = c.p("eyes.beside");
  const front = (m: Mesh, y: number) => aim(k, m, [nose + over, y, z], [1, 0, 0]), duo = k.merge(k.extrude(k.obroundOutline(long, wide, n), thick), ...[-apart, apart].flatMap((x) => small.map((m) => k.translate(m, [x, 0, 0])))), across = k.rotate(duo, [0, 0, 1], Math.PI / 2);
  const [fx, fz] = c.arr("eyes.flank") as Vec2, top = c.p("eyes.top");
  return k.part("gloss_black", k.translate(ahead(k, k.extrude(k.roundedRectOutline(w, h, r, n), t)), [nose + over, 0, z]), k.translate(ahead(k, k.extrude(k.obroundOutline(pw, ph, n), pt)), [nose, 0, pz]), ...eye(c, "eyes.nose").map((m) => front(m, 0)), ...pair(k, ...small.map((m) => front(m, beside))),
    ...pair(k, aim(k, duo, [fx, flank, fz], [0, 1, 0])), aim(k, across, [c.p("eyes.belly"), 0, belly(c)], [0, 0, -1]), k.translate(across, [top, 0, roof(c)(top)]));
}

export const components: GroupModule["components"] = { C_camera_mount: mount, C_camera_head: head, C_camera_body: body, C_nose_eyes: eyes };
