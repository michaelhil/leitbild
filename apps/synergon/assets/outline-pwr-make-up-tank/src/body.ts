// A tank of LD-01 in outline: full of cold water with boron, higher than the reactor, so that the water runs in by its own weight. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
export const components: GroupModule["components"] = {
  C_tank: (c) => { const k = c.kit, [r, z, high] = c.arr("body.tank") as Vec3, n = 9, end = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = i / n * Math.PI / 2; return [r * Math.sin(a), r - r * Math.cos(a)]; }); return k.part("steel", k.revolve([...end.map(([x, u]): Vec2 => [x, z + u]), ...end.map(([x, u]): Vec2 => [x, z + high - u]).reverse()], { segments: 40 })); },
  C_skirt: (c) => { const k = c.kit, [r, t, h] = c.arr("body.skirt") as Vec3; return k.part("dark", k.tube(r, r - t, h, { segments: 32 })); },
};
