// A guard booth on a kerbed island, with a lane barrier. The lane runs along x through the origin; island and booth stand on +y, the arm reaches over the lane to -y.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec3 } from "../../../generator/math.ts";

const block = (c: Ctx, [x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3, bevel = 0): Mesh => c.kit.translate(c.kit.box(x1 - x0, y1 - y0, z1 - z0, { bevel }), [(x0 + x1) / 2, (y0 + y1) / 2, z0]);
/** The booth's middle and half sizes, its floor and its roof. */
function booth(c: Ctx) { const [long, wide, high] = c.arr("booth.size") as Vec3, [x, back] = c.arr("booth.at") as number[], kerb = (c.arr("island.size") as number[])[2]!, y = c.p("lane.width") / 2 + back! + wide / 2; return { x: x!, y, hx: long / 2, hy: wide / 2, z0: kerb, z1: kerb + high }; }

export const components: GroupModule["components"] = {
  C_island: (c) => {
    const { kit } = c, [long, wide, high] = c.arr("island.size") as Vec3, y0 = c.p("lane.width") / 2;
    return kit.part("kerb_concrete", kit.translate(kit.roundedBox(long, wide, high, c.p("island.corner"), { bevelTop: c.p("island.edge"), segments: c.p("fine.round") }), [0, y0 + wide / 2, 0]));
  },
  // the walls up to the sills, posts at the corners and a band under the roof: between them the windows
  C_booth: (c) => {
    const { kit } = c, { x, y, hx, hy, z0, z1 } = booth(c), sill = z0 + c.p("booth.sill"), head = z1 - c.p("booth.band"), p = c.p("booth.post"), e = c.p("booth.edge"), t = c.p("booth.wall"), out: Mesh[] = [];
    for (const [a, b] of [[z0, sill], [head, z1]] as const) out.push(block(c, [x - hx, y - hy, a], [x + hx, y - hy + t, b], e), block(c, [x - hx, y + hy - t, a], [x + hx, y + hy, b], e), block(c, [x - hx, y - hy + t, a], [x - hx + t, y + hy - t, b], e), block(c, [x + hx - t, y - hy + t, a], [x + hx, y + hy - t, b], e));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) out.push(kit.translate(kit.box(p, p, head - sill, { bevel: e }), [x + sx * (hx - p / 2), y + sy * (hy - p / 2), sill]));
    // the door, shut, in the wall away from the lane
    const [dw, dh, out1] = c.arr("booth.door") as Vec3; out.push(block(c, [x - dw / 2, y + hy - t, z0], [x + dw / 2, y + hy + out1, z0 + dh], e));
    return kit.part("wall_light", ...out);
  },
  C_windows: (c) => {
    const { kit } = c, { x, y, hx, hy, z0, z1 } = booth(c), sill = z0 + c.p("booth.sill"), head = z1 - c.p("booth.band"), p = c.p("booth.post"), t = c.p("booth.glass"), d = c.p("booth.wall") / 2, out: Mesh[] = [];
    const [dw] = c.arr("booth.door") as Vec3, beside = hx - p - dw / 2;
    out.push(kit.translate(kit.box(2 * (hx - p), t, head - sill), [x, y - hy + d, sill]));
    for (const s of [-1, 1]) out.push(kit.translate(kit.box(beside, t, head - sill), [x + s * (dw + beside) / 2, y + hy - d, sill]), kit.translate(kit.box(t, 2 * (hy - p), head - sill), [x + s * (hx - d), y, sill]));
    return kit.part("window_dark", ...out);
  },
  C_roof: (c) => { const { kit } = c, { x, y, hx, hy, z1 } = booth(c), [over, high] = c.arr("booth.roof") as number[]; return kit.part("roof_dark", kit.translate(kit.box(2 * (hx + over!), 2 * (hy + over!), high!, { bevel: c.p("booth.edge") }), [x, y, z1])); },
  C_barrier: (c) => {
    const { kit } = c, [long, wide, high] = c.arr("barrier.housing") as Vec3, kerb = (c.arr("island.size") as number[])[2]!, y = c.p("lane.width") / 2 + c.p("barrier.back");
    return kit.part("barrier_grey", kit.translate(kit.box(long, wide, high, { bevel: c.p("booth.edge") }), [-c.p("barrier.beside"), y + wide / 2, kerb]));
  },
  // drawn in the frame of its joint: the pivot at nought, the arm level towards -y
  C_arm: (c) => {
    const { kit } = c, long = c.p("barrier.arm"), [deep, tall] = c.arr("barrier.arm_section") as number[], n = c.p("barrier.stripes"), piece = long / n;
    const bands = (odd: number) => Array.from({ length: n }, (_, i) => i).filter((i) => i % 2 === odd).map((i) => block(c, [-deep! / 2, -(i + 1) * piece, -tall! / 2], [deep! / 2, -i * piece, tall! / 2]));
    const [half, reach] = c.arr("barrier.shaft") as number[], shaft = block(c, [-reach!, -half!, -half!], [-deep! / 2, half!, half!]);
    return [kit.part("arm_white", shaft, ...bands(0)), kit.part("arm_red", ...bands(1))];
  },
};
