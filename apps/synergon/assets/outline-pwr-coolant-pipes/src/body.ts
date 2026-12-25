// The main coolant pipes of LD-01 in outline: from the reactor vessel one hot pipe to each steam generator, from each pump one cold pipe back. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
export const components: GroupModule["components"] = {
  C_hot: (c) => { const k = c.kit, [r, x0, x1, x2] = c.arr("body.hot") as [number, number, number, number], up = c.p("body.rise"); return k.part("warm", ...[-1, 1].map((s) => k.tubePath([[s * x0, 0, 0], [s * x1, 0, 0], [s * (x1 + (x2 - x1) * 0.55), 0, up * 0.25], [s * (x1 + (x2 - x1) * 0.9), 0, up * 0.65], [s * x2, 0, up]], r, { segments: 24 }))); },
  C_cold: (c) => { const k = c.kit, [r, z, y] = c.arr("body.cold") as Vec3, [x, at] = c.arr("body.pump") as Vec2; return k.part("steel", ...[-1, 1].flatMap((s) => [-1, 1].map((q) => k.tubePath([[s * x, q * y, z], [s * (at + 1.6), q * (y + 0.35), z], [s * (at + 0.6), q * (at + 0.4), z], [s * at * 0.9, q * at * 0.9, z]], r, { segments: 20 })))); },
};
