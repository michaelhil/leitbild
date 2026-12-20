// The two halves of the wing with flap and aileron, and the two panels of the tail with their rudders. Everything is drawn on the left, in the machine's own frame;
// the right is its mirror image. What hangs on a hinge is then put into the frame of its joint.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lamp } from "../../../generator/lens.ts";
import { aim } from "../../../generator/skin.ts";
import { inHinge, piece, point, type Wing } from "../../../generator/wing.ts";
import { hinge, isLeft, onSide, x } from "./lib/place.ts";

const SHELL = "shell_paint", YELLOW = "blade_yellow";
const two = (c: Ctx, key: string) => c.arr(key) as Vec2;

// ---- wing
function outline(c: Ctx): Wing {
  const [out, back, chord, up, thick, twist] = ["out", "back", "chord", "up", "thick", "twist"].map((q) => c.arr("wing." + q)) as [number[], number[], number[], number[], number[], number[]];
  return { camber: c.p("wing.camber"), points: c.p("wing.points"), sections: [...out, c.p("layout.span") / 2 - two(c, "wing.lamp")[1]].map((y, i) => ({ y, x: x(c, back[i]!), z: c.p("wing.line") + up[i]!, chord: chord[i]!, thick: thick[i]!, twist: twist[i]! })) };
}
/** Under a wing or a panel with a flap, at `y`: the servo's hump and its rod, which stay with it, and the horn, which goes with the flap. */
function servo(c: Ctx, w: Wing, y: number): { hump: Mesh; rod: Mesh; horn: Mesh } {
  const k = c.kit, [l, wide, out] = c.arr("wing.servo") as Vec3, [at, flap] = two(c, "wing.servo_at"), [hl, ht, ho] = c.arr("wing.horn") as Vec3, [r, short] = two(c, "wing.rod"), a = point(w, y, at, -1), b = point(w, y, flap, -1);
  return { hump: k.translate(k.box(l, wide, 2 * out, { bevel: out / 2 }), [a[0], y, a[2] - out]), rod: k.tubePath([[a[0] - l / 2 + 2 * r, y, a[2] - out / 2], [b[0] + hl / 2 + short, y, b[2] - ho + hl / 2]], r, { segments: c.p("wing.lamp_corners") / 2 }), horn: k.translate(k.box(hl, ht, 2 * ho, { bevel: ht / 4 }), [b[0], y, b[2] - ho]) };
}
const middle = ([a, b]: Vec2) => (a + b) / 2;
function wing(c: Ctx): Part[] {
  const k = c.kit, w = outline(c), root = w.sections[0]!.y, end = w.sections.at(-1)!.y, [fa, fb] = two(c, "flap.span"), [aa, ab] = two(c, "aileron.span"), yellow = c.p("wing.yellow_from"), fixed: Vec2 = [0, two(c, "flap.cut")[0]];
  const put = (from: number, to: number, chord?: Vec2) => onSide(c, piece(k, w, { span: [from, to], chord })), [r, high] = two(c, "wing.lamp"), light = lamp(k, r, high, c.p("wing.lamp_corners")), tip = (m: Mesh) => onSide(c, aim(k, m, point(w, end, c.p("wing.lamp_at"), 0), [0, 1, 0]));
  const servos = ["flap.span", "aileron.span"].map((key) => servo(c, w, middle(two(c, key)))), [sr, sh, sy] = c.arr("wing.screw") as Vec3, corners = c.p("wing.lamp_corners"), flat = (r: number, h: number, y: number, share: number) => { const p = point(w, y, share, 1); return onSide(c, k.translate(k.cylinder(r, 2 * h, { segments: corners, bevel: h / 3 }), [p[0], y, p[2] - h])); }, [cr, ch, cy, cs] = c.arr("wing.cap") as [number, number, number, number];
  const [wr, wl] = two(c, "wing.wick"), wicks = (c.arr("wing.wicks") as number[]).map((y) => { const p = point(w, y, 1, 0); return onSide(c, k.tubePath([[p[0] + 4 * wr, y, p[2]], [p[0] - wl, y, p[2]]], wr, { segments: corners / 3 })); });
  return [k.part("frame_black", ...servos.map((s) => onSide(c, s.rod)), ...(c.arr("wing.screws") as number[]).map((share) => flat(sr, sh, sy, share)), flat(cr, ch, cy, cs), ...wicks), k.part(SHELL, ...servos.map((s) => onSide(c, s.hump)), put(root, fa), put(fa, fb, fixed), put(fb, aa), put(aa, yellow, fixed)), k.part(YELLOW, put(yellow, ab, fixed), put(ab, end), tip(light.rings)), k.part(isLeft(c) ? "lamp_red" : "lamp_green", tip(light.glass))];
}
/** The horn of a flap, in the frame of its joint. */
function hornOf(c: Ctx, what: string): Part { const k = c.kit, w = outline(c), span = two(c, what + ".span"), axis = c.p(what + ".axis"); return k.part("frame_black", onSide(c, inHinge(k, servo(c, w, middle(span)).horn, hinge(point(w, span[0], axis, 0), point(w, span[1], axis, 0))))); }
/** A part of the wing from a hinge to the rear edge, in the frame of its joint. */
function moving(c: Ctx, what: string): (from: number, to: number) => Mesh {
  const k = c.kit, w = outline(c), [from, to] = two(c, what + ".span"), axis = c.p(what + ".axis"), pin = hinge(point(w, from, axis, 0), point(w, to, axis, 0)), chord: Vec2 = [two(c, "flap.cut")[1], 1];
  return (a, b) => onSide(c, inHinge(k, piece(k, w, { span: [a, b], chord }), pin));
}
function flap(c: Ctx): Part[] { const [from, to] = two(c, "flap.span"), gap = c.p("flap.gap"); return [hornOf(c, "flap"), c.kit.part(SHELL, moving(c, "flap")(from + gap, to - gap))]; }
function aileron(c: Ctx): Part[] {
  const k = c.kit, [from, to] = two(c, "aileron.span"), gap = c.p("flap.gap"), yellow = c.p("wing.yellow_from"), put = moving(c, "aileron");
  return [hornOf(c, "aileron"), k.part(SHELL, put(from + gap, yellow)), k.part(YELLOW, put(yellow, to - gap))];
}

// ---- tail: a panel is drawn lying flat from its root along +y, then raised and put on the body's shoulder
function panel(c: Ctx) {
  const k = c.kit, [back, out, up] = c.arr("tail.root") as Vec3, rise = c.p("tail.rise"), [chord, thick] = [two(c, "tail.chord"), two(c, "tail.thick")];
  // the height of the machine says how long a panel is
  const long = (c.p("layout.height") - up - (thick[1] / 2) * Math.cos(rise)) / Math.sin(rise), w: Wing = { camber: 0, points: c.p("tail.points"), sections: [0, 1].map((i) => ({ y: i * long, x: -i * long * Math.tan(c.p("tail.swept")), z: 0, chord: chord[i]!, thick: thick[i]! })) };
  return { w, long, raised: (m: Mesh) => k.translate(k.rotate(m, [1, 0, 0], rise), [x(c, back), out, up]), at: ([px, y, z]: Vec3): Vec3 => [x(c, back) + px, out + y * Math.cos(rise) - z * Math.sin(rise), up + y * Math.sin(rise) + z * Math.cos(rise)] };
}
function tail(c: Ctx): Part[] {
  const k = c.kit, q = panel(c), [from, to] = two(c, "tail.rudder"), tip = q.long - c.p("tail.yellow"), put = (a: number, b: number, chord?: Vec2) => onSide(c, q.raised(piece(k, q.w, { span: [a, b], chord })));
  if (tip < to) throw new Error("the rudder has to end before the yellow tip begins");
  const s = servo(c, q.w, c.p("tail.servo_out") * q.long);
  return [k.part("frame_black", onSide(c, q.raised(s.rod))), k.part(SHELL, onSide(c, q.raised(s.hump)), put(0, from), put(from, to, [0, two(c, "tail.cut")[0]]), ...(tip > to ? [put(to, tip)] : [])), k.part(YELLOW, put(tip, q.long))];
}
function rudder(c: Ctx): Part[] {
  const k = c.kit, q = panel(c), [from, to] = two(c, "tail.rudder"), gap = c.p("flap.gap"), axis = c.p("tail.axis"), pin = hinge(q.at(point(q.w, from, axis, 0)), q.at(point(q.w, to, axis, 0)));
  return [k.part("frame_black", onSide(c, inHinge(k, q.raised(servo(c, q.w, c.p("tail.servo_out") * q.long).horn), pin))), k.part(SHELL, onSide(c, inHinge(k, q.raised(piece(k, q.w, { span: [from + gap, to - gap], chord: [two(c, "tail.cut")[1], 1] })), pin)))];
}

export const components: GroupModule["components"] = {
  C_wing_left: wing, C_wing_right: wing, C_flap_left: flap, C_flap_right: flap, C_aileron_left: aileron, C_aileron_right: aileron,
  C_tail_panel_left: tail, C_tail_panel_right: tail, C_rudder_left: rudder, C_rudder_right: rudder,
};
