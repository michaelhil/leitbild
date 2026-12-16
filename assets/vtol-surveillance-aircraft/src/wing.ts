// The wing in three parts with its ailerons, and the roof-shaped tail with its flaps. Everything is drawn on one side, in the machine's own frame; the other side is
// its mirror image. What hangs on a hinge is then put into the frame of its joint.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lamp } from "../../../generator/lens.ts";
import { aim, ringOf } from "../../../generator/skin.ts";
import { inHinge, piece, point, type Hinge, type Wing } from "../../../generator/wing.ts";
import { isLeft, laid, onSide, x } from "./lib/place.ts";
import { outer, tailFront } from "./lib/planform.ts";

const SHELL = "shell_paint", YELLOW = "blade_yellow";
const list = (c: Ctx, key: string) => c.arr(key) as number[];

/** Under a wing with a flap, at `y`: the servo's hump and its rod on the wing, the horn on the flap. */
function servo(c: Ctx, w: Wing, y: number): { hump: Mesh; rod: Mesh; horn: Mesh } {
  const k = c.kit, [l, wide, out] = list(c, "aileron.servo") as Vec3, [at, flap] = list(c, "aileron.servo_at") as Vec2, [hl, ht, ho] = list(c, "aileron.horn") as Vec3, [r, short] = list(c, "aileron.rod") as Vec2, a = point(w, y, at, -1), b = point(w, y, flap, -1), low = b[2] - ho + hl / 2;
  return { hump: k.translate(k.box(l, wide, 2 * out, { bevel: out / 3 }), [a[0], y, a[2] - out]), rod: k.tubePath([[a[0] - l / 2 + 2 * r, y, a[2] - out / 2], [b[0] + hl / 2 + short, y, low]], r, { segments: c.p("wing.lamp_corners") / 2 }), horn: k.translate(k.box(hl, ht, 2 * ho, { bevel: ht / 4 }), [b[0], y, b[2] - ho]) };
}

// ---- wing
/** Even from boom to boom. */
function centre(c: Ctx): Wing {
  const w = outer(c), root = w.sections[0]!;
  return { ...w, sections: [-root.y, root.y].map((y) => ({ ...root, y })) };
}
function centreWing(c: Ctx): Part[] { const w = centre(c), half = w.sections[1]!.y, k = c.kit, [r, h, y] = list(c, "wing.screw") as Vec3, screws = list(c, "wing.screws").flatMap((share) => { const p = point(outer(c), half, share, 1); return [y, -y].map((side) => k.translate(k.cylinder(r, 2 * h, { segments: c.p("wing.lamp_corners"), bevel: h / 3 }), [p[0], side, p[2] - h])); }); return [k.part(SHELL, piece(k, w, { span: [-half, half] })), k.part("frame_black", ...screws)]; }
function outerWing(c: Ctx): Part[] {
  const k = c.kit, w = outer(c), [from, to, yellow] = [c.p("aileron.from"), c.p("aileron.to"), c.p("outer.yellow_from")], root = w.sections[0]!.y, end = w.sections.at(-1)!.y, fixed = (list(c, "aileron.cut") as Vec2)[0];
  const [r, high] = list(c, "wing.lamp") as Vec2, light = lamp(k, r, high, c.p("wing.lamp_corners")), tip = (m: Mesh) => onSide(c, aim(k, m, point(w, end, c.p("wing.lamp_at"), 0), [0, 1, 0]));
  const s = servo(c, w, (list(c, "aileron.servo"))[3]!), [kr, kh, ky] = list(c, "wing.knob") as Vec3, p = point(w, ky, c.p("wing.knob_at"), -1), knob = k.translate(k.cylinder(kr, 2 * kh, { segments: c.p("wing.lamp_corners"), bevel: kr / 4 }), [p[0], ky, p[2] - kh]);
  return [k.part("frame_black", onSide(c, s.rod)), k.part("hand_orange", onSide(c, knob)), k.part(SHELL, onSide(c, s.hump), onSide(c, piece(k, w, { span: [root, from] })), onSide(c, piece(k, w, { span: [from, yellow], chord: [0, fixed] }))),
    k.part(YELLOW, onSide(c, piece(k, w, { span: [yellow, to], chord: [0, fixed] })), onSide(c, piece(k, w, { span: [to, end] })), tip(light.rings)), k.part(isLeft(c) ? "lamp_red" : "lamp_green", tip(light.glass))];
}
/** A joint's frame on the left as it is on the right: the same axis, the other way round. */
function aileron(c: Ctx): Part[] {
  const k = c.kit, w = outer(c), [from, to, gap, axis, yellow] = [c.p("aileron.from"), c.p("aileron.to"), c.p("aileron.gap"), c.p("aileron.axis"), c.p("outer.yellow_from")], chord: [number, number] = [(list(c, "aileron.cut") as Vec2)[1], 1];
  const a = point(w, from, axis, 0), b = point(w, to, axis, 0), hinge: Hinge = { pos: a, yaw: Math.atan2(a[0] - b[0], b[1] - a[1]), rise: Math.atan2(b[2] - a[2], Math.hypot(b[0] - a[0], b[1] - a[1])) };
  const part = (span: [number, number]) => onSide(c, inHinge(k, piece(k, w, { span, chord }), hinge));
  return [k.part("frame_black", onSide(c, inHinge(k, servo(c, w, (list(c, "aileron.servo"))[3]!).horn, hinge))), k.part(SHELL, part([from + gap, yellow])), k.part(YELLOW, part([yellow, to - gap]))];
}

// ---- tail: a panel is drawn lying flat, from the boom's axis along +y, and then raised; so drawn it is the right one
function roof(c: Ctx) {
  const k = c.kit, out = c.p("boom.out"), high = c.p("tail.high"), long = Math.hypot(out, high), swept = c.p("tail.swept"), at = (y: number) => ({ y, x: (-swept * y) / long, z: 0, chord: c.p("tail.chord"), thick: c.p("tail.thick") });
  const wing: Wing = { camber: 0, points: c.p("tail.points"), sections: [at(0), at(long)] };
  return { wing, long, out, high, swept, raised: (m: Mesh) => k.translate(k.rotate(m, [1, 0, 0], Math.atan2(high, out)), [x(c, tailFront(c)), -out, c.p("boom.high")]) };
}
function tail(c: Ctx): Part[] {
  const k = c.kit, r = roof(c), [from, to] = (list(c, "tail.flap") as Vec2).map((share) => share * r.long) as Vec2, cut = (list(c, "tail.cut") as Vec2)[0], right = [piece(k, r.wing, { span: [c.p("tail.off"), from] }), piece(k, r.wing, { span: [from, to], chord: [0, cut] }), piece(k, r.wing, { span: [to, r.long] })].map(r.raised);
  const [radius, length] = list(c, "tail.ridge") as Vec2, [behind, flash] = list(c, "tail.flash") as Vec2, front = tailFront(c) + r.swept, top = c.p("boom.high") + r.high, base = top + radius / 2, high = c.p("layout.height") - base;
  const light = lamp(k, flash, high, c.p("tail.ridge_corners")), on = (m: Mesh) => k.translate(m, [x(c, front + behind), 0, base]);
  const s = servo(c, r.wing, c.p("tail.servo_out") * r.long), rod = r.raised(s.rod); right.push(r.raised(s.hump));
  // the foot: a flat shoe the panel sits in, ahead of its flap, and two collars round the boom
  const [from0, to0, deep, more] = list(c, "tail.shoe") as [number, number, number, number], off = c.p("tail.off"), thick = c.p("tail.thick") + 2 * more, bevel = more / 2, shoe = r.raised(k.translate(k.box(to0 - from0, deep, thick, { bevel }), [-(from0 + to0) / 2, off + deep / 2, -thick / 2])), [wide, proud] = list(c, "tail.collar") as Vec2;
  const collars = [from0, to0 - wide].map((back) => laid(c, ringOf(k, c.p("boom.radius") + proud / 8, c.p("boom.radius") + proud, 0, wide, 2 * c.p("tail.ridge_corners"), proud / 4), tailFront(c) + back, -c.p("boom.out"), c.p("boom.high"))), feet = [shoe, ...collars];
  return [k.part("frame_black", rod, k.mirrorY(rod), ...feet, ...feet.map((m) => k.mirrorY(m))), k.part(SHELL, ...right, ...right.map((m) => k.mirrorY(m))), k.part(YELLOW, laid(c, k.cylinder(radius, length, { segments: c.p("tail.ridge_corners"), bevel: radius / 3 }), front, 0, top), on(light.rings)), k.part("lamp_white", on(light.glass))];
}
function tailFlap(c: Ctx): Part[] {
  const k = c.kit, r = roof(c), [from, to] = list(c, "tail.flap") as Vec2, gap = c.p("aileron.gap"), pos = [x(c, tailFront(c) + r.swept * from + c.p("tail.axis") * c.p("tail.chord")), -r.out * (1 - from), c.p("boom.high") + r.high * from] as [number, number, number];
  const hinge: Hinge = { pos, yaw: Math.atan2(r.swept, r.out), rise: Math.atan2(r.high, Math.hypot(r.out, r.swept)) }, right = inHinge(k, r.raised(piece(k, r.wing, { span: [from * r.long + gap, to * r.long - gap], chord: [(list(c, "tail.cut") as Vec2)[1], 1] })), hinge);
  const horn = inHinge(k, r.raised(servo(c, r.wing, c.p("tail.servo_out") * r.long).horn), hinge);
  return [k.part(SHELL, isLeft(c) ? k.mirrorY(right) : right), k.part("frame_black", isLeft(c) ? k.mirrorY(horn) : horn)];
}

export const components: GroupModule["components"] = {
  C_centre_wing: centreWing, C_outer_wing_left: outerWing, C_outer_wing_right: outerWing, C_aileron_left: aileron, C_aileron_right: aileron,
  C_tail: tail, C_tail_flap_left: tailFlap, C_tail_flap_right: tailFlap,
};
