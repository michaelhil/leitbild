// One damper with what opens and shuts it. The node stands in the direction of its duct: x outwards, the drive on the side of -y. Sizes: params/damper.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, hex, pipe } from "../../../generator/skin.ts";
import { HAND, SMALL, block, look, rod } from "./lib/shapes.ts";
import { frame } from "./lib/frame.ts";

export const components: GroupModule["components"] = {
  C_damper(c) {
    const { k } = look(c), [x0, x1, y0, y1, z0, z1] = c.arr("bracket.plate") as number[], [w0, w1, w2, w3, w4, w5] = c.arr("bracket.web") as number[];
    return k.part("damper_paint", frame(c, true), block(k, x0!, x1!, y0!, y1!, z0!, z1!), block(k, w0!, w1!, w2!, w3!, w4!, w5!));
  },
  C_damper_leaf(c) {
    const { k, e } = look(c), [half, wide] = c.arr("leaf.half") as Vec2, t = c.p("leaf.thick"), [r, y0, y1] = c.arr("leaf.axle") as Vec3, [rd, d0, d1] = c.arr("leaf.drum") as Vec3, [a0, a1, b, long] = c.arr("leaf.arm") as number[];
    // open, as it is stored: the leaf lies along the air, the arm points up
    return [k.part("leaf_paint", block(k, -half, half, -wide, wide, -t / 2, t / 2, e), block(k, -b!, b!, a0!, a1!, 0, long!, e)), k.part("clutch_steel", rod(k, r, y0, y1, 0, 0, HAND), rod(k, rd, d0, d1, 0, 0, HAND))];
  },
  C_damper_spring(c) {
    const { k } = look(c), [r, wire, y0, y1] = c.arr("spring.coil") as number[], n = c.p("spring.turns"), [x, z] = c.arr("damper.axis") as Vec2, points = n * SMALL;
    return k.part("spring_red", pipe(k, Array.from({ length: points + 1 }, (_, i): Vec3 => { const a = i / SMALL * TAU; return [x + r! * Math.cos(a), y0! + (y1! - y0!) * i / points, z + r! * Math.sin(a)]; }), wire!, 0, SMALL / 2));
  },
  C_end_switch(c) {
    const { k, e } = look(c), [x0, x1, y0, y1, z0, z1] = c.arr("drive.switch") as number[], [f0, f1, f2, f3, f4, f5] = c.arr("drive.switch_foot") as number[];
    return k.part("switch_paint", block(k, x0!, x1!, y0!, y1!, z0!, z1!, e), block(k, f0!, f1!, f2!, f3!, f4!, f5!));
  },
  C_drive_clutch(c) {
    const { k } = look(c), [r, y0, y1] = c.arr("drive.clutch") as Vec3, [x, z] = c.arr("damper.axis") as Vec2;
    return k.part("clutch_steel", rod(k, r, y0, y1, x, z, HAND));
  },
  C_damper_drive(c) {
    const { k, soft } = look(c), [x0, x1, y0, y1, z0, z1] = c.arr("drive.box") as number[], [rm, m0, m1] = c.arr("drive.motor") as Vec3, [rs, s0, s1] = c.arr("drive.stub") as Vec3, [rc, c0, c1] = c.arr("drive.crank") as Vec3, [x, z] = c.arr("damper.axis") as Vec2;
    return [k.part("drive_paint", block(k, x0!, x1!, y0!, y1!, z0!, z1!, soft), k.translate(k.cylinder(rm, m1 - m0, { segments: HAND, bevel: soft / 2 }), [(x0! + x1!) / 2, (y0! + y1!) / 2, m0])), k.part("clutch_steel", rod(k, rs, s0, s1, x, z), rod(k, rc, c0, c1, x, z))];
  },
  C_drive_bolts(c) {
    const { k, gap } = look(c), [x0, x1, y0, y1, flats, high] = c.arr("drive.bolts") as number[], under = (c.arr("bracket.plate") as number[])[4]! - high! - gap;
    return k.part("fastener", ...[x0!, x1!].flatMap((x) => [y0!, y1!].map((y) => k.translate(hex(k, flats!, high!), [x, y, under]))));
  },
  C_drive_plug(c) {
    const { k } = look(c), [x, y0, y1, z, r] = c.arr("drive.plug") as number[];
    return k.part("plug_dark", rod(k, r!, y0!, y1!, x!, z!, HAND));
  },
};
