// Oxygen: the two large cylinders in their cupboard by the rear doors, what is screwed on them, the outlets over the patient, and the
// small cylinder that goes along. A cylinder's own frame stands on its axis, at its foot; everything that is read looks to the rear.
import type { Ctx } from "../../../../generator/assemble.ts";
import { box, cylinder, extrude, merge, place, rotate, type Mesh, type Part } from "../../../../generator/kit.ts";
import { arcBlock } from "../../../../generator/lattice.ts";
import type { Vec3 } from "../../../../generator/math.ts";
import { hex, rounded, type Corner } from "../../../../generator/skin.ts";
import { curve, face, gauge, hose, key, knob, oval, plate, range, sizes, socket, turned, vec } from "./devices-parts.ts";

/** Pieces of one thing by what they are made of. */
type Pieces = { white: Mesh[]; steel: Mesh[] };
const join = (...all: Pieces[]): Pieces => ({ white: all.flatMap((p) => p.white), steel: all.flatMap((p) => p.steel) });
const moved = (p: Pieces, at: Vec3): Pieces => ({ white: p.white.map((m) => place(m, at)), steel: p.steel.map((m) => place(m, at)) });
const made = (c: Ctx, p: Pieces): Part[] => [...(p.white.length ? [c.kit.part("gas_white", p.white)] : []), c.kit.part("tube_steel", p.steel)];
/** What stands on z = 0, turned to look to the rear; its y stays up. */
const rearward = (m: Mesh, at: Vec3) => place(m, at, [Math.PI / 2, 0, -Math.PI / 2]);

/** A cylinder with its valve and hand wheel. */
function cylinderOf(c: Ctx): Pieces {
  const { a, l } = sizes(c, "oxygen"), [sides, few] = a("sides"), [x, z] = a("joint"), [wheel, wz] = [a("wheel"), a("wheel_at")[0]!], [or, ol] = a("outlet");
  return { white: [turned(rounded(l("body") as Corner[], false, 0), sides!)], steel: [turned(l("valve"), few!), place(knob(wheel), [0, 0, wz]), rearward(cylinder(or!, ol!, { segments: few }), [ol! - x!, 0, z!])] };
}
/** What is screwed to the valve, from the joint to the rear: nut, pressure regulator, gauge, and the hose up to the changeover valve. */
function regulatorOf(c: Ctx): Pieces {
  const { n, a, l } = sizes(c, "oxygen"), few = a("sides")[1]!, [nw, nl] = a("nut"), { rim, dial } = gauge(a("gauge")), [gx] = a("gauge_at"), [hr, hn] = a("hose"), [cr, cl] = a("coupling"), path = curve(l("hose_path").map(vec), n("hose_bend"));
  const body = l("regulator"), [bx, , bz] = path[0]!, cone = turned(l("nipple"), few);
  return { white: [], steel: [rearward(dial, [-gx!, 0, 0]), hose(path, hr!, hn!), rearward(hex(c.kit, nw!, nl!), [0, 0, 0]), rearward(turned(body, few), [0, 0, 0]), rearward(rim, [-gx!, 0, 0]), place(cone, [bx!, 0, bz! - a("nipple_sunk")[0]!]), rearward(cylinder(cr!, cl!, { segments: few, bevel: cr! / 6 }), path.at(-1)!)] };
}
/** One half of each of a cylinder's clamps: the one on the rail, or (s = -1) the one that comes off, with its buckle to the rear. */
function clampHalves(c: Ctx, s: 1 | -1): Mesh[] {
  const { a } = sizes(c, "oxygen"), [r, t, h, ear, gap, n] = a("clamp"), turn = s > 0 ? -Math.PI / 2 : Math.PI / 2;
  const open = gap! / r!, half = merge(arcBlock(r!, r! + t!, 0, h!, turn + open, turn + Math.PI - open, n!), [-1, 1].map((q) => place(box(t!, ear! - r!, h!), [s * (gap! + t! / 2), q * (r! + ear!) / 2, 0])));
  const [bw, bh, bt, tongue] = a("buckle"), out = -r! - t!, buckle = [rearward(key(bw!, bh!, bt!), [out, 0, h! / 2]), rearward(key(tongue!, bh! / 2, bt! / 2), [out - bt!, 0, h! / 2])];
  return a("clamp_at").map((z) => place(merge(half, s < 0 ? buckle : []), [0, 0, z]));
}
const aside = (c: Ctx) => c.p("oxygen.apart");
const joint = (c: Ctx): Vec3 => { const [x, z] = c.arr("oxygen.joint") as number[]; return [-x!, 0, z!]; };

export const oxygenCylinder = (c: Ctx): Part[] => made(c, join(cylinderOf(c), { white: [], steel: clampHalves(c, -1) }));
export const oxygenRegulator = (c: Ctx): Part[] => made(c, regulatorOf(c));
/** What stays: the second cylinder with all that is on it, the rails with the clamps' other halves, the changeover valve. */
export function oxygenSupply(c: Ctx): Part[] {
  const { n, a, l } = sizes(c, "oxygen"), few = a("sides")[1]!, [rw, rt, rx, rz] = a("rail"), y = aside(c), second = moved(join(cylinderOf(c), moved(regulatorOf(c), joint(c)), { white: [], steel: clampHalves(c, -1) }), [0, y, 0]);
  const rails = [-y, y].flatMap((q) => [place(box(rt!, rw!, rz!), [rx!, q, 0]), ...a("clamp_at").map((z) => { const r = a("clamp")[0]!, x1 = rx! - rt! / 2; return place(box(x1 - r, rw!, a("clamp")[2]!), [(r + x1) / 2, q, z]); }), ...clampHalves(c, 1).map((m) => place(m, [0, q, 0]))]);
  // the changeover valve: a block on a plate across the rails, an inlet behind each hose, a lever between two gauges, the pipe to the outlets
  const [vx, vz, vw, vd, vh] = a("changeover"), back = rx! - rt! / 2, end = joint(c), hoseEnd = l("hose_path").at(-1)!, inlet = end[0] + hoseEnd[0]!, block = place(box(vd!, vw!, vh!, { bevel: vd! / 8 }), [vx!, 0, vz!]), board = place(box(a("board")[0]!, vw!, a("board")[1]!), [back - a("board")[0]! / 2, 0, vz! - a("board")[2]!]);
  const inlets = [-y, y].map((q) => rearward(cylinder(a("coupling")[0]!, vx! - inlet, { segments: few }), [vx!, q, end[2] + hoseEnd[2]!])), { rim, dial } = gauge(a("gauge")), front = vx! - vd! / 2, [gy, gz] = a("gauges_at"), dials = [-gy!, gy!].map((q): Vec3 => [front, q, vz! + gz!]);
  const [lr, ll, lw, lt, slant] = a("lever"), hub = rearward(cylinder(lr!, lt! * 2, { segments: few, bevel: lt! / 4 }), [front, 0, vz! + vh! / 2]), lever = rearward(place(box(lw!, ll!, lt!, { bevel: lt! / 4 }), [0, 0, lt!], [0, 0, slant!]), [front, 0, vz! + vh! / 2]);
  const pipe = hose(curve(l("outlet_pipe").map(vec), n("hose_bend")), a("hose")[0]!, a("hose")[1]!);
  return made(c, join(second, { white: dials.map((p) => rearward(dial, p)), steel: [...rails, block, board, ...inlets, ...dials.map((p) => rearward(rim, p)), hub, lever, pipe] }));
}

/** The outlets on the front of the upper cabinets: one small plate a thing, side by side on a strip. */
export function oxygenPanel(c: Ctx): Part[] {
  const { n, a } = sizes(c, "outlets"), k = c.kit, on = face(n("wall"), 0), [pitch, w, h, z, corner, t, strip] = a("plates"), at = (i: number) => (i - 2) * pitch!, base = strip! + t!;
  const plates = range(5).map((i) => plate(on, [at(i) - w! / 2, z!, at(i) + w! / 2, z! + h!, corner!, t!], strip!)), rail = on.put(box(4 * pitch! + w! / 2, h! / 2, strip!), 0, z! + h! / 2), mid = z! + h! / 2;
  const { rim, dial } = gauge(a("gauge")), { core, ring } = socket(a("socket"), a("ring")), both = (m: Mesh) => [1, 2].map((i) => on.put(m, at(i), mid, base)), [bh, bw, bt] = a("flow_block"), [fr, f0, f1, fy, fn] = a("flow_tube"), [lr, ll, lw, lt, slant] = a("lever");
  // on the fourth plate a flow meter is plugged in: a block, a clear tube with its scale, a knob underneath
  const tube = place(cylinder(fr!, f1! - f0!, { segments: fn }), on.at(at(3), f0!, fy!)), caps = [f0!, f1!].map((q) => place(cylinder(fr! * bt!, bh!, { segments: fn }), on.at(at(3), q - bh! / 2, fy!))), neck = on.put(cylinder(bw! / 2, fy! - base, { segments: fn }), at(3), f0!, base), ball = place(cylinder(fr! + a("flow_ball")[0]!, a("flow_ball")[1]!, { segments: fn }), on.at(at(3), a("flow_ball")[2]!, fy!)), tap = place(rotate(knob(a("flow_knob")), [1, 0, 0], Math.PI), on.at(at(3), f0! - bh! / 2, fy!));
  return [
    k.part("case_light", merge(plates, rail, on.put(dial, at(0), mid, base), both(core), tube)),
    k.part("metal_dark", merge(on.put(rim, at(0), mid, base), both(ring), caps, neck, ball, tap, on.put(cylinder(lr!, 2 * lt!, { segments: fn, bevel: lt! / 4 }), at(4), mid, base), on.put(place(box(lw!, ll!, lt!, { bevel: lt! / 4 }), [0, 0, lt!], [0, 0, slant!]), at(4), mid, base))),
  ];
}

/** The small cylinder: foot ring, two cheeks with the carrying grip over valve and regulator, and the holder on the floor with its strap. */
export function portableOxygen(c: Ctx): Part[] {
  const { a, l } = sizes(c, "portable"), k = c.kit, [sides, few] = a("sides"), bottle = turned(rounded(l("body") as Corner[], false, 0), sides!), rings = ["foot", "ring_up", "strap"].map((key) => turned(l(key), sides!));
  const { rim, dial } = gauge(a("gauge")), read = vec(a("gauge_at")), [tx, ty, tz, t0] = a("block"), { core, ring } = socket(a("socket"), a("ring")), out = vec(a("socket_at")), [far, t] = a("cheek_place"), cheeks = [far!, t! - far!].map((y) => place(extrude(rounded(l("cheek") as Corner[]), t!, { bevel: t! / 4 }), [0, y, 0], [Math.PI / 2, 0, 0]));
  const [gw, gt, gz] = a("grip"), grip = place(extrude(oval(gw!, gt!, 3), 2 * far! - t!), [0, far! - t! / 2, gz!], [Math.PI / 2, 0, 0]), [bw, bh, bt, tongue] = a("buckle"), at = vec(a("buckle_at")), [pw, pl, pt, floor] = a("floor_plate"), [uw, ut, uh, ux] = a("post");
  const holder = [place(box(pl!, pw!, pt!, { bevel: pt! / 4 }), [0, 0, floor!]), place(box(ut!, uw!, uh!, { bevel: ut! / 4 }), [ux!, 0, floor!]), rearward(key(bw!, bh!, bt!), at), rearward(key(tongue!, bh! / 2, bt! / 2), [at[0] - bt!, at[1], at[2]])];
  return [
    k.part("gas_white", merge(bottle, turned(l("valve"), few!), place(box(tx!, ty!, tz!, { bevel: tz! / 8 }), [0, 0, t0!]), rearward(dial, read), rearward(knob(a("dial")), vec(a("dial_at"))), rearward(core, out))),
    k.part("bag_dark", merge(rings, cheeks, grip, holder, rearward(rim, read), rearward(ring, out))),
  ];
}
