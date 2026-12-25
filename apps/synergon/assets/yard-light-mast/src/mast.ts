// A high mast: a tapered shaft of many sides on a plinth, and a ring at its head with floodlights that look down and outwards.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec3 } from "../../../generator/math.ts";

const TURN = 2 * Math.PI;
/** Each floodlight's place round the ring. */
const round = (c: Ctx, make: () => Mesh): Mesh[] => { const n = c.p("head.lights"); return Array.from({ length: n }, (_, i) => c.kit.rotate(make(), [0, 0, 1], (i * TURN) / n)); };
/** A thing drawn at the origin, looking along x, tipped down and put on the ring. */
const hung = (c: Ctx, m: Mesh): Mesh => c.kit.translate(c.kit.rotate(m, [0, 1, 0], c.p("head.tip")), [c.p("head.ring") / 2 + c.p("head.arm"), 0, c.p("mast.height") - c.p("head.below")]);

export const components: GroupModule["components"] = {
  C_shaft: (c) => {
    const { kit } = c, [foot, top] = c.arr("mast.shaft") as number[], high = c.p("mast.height"), [wide, plinth] = c.arr("mast.plinth") as number[], [flange, thick] = c.arr("mast.flange") as number[], n = c.p("fine.sides");
    return [kit.part("galvanised", kit.translate(kit.cylinder(foot! / 2, high - plinth!, { segments: n, radiusTop: top! / 2, bevel: 0 }), [0, 0, plinth!]), kit.translate(kit.cylinder(flange! / 2, thick!, { segments: n }), [0, 0, plinth!])), kit.part("plinth_concrete", kit.box(wide!, wide!, plinth!, { bevel: c.p("mast.edge") }))];
  },
  C_head_ring: (c) => {
    const { kit } = c, r = c.p("head.ring") / 2, t = c.p("head.tube"), n = c.p("fine.ring"), z = c.p("mast.height") - c.p("head.below"), [foot, top] = c.arr("mast.shaft") as number[], hub = (top! + ((foot! - top!) * (c.p("head.below") + t)) / c.p("mast.height")) / 2;
    const ring = kit.loft(Array.from({ length: n + 1 }, (_, i) => { const a = (i * TURN) / n, u = [Math.cos(a), Math.sin(a)]; return ([[r - t, -t], [r + t, -t], [r + t, t], [r - t, t]] as const).map(([q, h]): Vec3 => [q * u[0]!, q * u[1]!, z + h]); }), { capStart: false, capEnd: false });
    const spoke = () => kit.translate(kit.box(r - hub, 2 * t, 2 * t), [(r + hub) / 2, 0, z - t]);
    return kit.part("galvanised", ring, ...round(c, spoke));
  },
  C_floodlights: (c) => { const { kit } = c, [deep, wide, high] = c.arr("head.light") as Vec3, r = c.p("head.ring") / 2 + c.p("head.tube"), t = c.p("head.tube"), long = c.p("head.arm") - t, z = c.p("mast.height") - c.p("head.below"), arm = () => kit.translate(kit.box(long, 2 * t, 2 * t), [r + long / 2, 0, z - t]);
    return kit.part("housing_dark", ...round(c, arm), ...round(c, () => hung(c, kit.translate(kit.box(deep, wide, high, { bevel: c.p("head.edge") }), [0, 0, -high / 2])))); },
  C_flood: (c) => { const { kit } = c, [deep, wide, high] = c.arr("head.light") as Vec3, [t, rim] = c.arr("head.glass") as number[]; return kit.part("lamp_glass", ...round(c, () => hung(c, kit.translate(kit.box(t!, wide - 2 * rim!, high - 2 * rim!), [deep / 2 + t! / 2, 0, rim! - high / 2])))); },
};
