// The pressurizer of LD-01 in outline: steam over water that holds the pressure of the whole circuit. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
export const components: GroupModule["components"] = {
  C_shell: (c) => { const k = c.kit, [r, z, high] = c.arr("body.shell") as Vec3, n = 8, d = r * 0.8, end = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = i / n * Math.PI / 2; return [r * Math.sin(a), d - d * Math.cos(a)]; }); return k.part("lagging", k.revolve([...end.map(([x, u]): Vec2 => [x, z + u]), ...end.map(([x, u]): Vec2 => [x, z + high - u]).reverse()], { segments: 36 })); },
  C_columns: (c) => { const k = c.kit, [half, at, high] = c.arr("body.column") as Vec3; return k.part("dark", ...[0, 1, 2, 3].map((i) => k.translate(k.box(2 * half, 2 * half, high), [at * Math.cos((i + 0.5) * Math.PI / 2), at * Math.sin((i + 0.5) * Math.PI / 2), 0]))); },
};
