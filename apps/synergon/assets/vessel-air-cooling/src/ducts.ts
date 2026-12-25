// The ways of the air outside the pit: cold ducts with their inlets, the warm duct, the stack. Sizes: params/ducts.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, polar } from "../../../generator/skin.ts";
import { HAND, type Row, WIDE, block, duct, lathe, look, wall } from "./lib/shapes.ts";
import { frame } from "./lib/frame.ts";

const rows = (c: Ctx, name: string) => c.arr(name) as unknown as Row[];
/** The two pieces of a cold duct, and the hood of its inlet with slats against the rain. */
const pieces = (c: Ctx, open: boolean) => c.kit.merge(...["ducts.lower", "ducts.upper"].map((name) => duct(rows(c, name), c.p("ducts.thick"), open)));
function inlet(c: Ctx, open: boolean) {
  const { k } = look(c), hood = rows(c, "inlet.hood"), [x0, x1, falls, t, half] = c.arr("inlet.slats") as number[], n = c.p("inlet.slat_count"), [, low, , high] = hood.at(-1)!, step = (high - low) / n;
  const slat = k.rotate(k.translate(k.box(Math.hypot(x1! - x0!, falls!), 2 * half!, t!), [0, 0, -t! / 2]), [0, 1, 0], Math.atan2(falls!, x1! - x0!));
  return k.merge(duct(hood, c.p("ducts.thick"), open), ...Array.from({ length: n }, (_, i) => k.translate(slat, [(x0! + x1!) / 2, 0, low + (i + 1 / 2) * step])));
}
/** One coat of the stack, from height to height, with a drawn break at one end. */
const coat = (c: Ctx, ri: number, ro: number, z0: number, z1: number, broken: "above" | "below") => {
  const wave = c.p("stack.wave"), swing = (a: number) => wave * Math.sin(2 * a), [half, w0, w1] = c.arr("stack.opening") as Vec3, outer = (c.arr("stack.r") as number[])[3]!;
  return c.kit.translate(wall(ri, ro, z0, z1, broken === "above" ? [{ at: 0, half: Math.asin(half / outer), z0: w0, z1: w1 }] : [], { seg: WIDE / 2, ...(broken === "above" ? { high: swing } : { low: swing }) }), [c.p("stack.x"), 0, 0]);
};

export const components: GroupModule["components"] = {
  C_cold_duct(c) { return c.kit.part("duct_steel", pieces(c, true)); },
  C_inlet(c) { return c.kit.part("duct_steel", inlet(c, true)); },
  C_other_ducts(c) {
    const { k, soft } = look(c), at = (c.arr("ducts.at") as number[]).slice(1), each = (m: ReturnType<typeof pieces>) => at.map((a) => k.rotate(m, [0, 0, 1], a)), [x0, x1, y0, y1, z0, z1] = c.arr("others.body") as number[], [b0, b1, b2, b3, b4, b5] = c.arr("bracket.plate") as number[];
    return [
      k.part("duct_steel", ...each(k.merge(pieces(c, false), inlet(c, false)))),
      k.part("damper_paint", ...each(k.merge(frame(c, false), block(k, b0!, b1!, b2!, b3!, b4!, b5!)))),
      k.part("drive_paint", ...each(block(k, x0!, x1!, y0!, y1!, z0!, z1!, soft))),
    ];
  },
  C_warm_duct(c) {
    const { k } = look(c), turn = (m: ReturnType<typeof duct>) => k.rotate(m, [0, 0, 1], TAU / 2), t = c.p("warm_duct.thick"), inside = c.p("ducts.thick");
    const all = rows(c, "warm_duct.rows");
    return [k.part("warm_steel", turn(duct(all, inside))), k.part("wool", turn(sleeve(all, inside + c.p("look.gap"), t)))];
  },
  C_stack(c) {
    const { k, gap } = look(c), [r0, r1, r2, r3] = c.arr("stack.r") as number[], [z0, floor, z1] = c.arr("stack.z") as Vec3, x = c.p("stack.x");
    return [
      k.part("warm_steel", coat(c, r0!, r1!, z0, z1, "above"), coat(c, r2!, r3!, z0, z1, "above"), k.translate(lathe(k, [[0, z0], [r0! - gap, z0], [r0! - gap, floor], [0, floor]], WIDE / 2), [x, 0, 0])),
      k.part("wool", coat(c, r1! + gap, r2! - gap, z0, z1, "above")),
    ];
  },
  C_stack_top(c) {
    const { k, gap } = look(c), [r0, r1, r2, r3] = c.arr("stack.r") as number[], [z0, z1] = c.arr("stack.upper") as Vec2, x = c.p("stack.x"), [rh, h0, h1, h2, b] = c.arr("stack.hood") as number[];
    const posts = Array.from({ length: 4 }, (_, i) => k.rotate(block(k, r1!, r2!, -b! / 2, b! / 2, z1 + gap, h0!), [0, 0, 1], (i + 1 / 2) * TAU / 4));
    return [
      k.part("warm_steel", coat(c, r0!, r1!, z0, z1, "below"), coat(c, r2!, r3!, z0, z1, "below"), k.translate(k.merge(lathe(k, [[0, h0!], [rh!, h0!], [rh!, h1!], [0, h2!]], WIDE / 2), ...posts), [x, 0, 0])),
      k.part("wool", coat(c, r1! + gap, r2! - gap, z0, z1, "below")),
    ];
  },
};

/** The insulation round a duct: from the outside of its sheet out to `t`. */
function sleeve(all: Row[], from: number, t: number) { return duct(all.map(([xo, zo, xi, zi, h]): Row => { const len = Math.hypot(xo - xi, zo - zi), f = from / len; return [xo + f * (xo - xi), zo + f * (zo - zi), xi - f * (xo - xi), zi - f * (zo - zi), h + from]; }), t - from); }
