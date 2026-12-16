// The camera head under the nose with its mount, the pilot's nose camera, the small eyes on all sides but the tail.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { softBox } from "../../../generator/panels.ts";
import { aim, around, bends, turned } from "../../../generator/skin.ts";
import { type Five, type Four, ahead, eye, pair, roof } from "./lib/plain.ts";

const BLACK = "frame_black";
const steps = (c: Ctx) => (c.arr("fine.corners") as Vec2)[0], segments = (c: Ctx) => (c.arr("fine.corners") as Vec2)[1], belly = (c: Ctx) => (c.arr("hull.tray") as Vec3)[0];

function mount(c: Ctx): Part[] {
  const k = c.kit, x = (c.arr("camera.at") as Vec2)[0], [long, wide, thick, low] = c.arr("mount.plate") as Four, [a, b, r] = c.arr("mount.rubber") as Vec3, [R, end] = c.arr("mount.ring") as Vec2, up = low + thick;
  const H = belly(c) - up, [thin, ends] = c.arr("mount.waist") as Vec2, n = segments(c), rubber = turned(k, [[0, 0], [r, 0], [r, H * ends], [r * thin, H * ends], [r * thin, H * (1 - ends)], [r, H * (1 - ends)], [r, H], [0, H]], n);
  const [gw, free, gh] = c.arr("mount.grip") as Vec3, grip = around(k, k.translate(k.box(2 * gh, gw, low - end - 2 * free), [R, 0, free]), c.p("mount.grip_count"), Math.PI / c.p("mount.grip_count")), [br, bh] = c.arr("mount.button") as Vec2, mid = (low + end) / 2;
  const [behind, aside, cr, hang] = c.arr("mount.cable") as Four, cable = k.tubePath(bends([[x - behind, aside, low], [x - behind, aside, low - hang], [x - R * .8, aside, mid], [x - R * .5, aside * .5, mid]], 2 * cr, steps(c)), cr, { segments: n / 3 });
  return [k.part("hand_orange", aim(k, k.cylinder(br, R * .2 + bh, { segments: n, bevel: bh / 4 }), [x + R * .8, 0, mid], [1, 0, 0])), k.part(BLACK, k.translate(grip, [x, 0, end]), cable, k.translate(k.box(long, wide, thick, { bevel: c.p("fine.edge") }), [x, 0, low]), ...[-a, a].flatMap((q) => pair(k, k.translate(rubber, [x + q, b, up]))), k.translate(k.cylinder(R, low - end, { segments: segments(c) }), [x, 0, end]))];
}

/** What turns to the sides: the motor under the ring, one bent arm down behind the head, the fork that holds it left and right. Drawn from where the two axes cross. */
function head(c: Ctx): Part {
  const k = c.kit, top = (c.arr("mount.ring") as Vec2)[1] - (c.arr("camera.at") as Vec2)[1], [R, high] = c.arr("camera.housing") as Vec2, [back, r, bend] = c.arr("camera.arm") as Vec3, [side, hub, out] = c.arr("camera.fork") as Vec3, inner = (c.arr("camera.body") as Four)[1] / 2;
  const bar = (...points: Vec3[]) => k.tubePath(bends(points, bend, steps(c)), r, { segments: segments(c) }), up = top - high / 2, round = { segments: segments(c), bevel: c.p("fine.edge") };
  const [sa, sr, sh] = c.arr("camera.fork_screw") as Vec3, screws = around(k, k.translate(k.cylinder(sr, sh, { segments: steps(c) * 2 }), [sa, 0, 0]), 4, Math.PI / 4);
  return k.part(BLACK, ...pair(k, aim(k, screws, [0, out, 0], [0, 1, 0])), k.translate(k.cylinder(R, high, round), [0, 0, top - high]), bar([0, 0, up], [-back, 0, up], [-back, 0, 0]), bar([0, side, 0], [-back, side, 0], [-back, -side, 0], [0, -side, 0]), ...pair(k, aim(k, k.cylinder(hub, out - inner, round), [0, inner, 0], [0, 1, 0])));
}
/** What tilts: a soft-edged box with two large lenses, a small one and a window in its face. */
function body(c: Ctx): Part[] {
  const k = c.kit, [long, wide, high, r] = c.arr("camera.body") as Four, face = long / 2, [y, z, w, h, t] = c.arr("camera.window") as Five, edge = c.p("fine.edge");
  const look = (m: Mesh, [a, b]: Vec2) => aim(k, m, [face - edge, a, b], [1, 0, 0]), large = eye(c, "camera.lens"), small = eye(c, "camera.small");
  const [fl, fw, fh, next] = c.arr("camera.fins") as Four, n = c.p("camera.fin_count"), fins = Array.from({ length: n }, (_, i) => k.translate(k.box(fl, fw, fh), [0, (i - (n - 1) / 2) * next, high / 2])), of = (which: 0 | 1) => [...(c.arr("camera.lenses") as Vec2[]).map((at) => look(large[which]!, at)), look(small[which]!, c.arr("camera.small_at") as Vec2)];
  return [k.part(BLACK, k.translate(softBox(long, wide, high, r), [0, 0, -high / 2]), ...fins, ...of(0)), k.part("lens_glass", ...of(1), k.translate(k.box(t + edge, w, h, { bevel: edge }), [face + (t - edge) / 2, y, z - h / 2]))];
}

/** One dark plate on the nose with the pilot's camera and an eye on each side of it, a long window under it, and pairs of eyes on the flanks, under the belly and on the lid. */
function eyes(c: Ctx): Part[] {
  const k = c.kit, half = c.arr("hull.outline") as Vec2[], nose = half.at(-1)![0], over = c.p("lid.over"), flank = Math.max(...half.map((p) => p[1])) + over, n = steps(c);
  const [z, w, h, r, t] = c.arr("eyes.mask") as Five, [pz, pw, ph, pt] = c.arr("eyes.pill") as Four, [long, wide, thick, apart] = c.arr("eyes.pair") as Four, small = eye(c, "eyes.small"), beside = c.p("eyes.beside");
  const front = (m: Mesh, y: number) => aim(k, m, [nose + over, y, z], [1, 0, 0]), middle = eye(c, "eyes.nose"), [fx, fz] = c.arr("eyes.flank") as Vec2, top = c.p("eyes.top");
  // what the rims (0) and what the glasses (1) are made of: on the nose, then the four pairs
  const look = (w: 0 | 1) => { const duo = k.merge(...(w ? [] : [k.extrude(k.obroundOutline(long, wide, n), thick)]), ...[-apart, apart].map((x) => k.translate(small[w]!, [x, 0, 0]))), across = k.rotate(duo, [0, 0, 1], Math.PI / 2); return [front(middle[w]!, 0), ...pair(k, front(small[w]!, beside)), ...pair(k, aim(k, duo, [fx, flank, fz], [0, 1, 0])), aim(k, across, [c.p("eyes.belly"), 0, belly(c)], [0, 0, -1]), k.translate(across, [top, 0, roof(c)(top)])]; };
  return [k.part("gloss_black", k.translate(ahead(k, k.extrude(k.roundedRectOutline(w, h, r, n), t)), [nose + over, 0, z]), k.translate(ahead(k, k.extrude(k.obroundOutline(pw, ph, n), pt)), [nose, 0, pz]), ...look(0)), k.part("lens_glass", ...look(1))];
}

export const components: GroupModule["components"] = { C_camera_mount: mount, C_camera_head: head, C_camera_body: body, C_nose_eyes: eyes };
