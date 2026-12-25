// A round tank of LD-01 in outline: water under gas pressure that pours into the reactor when its pressure falls. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
export const components: GroupModule["components"] = {
  C_sphere: (c) => { const k = c.kit, [r, z] = c.arr("body.sphere") as Vec2; return k.part("steel", k.translate(k.sphere(r, { segments: 36 }), [0, 0, z])); },
  C_legs: (c) => { const k = c.kit, [r, at, high] = c.arr("body.leg") as Vec3; return k.part("dark", ...[0, 1, 2, 3].map((i) => k.translate(k.cylinder(r, high, { segments: 12 }), [at * Math.cos(i * Math.PI / 2), at * Math.sin(i * Math.PI / 2), 0]))); },
};
