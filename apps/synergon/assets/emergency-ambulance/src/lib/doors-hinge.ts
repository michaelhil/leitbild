// The hinges of the rear doors: two a side on one upright axis beside the leaf's edge. On the leaf a short strap with the middle knuckle;
// on the body an arm that tapers round the corner and holds the pin above and below it. That half stands still, so it is part of the body.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { ribbon, type Surface } from "../../../../generator/panels.ts";
import type { Vec2 } from "../../../../generator/math.ts";
import { rearHole, type BodySkin } from "./body-skin.ts";
import { reach } from "./doors-sheet.ts";

type Has = Pick<Ctx, "p" | "arr" | "kit">;
const plan: Surface = (x, y, z) => [x, y, z];
/** The left hinges' axis in x and y. */
export const axis = (c: Has): Vec2 => { const [x, y] = c.arr("rear_door.hinge") as Vec2; return [c.p("body.rear_end") + x, y]; };

/** The moving half on the left leaf, in the vehicle's frame with the door shut: the strap from inside the leaf's sheet to the pin; the knuckle. */
export function straps(c: Has, skin: BodySkin): { strap: Mesh[]; knuckle: Mesh[] } {
  const k = c.kit, [px, py] = axis(c), [r, tall] = c.arr("rear_door.knuckle") as Vec2, [thick, into] = c.arr("rear_door.strap") as Vec2, strap: Mesh[] = [], knuckle: Mesh[] = [];
  for (const z of c.arr("rear_door.hinge_z") as number[]) {
    const on = skin.back(reach(rearHole(c), z)[1] - into, z, -thick);
    strap.push(ribbon([[on[0], on[1]], [px, py]], thick, plan, z - tall / 2, z + tall / 2));
    knuckle.push(k.translate(k.cylinder(r, tall, { segments: c.p("rear_door.knuckle_faces") }), [px, py, z - tall / 2]));
  }
  return { strap, knuckle };
}

/** The standing half, left and right, in the vehicle's frame. */
export function fixedHinges(c: Has, skin: BodySkin): Mesh[] {
  const k = c.kit, [px, py] = axis(c), [r, tall, lug, gap] = c.arr("rear_door.knuckle") as number[], [long, thin, free] = c.arr("rear_door.arm") as number[], n = c.p("rear_door.arm_steps");
  const left = (c.arr("rear_door.hinge_z") as number[]).flatMap((z) => {
    /** The arm between two heights as a drawing in x and y: from the pin, or from `off` it, to the corner and back along the skin. */
    const arm = (z0: number, z1: number, off: number, broken: { bevelTop?: number; bevelBottom?: number } = {}): Mesh => {
      const mid = (z0 + z1) / 2, at = (y: number, d: number): Vec2 => { const p = skin.back(y, mid, d); return [p[0], p[1]]; }, end = Math.min(py + r! + long!, skin.half(skin.axle / 2, mid) - r!), far = at(end, thin!), start = py + (off && Math.hypot(at(py, 0)[0] - px) < off ? off : r!);
      const t = off / Math.hypot(far[0] - px, far[1] - py), tip: Vec2[] = off ? [[px - r! + (far[0] - px + r!) * t, py + (far[1] - py) * t]] : [[px, py - r!], [px - r!, py]];
      return k.translate(k.extrude([...tip, far, ...Array.from({ length: n + 1 }, (_, i) => at(end + ((start - end) * i) / n, -thin!))], z1 - z0, broken), [0, 0, z0]);
    };
    const low = z - tall! / 2 - gap!, high = z + tall! / 2 + gap!, b = thin! / 2, knuckle = (from: number) => k.translate(k.cylinder(r!, lug!, { segments: c.p("rear_door.knuckle_faces") }), [px, py, from]);
    return [knuckle(low - lug!), arm(low - lug!, low, 0, { bevelBottom: b }), arm(low, high, free!), arm(high, high + lug!, 0, { bevelTop: b }), knuckle(high)];
  });
  return [...left, ...left.map(k.mirrorY)];
}
