// Arms, motor pods and rotors. Each is drawn once in its own frame, x pointing out along the arm, and stands in the machine by its joints; so the four arms are
// two meshes, the four pods one, the eight rotors four: upper and lower, turning left and right. Each rotor's two blades are parts of their own.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lamp } from "../../../generator/lens.ts";
import { clamp, insideOf, propeller, spoked, type Station } from "../../../generator/rotor.ts";
import { aim, around, ringOf, turned } from "../../../generator/skin.ts";
import { lay } from "./lib/plain.ts";

const CARBON = "carbon_black", BLACK = "rotor_black", HAND = "hand_orange";
const left = (c: Ctx) => c.id.includes("left"), front = (c: Ctx) => c.id.includes("front"), upper = (c: Ctx) => c.id.includes("upper");
/** Turned over, so that what stood up hangs down. */
const over = (c: Ctx, m: Mesh) => c.kit.rotate(m, [1, 0, 0], Math.PI);

/** From its pin outward to where it ends in the pod. */
function arm(c: Ctx): Part[] {
  const k = c.kit, segments = c.p("arm.corners"), edge = c.p("fine.edge"), [er, eh] = c.arr("arm.eye") as Vec2, [nl, nw, nh] = c.arr("arm.neck") as Vec3, [from, to, r] = c.arr("arm.sleeve") as Vec3, end = c.p("arms.length") - (c.arr("pod.socket") as Vec2)[0];
  const round = (R: number, a: number, b: number, bevel = 0) => k.translate(lay(k, k.cylinder(R, b - a, { segments, bevel })), [a, 0, 0]);
  // the lever is on the side that looks outward once the arm is folded: the front ones fold back, the rear ones forward
  const [wide, more] = c.arr("arm.collar") as Vec2, [la, lb, out, high] = c.arr("arm.lever") as [number, number, number, number], side = left(c) === front(c) ? -1 : 1, deep = r / 2;
  return [k.part(CARBON, k.translate(k.cylinder(er, eh, { segments }), [0, 0, -eh / 2]), k.translate(k.box(nl, nw, nh), [nl / 2, 0, -nh / 2]), round(r, from, to, 2 * edge), ...[from + 2 * edge, to - 2 * edge - wide].map((x) => round(r + more, x, x + wide, edge / 2)), round(c.p("arm.tube"), to - edge, end)),
    k.part(HAND, k.translate(k.box(lb - la, out + deep, high, { bevel: edge }), [(la + lb) / 2, side * (r + (out - deep) / 2), -high / 2]))];
}

/** What stands still of both motors belongs to the pod; their bells turn with the rotors. */
const engine = (c: Ctx) => { const [radius, high, fr, fh, gap, corner, hollow] = c.arr("motor.size") as number[]; return spoked(c.kit, { radius: radius!, high: high!, foot: [fr!, fh!], gap: gap!, corner: corner!, hollow: hollow!, corners: c.p("motor.corners") }, insideOf(c)); };
const face = (c: Ctx) => (c.arr("pod.casting") as Vec2[]).at(-1)![1];
function pod(c: Ctx): Part[] {
  const k = c.kit, segments = c.p("pod.corners"), [far, r] = c.arr("pod.socket") as Vec2, { still, copper } = engine(c), both = (...meshes: Mesh[]) => meshes.flatMap((m) => { const one = k.translate(m, [0, 0, face(c)]); return [one, over(c, one)]; });
  const [x, low, lr, lh] = c.arr("pod.lamp") as [number, number, number, number], light = lamp(k, lr, lh, c.p("pod.lamp_corners")), under = (m: Mesh) => aim(k, m, [-x, 0, -low], [0, 0, -1]);
  const n = c.p("pod.fin_count"), [fw, fd, fh] = c.arr("pod.fins") as Vec3, cast = c.arr("pod.casting") as Vec2[], waist = cast[cast.length >> 1]![0], fins = around(k, k.translate(k.box(fd + fw, fw, fh), [waist + (fd - fw) / 2, 0, -fh / 2]), n, Math.PI / n);
  const [cw, cm, ca] = c.arr("pod.clamp") as Vec3, ring = k.translate(lay(k, ringOf(k, c.p("arm.tube") + c.p("fine.edge") / 4, r + cm, 0, cw, segments, c.p("fine.edge"))), [-ca, 0, 0]);
  return [k.part(BLACK, fins, ring, turned(k, c.arr("pod.casting") as Vec2[], segments), k.translate(lay(k, k.cylinder(r, far, { segments, bevel: c.p("fine.edge") })), [-far, 0, 0]), ...both(...still), under(light.rings)), k.part("copper", ...both(copper)), k.part(left(c) ? "lamp_red" : "lamp_green", under(light.glass))];
}

/** The clamp of two blades and the spoked bell of their motor, the disc at nought. A lower rotor hangs: all of this turned over. The blades are parts of their own, each on its bolt. */
function rotor(c: Ctx): Part[] {
  const k = c.kit, bolt = c.p("rotor.bolt"), plane = c.p("rotor.plane");
  const { bell, edge } = engine(c), size = c.arr("motor.size") as number[], foot = face(c) - plane, [half, plate, under, above] = c.arr("clamp.plates") as [number, number, number, number], [nut, shaft] = c.arr("clamp.nut") as Vec2, top = c.p("whole.height") - Math.max(...(c.arr("arms.height") as Vec2)) - plane;
  const hub = [...clamp(k, { blades: (c.arr("rotor.off") as number[]).length, bolt, half, plate, under, over: above, head: c.arr("clamp.head") as Vec2, nut: [nut, top], shaft: [shaft, -foot - size[1]!], corners: c.p("clamp.corners") }), ...bell.map((m) => k.translate(m, [0, 0, foot]))], rim = k.translate(edge, [0, 0, foot]);
  return [k.part(BLACK, ...(upper(c) ? hub : hub.map((m) => over(c, m)))), k.part("bare_alu", upper(c) ? rim : over(c, rim))];
}
/** One blade from its bolt outward, x along it, the disc at nought. A lower rotor has the same blades as an upper one. */
function blade(c: Ctx): Part[] {
  const k = c.kit, reach = c.p("rotor.diameter") / 2 - c.p("rotor.bolt"), list = (key: string) => c.arr("rotor." + key) as number[], [chord, thick, behind] = ["chord", "thick", "behind"].map(list) as [number[], number[], number[]];
  // the two of one arm turn opposite ways, and so do neighbours
  const way = (left(c) === front(c)) === upper(c) ? 1 : -1, stations = list("out").map((s, i): Station => [s * reach, chord[i]!, thick[i]!, behind[i]!]);
  const { blades, tips } = propeller(k, { stations, pitch: list("pitch"), bolt: 0, off: [0], hang: c.p("rotor.hang"), tip: c.p("rotor.tip"), way, points: c.p("rotor.points") });
  return [k.part(BLACK, ...blades), k.part("blade_yellow", ...tips)];
}

const four = ["front_left", "front_right", "rear_left", "rear_right"];
export const components: GroupModule["components"] = Object.fromEntries(four.flatMap((at) => [["C_arm_" + at, arm], ["C_pod_" + at, pod], ...["upper", "lower"].flatMap((level): [string, typeof rotor][] => [[`C_rotor_${at}_${level}`, rotor], [`C_blade_${at}_${level}_1`, blade], [`C_blade_${at}_${level}_2`, blade]])]));
