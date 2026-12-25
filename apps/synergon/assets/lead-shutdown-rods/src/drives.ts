// The two drives on the lid. Every node stands on the axis of its rod; heights count from the top of the lid. The screw stands on the outer side: to the left in the heavy rod's
// drive, to the right in the light one's. Of what is hollow only the back half is drawn. Sizes: params/drives.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { around, hex, pierced, polar, TAU, type Corner } from "../../../generator/skin.ts";
import { arc, aside, back, bar, behind, BIG, cutEdge, HAND, halfPlate, lathe, ring, slab, SMALL, wall } from "./lib/shapes.ts";

type Side = -1 | 1;
const HEAVY: Side = -1, LIGHT: Side = 1;
/** Where the screw of a drive stands. */
const at = (c: Ctx, s: Side) => s * c.p("screw.at");

function gate(c: Ctx, s: Side): Mesh[] {
  const k = c.kit, [ri, ro, a, b, top] = c.arr("gate.ring") as number[], [x0, x1, deep, t] = c.arr("gate.bonnet") as number[], half = c.p("gate.arc"), g = c.p("look.gap");
  const outer = ro! + g, y0 = deep! - t!, shape = (from: number, z: number, high: number, points: Vec2[]) => k.translate(k.extrude(points.map(([x, y]): Vec2 => [s * x, y]), high), [0, 0, z + from]);
  // the pocket stands at the side of the screw: floor, roof, back and end
  const edge = Array.from({ length: SMALL + 1 }, (_, i): Vec2 => { const w = Math.asin(deep! / outer) * i / SMALL; return [outer * Math.cos(w), outer * Math.sin(w)]; }), deck: Vec2[] = [...edge, [x1!, deep!], [x1!, 0]], rest = Math.sqrt(outer ** 2 - y0 ** 2);
  const side: Vec2[] = [[edge.at(-1)![0], deep!], [rest, y0], [x1!, y0], [x1!, deep!]];
  const walls = s < 0 ? [0, half] : [TAU / 2 - half, TAU / 2];
  return behind(c, wall(k, ri!, ro!, 0, a!), wall(k, x0! - (ro! - x0!), ro!, a!, b!, BIG / 2, walls[0], walls[1]), wall(k, ri!, ro!, b!, top!), shape(0, a! - t!, t!, deck), shape(0, b!, t!, deck), shape(0, a!, b! - a!, side), shape(0, a!, b! - a!, [[x1! - t!, 0], [x1!, 0], [x1!, y0 - g], [x1! - t!, y0 - g]]));
}
/** The housing with its flange and its closing plate, open at the foot or with a plate there that catches the spring. */
function housing(c: Ctx, s: Side): Mesh[] {
  const k = c.kit, [ri, ro, z0, z1] = c.arr("drive.tube") as number[], [open, low, bore, floor] = c.arr("drive.foot") as number[], [t0, t1, hole] = c.arr("drive.top") as Vec3, wide = c.p("drive.width") / 2, e = c.p("look.edge"), g = c.p("look.gap");
  const lid = k.translate(pierced(k, Array.from({ length: BIG }, (_, i) => polar(ro!, i / BIG * TAU, 0).slice(0, 2) as Vec2), [Array.from({ length: SMALL }, (_, i): Vec2 => [at(c, s) + hole * Math.cos(i / SMALL * TAU), hole * Math.sin(i / SMALL * TAU)])], t1 - t0 - g, e), [0, 0, t0 + g]);
  return [lid, ...behind(c, back(k, [[open!, low!], [wide, low!], [wide, z0!], [ro!, z0!], [ro!, z1!], [ri!, z1!], [ri!, z0!], [open!, z0!]]), ...(s === LIGHT ? [halfPlate(k, open! - g, [[0, bore!]], low!, floor!)] : []))];
}
const seal = (c: Ctx, s: Side) => { const [ri, ro, z0, z1] = c.arr("drive.seal") as number[]; return aside(c.kit, at(c, s), ring(c.kit, ri!, ro!, z0!, z1!, 0, SMALL)); };
const boltHeads = (c: Ctx): Mesh[] => { const [r, flats, high] = c.arr("drive.bolts") as Vec3, n = c.p("drive.bolt_count"), z = (c.arr("drive.tube") as number[])[2]!; return Array.from({ length: n / 2 }, (_, i) => c.kit.translate(hex(c.kit, flats, high), polar(r, (i + 0.5) / n * TAU, z))); };

/** Motor, position sensor on top, and the box for the cables, which stands towards the axis of the drive. */
function motor(c: Ctx, s: Side): Part[] {
  const k = c.kit, x = at(c, s), [r, thick, z0, z1] = c.arr("motor.fins") as number[], body = c.arr("motor.body") as Vec2[], [a, b, half, b0, b1] = c.arr("motor.box") as number[], [gr, long, gz] = c.arr("motor.gland") as Vec3, inner = body[5]![0], e = c.p("look.edge");
  const fin = slab(k, [inner - 2 * e, -thick! / 2, z0!], [r!, thick! / 2, z1!]), gland = k.translate(k.rotate(k.cylinder(gr, long, { segments: SMALL, bevel: e }), [0, 1, 0], -s * TAU / 4), [-s * b!, 0, gz]);
  const box = s < 0 ? slab(k, [a!, -half!, b0!], [b!, half!, b1!], 2 * e) : slab(k, [-b!, -half!, b0!], [-a!, half!, b1!], 2 * e);
  return [k.part("motor_paint", ...aside(k, x, lathe(k, body as Corner[]), around(k, fin, c.p("motor.fin_count")))), k.part("sensor_yellow", ...aside(k, x, k.revolve(c.arr("motor.sensor") as Vec2[], { segments: HAND }))), k.part("box_paint", box, gland)];
}
/** The screw with its turns, the smooth rod on the other side, and the two rings that hold them. */
function screw(c: Ctx, s: Side): Part[] {
  const k = c.kit, x = at(c, s), [ro, ri, step, z0, z1] = c.arr("screw.size") as number[], [g, g0, g1] = c.arr("screw.guide") as Vec3, [hole, out, a, b, d, f] = c.arr("screw.yokes") as number[], gap = c.p("look.gap");
  const n = Math.floor((z1! - z0! - 2 * step!) / step!), line: Vec2[] = [[0, z0! + gap], [ro!, z0! + gap]];
  for (let i = 0; i < n; i++) { const z = z0! + step! * (i + 1); line.push([ro!, z], [ri!, z + step! / 6], [ri!, z + step! / 3], [ro!, z + step! / 2]); }
  line.push([ro!, z1!], [0, z1!]);
  // the lower ring carries both rods; the upper one lets the screw through
  return [k.part("screw_steel", ...aside(k, x, k.revolve(line, { segments: SMALL })), bar(k, g, g0 + gap, g1 - gap, [-x, 0])), k.part("frame_steel", ...behind(c, halfPlate(k, out!, [[0, hole!]], a!, b!), halfPlate(k, out!, [[0, hole!], [x, ro! + gap]], d!, f!)))];
}
/** The magnet, its back half, on a rod that hangs from an arm; the arm runs on the screw and is kept straight by the smooth rod. */
function magnet(c: Ctx, s: Side): Part[] {
  const k = c.kit, x = at(c, s), [ro, coil, core, z0, z1, z2, z3] = c.arr("magnet.pot") as number[], [r, high] = c.arr("magnet.hanger") as Vec2, [half, a0, a1] = c.arr("magnet.arm") as Vec3, [nr, nb, n0, n1] = c.arr("magnet.nut") as number[], [gr, gb, g0, g1] = c.arr("magnet.guide") as number[], g = c.p("look.gap"), e = c.p("look.edge");
  const reach = (from: number, to: number) => slab(k, [Math.min(from, to), -half, a0], [Math.max(from, to), half, a1]);
  return [k.part("soft_iron", ...behind(c, back(k, [[0, z0! + g], [core!, z0! + g], [core!, z2!], [coil!, z2!], [coil!, z0! + g], [ro!, z0! + g], [ro!, z3!], [0, z3!]])), bar(k, r, z3! - e, high + e), reach(x - Math.sign(x) * (nr! - e), -x + Math.sign(x) * (gr! - e)), ...aside(k, x, ring(k, nb!, nr!, n0!, n1!, e)), ...aside(k, -x, ring(k, gb!, gr!, g0!, g1!, e, SMALL))),
    k.part("copper", ...behind(c, wall(k, core! + g, coil! - g, z1!, z2! - g)))];
}
/** One turn of the spring, as a ring that leans a little. Where it stands, its node and its joint say. */
function turn(c: Ctx) {
  const k = c.kit, [r, R] = c.arr("spring.wire") as Vec2, tilt = Math.tan(c.p("spring.tilt")), n = BIG, m = SMALL / 2;
  const points: Vec3[] = [], rings = Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => { const a = i / n * TAU, b = j / m * TAU, q = R + r * Math.cos(b); return [q * Math.cos(a), q * Math.sin(a), r * Math.sin(b) + R * Math.sin(a) * tilt] as Vec3; }));
  const tris: number[] = []; rings.forEach((one) => points.push(...one));
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = (u: number, v: number) => (u % n) * m + v % m; tris.push(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j), p(i + 1, j + 1), p(i, j + 1)); }
  return k.part("spring_red", k.shade(points, tris, { orient: true, crease: 80 }));
}

export const components: GroupModule["components"] = {
  C_heavy_gate: (c) => c.kit.part("gate_steel", ...gate(c, HEAVY)),
  C_gate_slide(c) { const [half, deep, z0, z1] = c.arr("gate.slide") as number[], x = -c.p("gate.travel"); return c.kit.part("slide_steel", ...behind(c, slab(c.kit, [x - half!, 0, z0!], [x + half!, deep!, z1!], c.p("look.edge")))); },
  C_heavy_drive: (c) => [c.kit.part("housing_paint", ...housing(c, HEAVY)), c.kit.part("seal_ring", ...seal(c, HEAVY))],
  C_heavy_drive_bolts: (c) => c.kit.part("fastener", ...boltHeads(c)),
  C_heavy_gasket: (c) => { const [ri, ro, z0, z1] = c.arr("drive.gasket") as number[]; return c.kit.part("gasket", ...behind(c, wall(c.kit, ri!, ro!, z0!, z1!))); },
  C_heavy_motor: (c) => motor(c, HEAVY), C_heavy_screw: (c) => screw(c, HEAVY), C_heavy_magnet: (c) => magnet(c, HEAVY),
  C_light_drive(c) { const k = c.kit; return [k.part("gate_steel", ...gate(c, LIGHT)), k.part("housing_paint", ...housing(c, LIGHT)), ...motor(c, LIGHT), ...screw(c, LIGHT), k.part("fastener", ...boltHeads(c), ...seal(c, LIGHT))]; },
  C_light_magnet: (c) => magnet(c, LIGHT),
  C_pusher(c) {
    const k = c.kit, [ri, ro, r, z0, z1, z2] = c.arr("spring.pusher") as number[], x = c.p("screw.at"), clear = (c.arr("magnet.nut") as number[])[0]!, g = c.p("look.gap");
    return k.part("pusher_steel", ...behind(c, wall(k, ri!, ro!, z0!, z1! + g), k.translate(k.extrude(cutEdge(arc(r!), [[-x, clear], [0, ri!], [x, clear]]), z2! - z1!), [0, 0, z1!])));
  },
  ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`C_spring_${i + 1}`, turn])),
};
