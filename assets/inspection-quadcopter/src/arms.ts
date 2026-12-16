// Arms, motors, propellers and the lamps at the arms' ends. Each is drawn once in its own frame, x pointing out along the arm, and stands in the machine by its joints.
// In front the motor stands on its arm; behind it hangs under it, which is the same drawing turned over. Pairs of numbers are [front, rear].
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { clamp, motor, propeller, type Station } from "../../../generator/rotor.ts";
import { aim, around, pierced, ringOf, rounded, turned } from "../../../generator/skin.ts";
import { type Five, type Four, ahead } from "./lib/plain.ts";

const BLACK = "rotor_black";
const left = (c: Ctx) => c.id.endsWith("left"), front = (c: Ctx) => c.id.includes("front"), own = (c: Ctx, key: string) => (c.arr(key) as Vec2)[front(c) ? 0 : 1];
/** Up from the arm to the motor is up in front and down behind. */
const stand = (c: Ctx, ...up: Mesh[]): Mesh[] => front(c) ? up : up.map((m) => c.kit.rotate(m, [1, 0, 0], Math.PI));

/** From its pin outward: the eye, the tube, the collar with its lever, the seat of the motor. */
function arm(c: Ctx): Part[] {
  const k = c.kit, segments = (c.arr("fine.corners") as Vec2)[1], steps = (c.arr("fine.corners") as Vec2)[0], bevel = c.p("fine.edge"), long = own(c, "arms.length"), rise = own(c, "arms.rise"), way: Vec3 = [long, 0, rise], on = (s: number): Vec3 => [s, 0, (s * rise) / long];
  const [er, eh] = c.arr("arm.eye") as Vec2, [from, to, r] = c.arr("arm.collar") as Vec3, [sl, sw, sr, below] = c.arr("arm.seat") as Four, top = (c.arr("motor.foot") as Vec3)[0];
  // the lever is on the side that looks outward once the arm is folded: the front ones fold back, the rear ones forward
  const [la, lb, out, high] = c.arr("arm.lever") as Four, side = left(c) === front(c) ? -1 : 1, deep = r / 2, [lx, , lz] = on((la + lb) / 2);
  const [first, next, wide, over] = c.arr("arm.ribs") as Four, [back, sleeve] = c.arr("arm.sleeve") as Vec2, [sx, sy, ss, sh] = c.arr("arm.screw") as Four, ribs = Array.from({ length: c.p("arm.rib_count") }, (_, i) => aim(k, k.cylinder(r + over, wide, { segments, bevel: over / 2 }), on(first + i * next - wide / 2), way));
  const screws = [1, -1].flatMap((a) => [1, -1].map((b) => k.translate(k.cylinder(ss, sh, { segments: steps * 3 }), [a * sx, b * sy, top])));
  return [k.part("carbon_black", ...ribs, aim(k, k.cylinder(sleeve, back - sl / 2, { segments, bevel }), on(long - back), way), k.translate(k.cylinder(er, eh, { segments, bevel }), [0, 0, -eh / 2]), aim(k, k.cylinder(c.p("arm.tube"), Math.hypot(long, rise), { segments }), [0, 0, 0], way), aim(k, k.cylinder(r, to - from, { segments, bevel }), on(from), way),
    ...stand(c, ...screws, k.translate(k.extrude(k.roundedRectOutline(sl, sw, sr, steps), top + below, { bevel }), [0, 0, -below])).map((m) => k.translate(m, way))),
    k.part("hand_orange", k.translate(k.box(lb - la, out + deep, high, { bevel }), [lx, side * (r + (out - deep) / 2), lz - high / 2]))];
}

/** What stands still of a motor: its foot, and inside the bell the plate, the core, the ring of teeth and the windings. */
function engine(c: Ctx): Part[] {
  const k = c.kit, [z, fr, fh] = c.arr("motor.foot") as Vec3, [radius, high, gap, corner, hollow] = c.arr("motor.bell") as Five, m = motor(k, { radius, high, foot: [fr, fh], gap, corner, hollow, corners: c.p("motor.corners") });
  const segments = c.p("motor.corners"), from = fh + gap, at = (mesh: Mesh, up: number) => k.translate(mesh, [0, 0, z + up]), [pr, ph, cr, ch] = c.arr("motor.stator") as Four, [t0, t1, tz, th] = c.arr("motor.teeth") as Four, [c0, c1, cw, cz, high1] = c.arr("motor.coil") as Five;
  const coils = around(k, k.translate(k.box(c1 - c0, cw, high1, { bevel: cw / 4 }), [(c0 + c1) / 2, 0, 0]), c.p("motor.coils"));
  return [k.part(BLACK, ...stand(c, at(m.foot, 0), at(k.cylinder(pr, ph, { segments }), from), at(k.cylinder(cr, ch, { segments }), from + ph), at(ringOf(k, t0, t1, 0, th, segments), tz))), k.part("copper", ...stand(c, at(coils, cz)))];
}

/** What turns of a motor: the rim with its fine rings and its bright edge, the spoked top, the hub and the shaft. */
function bell(c: Ctx): Part[] {
  const k = c.kit, [z, , fh] = c.arr("motor.foot") as Vec3, [radius, high, gap, corner, hollow] = c.arr("motor.bell") as Five, segments = c.p("motor.corners"), inside = radius - c.p("motor.wall"), from = fh + gap, top = high - hollow, at = (mesh: Mesh, up = 0) => k.translate(mesh, [0, 0, z + up]);
  const [r1, r2, wide, thick, soft] = c.arr("motor.window") as Five, n = c.p("motor.spokes"), half = (r: number) => Math.PI / n - Math.asin(wide / 2 / r), arc = (r: number, way: number, steps: number) => Array.from({ length: steps + 1 }, (_, i): [number, number, number?] => { const a = way * half(r) * ((2 * i) / steps - 1), p: Vec2 = [r * Math.cos(a), r * Math.sin(a)]; return i % steps ? p : [...p, soft]; });
  const hole = rounded([...arc(r2, 1, 6), ...arc(r1, -1, 3)]), holes = Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * (i + 0.5)) / n; return hole.map(([x, y]): Vec2 => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]); });
  const rim = turned(k, rounded([[inside, from], [radius, from, corner / 3], [radius, high, corner], [inside, high]]), segments), [hub, shaft, long] = c.arr("motor.hub") as Vec3;
  const [low, next, broad, over] = c.arr("motor.rings") as Four, rings = Array.from({ length: c.p("motor.ring_count") }, (_, i) => at(ringOf(k, radius - over, radius + over, 0, broad, segments), low + i * next));
  // the rounding is one slope from the top to the side; the bright band lies along it
  const [e0, e1, out] = c.arr("motor.edge") as Vec3, back = corner * Math.tan(Math.PI / 4), on = (s: number, off: number): Vec2 => [radius - back * (1 - s) + off, high - back * s + off], edge = turned(k, [on(e0, 0), on(e1, 0), on(e1, out), on(e0, out)], segments);
  return [k.part(BLACK, ...stand(c, at(rim), at(pierced(k, k.circleOutline(inside, segments), holes, thick), top - thick), at(k.cylinder(hub, hollow, { segments: segments / 2 }), top), at(k.cylinder(shaft, long, { segments: segments / 2 }), top - thick - long), ...rings)), k.part("bare_alu", ...stand(c, at(edge)))];
}

/** Two blades with what holds them, the disc at nought. Under an arm the blades are the same, for the air goes down there too; only their clamp is turned over. */
function rotor(c: Ctx): Part[] {
  const k = c.kit, list = (key: string) => c.arr("rotor." + key) as number[], bolt = c.p("rotor.bolt"), reach = c.p("rotor.diameter") / 2 - bolt, [chord, thick, behind] = ["chord", "thick", "behind"].map(list) as [number[], number[], number[]];
  const way = left(c) === front(c) ? 1 : -1, stations = list("out").map((s, i): Station => [s * reach, chord[i]!, thick[i]!, behind[i]!]);
  const { blades, tips } = propeller(k, { stations, pitch: list("pitch"), bolt, off: list("off"), hang: c.p("rotor.hang"), tip: c.p("rotor.tip"), way, points: c.p("rotor.points"), soft: c.p("rotor.soft") });
  const [half, plate, under, over] = c.arr("clamp.plates") as Four, [nut, top, shaft] = c.arr("clamp.nut") as Vec3, low = c.p("rotor.plane") - (c.arr("motor.foot") as Vec3)[0] - (c.arr("motor.bell") as Five)[1];
  const hub = clamp(k, { blades: blades.length, bolt, half, plate, under, over, head: c.arr("clamp.head") as Vec2, nut: [nut, top], shaft: [shaft, low], corners: c.p("clamp.corners") });
  return [k.part(BLACK, ...blades, ...stand(c, ...hub)), k.part("blade_yellow", ...tips)];
}

/** A small window on the outer side of the motor's seat: red on the left, green on the right, white behind. */
function lamp(c: Ctx): Part {
  const k = c.kit, [wide, high, thick] = c.arr("lamps.window") as Vec3, colour = !front(c) ? "lamp_white" : left(c) ? "lamp_red" : "lamp_green";
  return k.part(colour, k.translate(ahead(k, k.extrude(k.roundedRectOutline(wide, high, high / 4, (c.arr("fine.corners") as Vec2)[0]), thick)), [(c.arr("arm.seat") as Four)[0] / 2, 0, 0]));
}

const four = ["front_left", "front_right", "rear_left", "rear_right"];
export const components: GroupModule["components"] = Object.fromEntries(four.flatMap((at) => [["C_arm_" + at, arm], ["C_motor_" + at, engine], ["C_bell_" + at, bell], ["C_rotor_" + at, rotor], ["C_lamp_" + at, lamp]]));
