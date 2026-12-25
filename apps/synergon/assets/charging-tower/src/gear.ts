// The gear inside: a lattice mast at the back, the carriage that hangs on it, and the arm with its plug, which slides out of the carriage in two lengths.
// The arm's two lengths are told from the arm's own middle, at the height the arm stands.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { bends } from "../../../generator/skin.ts";
import { block, blocks, pairs, post, rail } from "./lib/plain.ts";

/** A square tube of the arm, its middle on the arm's line: [half its width, from, to]. The next length slides in it, so it is drawn hollow. */
const tube = (c: Ctx, key: string, z = 0) => {
  const [h, a, b] = c.arr(key) as Vec3, t = c.p("arm.wall"), i = h - t;
  return [-1, 1].flatMap((s) => [block(c.kit, [a, b, s > 0 ? i : -h, s > 0 ? h : -i, z - h, z + h]), block(c.kit, [a, b, -i, i, s > 0 ? z + i : z - h, s > 0 ? z + h : z - i])]);
};

export const components: GroupModule["components"] = {
  C_mast(c) {
    const k = c.kit, [x0, x1] = c.arr("mast.span") as Vec2, [y, w] = c.arr("mast.uprights") as Vec2, levels = c.arr("mast.levels") as number[], [t, dr] = c.arr("mast.bars") as Vec2, n = c.p("arm.corners"), x = (x0 + x1) / 2;
    const uprights = [-1, 1].map((s) => block(k, [x0, x1, s * y - w / 2, s * y + w / 2, levels[0]!, levels.at(-1)!]));
    const across = levels.map((z) => block(k, [x - t / 2, x + t / 2, w / 2 - y, y - w / 2, z === levels[0] ? z : z - t, z === levels[0] ? z + t : z]));
    const slant = pairs(levels).map(([a, b], i) => { const s = i % 2 ? 1 : -1; return k.tubePath([[x, s * (y - w / 2), a + t], [x, -s * (y - w / 2), b - t]], dr, { segments: n }); });
    return k.part("zinc_grey", ...uprights, ...across, ...slant, ...blocks(c, "mast.head"));
  },
  C_carriage(c) {
    const k = c.kit, high = c.p("arm.high"), n = c.p("arm.corners"), [cr, cy, top] = c.arr("carriage.chain") as Vec3, [wr, ww, wx, wy, wz] = c.arr("carriage.wheels") as number[], up = blocks(c, "carriage.frame", c.p("arm.bevel")).map((m) => k.translate(m, [0, 0, high]));
    const wheels = [-1, 1].flatMap((s) => [-1, 1].map((v) => k.translate(k.rotate(k.cylinder(wr!, ww!, { segments: n }), [1, 0, 0], -Math.PI / 2), [wx!, s * wy! - ww! / 2, high + v * wz!])));
    return [k.part("machine_grey", ...up, ...tube(c, "arm.outer", high)), k.part("rubber_black", ...wheels, ...[-1, 1].map((s) => post(k, [wx!, s * cy], cr, high + wz!, top, n)))];
  },
  C_arm_middle(c) { return c.kit.part("zinc_grey", ...tube(c, "arm.middle")); },
  C_arm(c) { const [h, a, b] = c.arr("arm.inner") as Vec3; return c.kit.part("rod_bright", block(c.kit, [a, b, -h, h, -h, h], c.p("arm.bevel"))); },
  C_plug(c) {
    const k = c.kit, n = c.p("arm.corners"), [r, from, to] = c.arr("plug.pins") as Vec3, horns = c.arr("plug.horn") as Vec2[], [hy, ht] = c.arr("plug.horns") as Vec2;
    const flat = (y: number) => k.translate(k.rotate(k.extrude(horns, ht), [1, 0, 0], Math.PI / 2), [0, y + ht / 2, 0]);
    return [k.part("wall_grey", ...blocks(c, "plug.body", c.p("arm.bevel"))), k.part("machine_grey", flat(-hy), flat(hy)), k.part("copper", ...(c.arr("plug.pin_at") as Vec2[]).map((at) => rail(k, at, r, from, to, n)))];
  },
  C_supply_cables(c) {
    const k = c.kit, high = c.p("arm.high"), path = c.arr("cables.path") as Vec2[], r = c.p("cables.radius"), n = c.p("arm.corners"), corners = path.map(([x, z], i): Vec2 => [x, i === path.length - 1 ? high + z : z]);
    return k.part("cable_red", ...(c.arr("cables.across") as number[]).map((y) => k.tubePath(bends(corners.map(([x, z]): Vec3 => [x, y, z]), c.p("cables.bend")), r, { segments: n })));
  },
};
