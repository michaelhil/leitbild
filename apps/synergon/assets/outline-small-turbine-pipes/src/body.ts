// The pipes round one turbine set of LFR-01 as paths. Numbers: params/body.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec3 } from "../../../generator/math.ts";
import { pipe } from "../../../generator/pipes.ts";

const way = (c: Ctx, name: string) => c.arr("body." + name) as unknown as Vec3[], radius = (c: Ctx, i: number) => c.arr("body.radius")[i]!;
export const components: GroupModule["components"] = {
  C_steam: (c) => c.kit.part("steam", [pipe(c.kit, way(c, "steam"), radius(c, 0)), pipe(c.kit, way(c, "heating"), c.arr("body.small")[0]!)]),
  C_condensate: (c) => c.kit.part("condensate", [pipe(c.kit, way(c, "condensate"), radius(c, 1)), pipe(c.kit, way(c, "drain"), c.arr("body.small")[1]!)]),
  C_feedwater: (c) => {
    const k = c.kit, r = radius(c, 2), xs = c.arr("body.pumps"), [a, b, y, end, z, tank, press] = c.arr("body.pump") as [number, number, number, number, number, number, number], first = way(c, "pressure")[0]![0];
    const branch = (x: number, to: number): Vec3[] => [[x, y, end], [x, y, z], [x, to, z]];
    return k.part("feedwater", pipe(k, way(c, "suction"), r), pipe(k, [[xs[0]! + a, tank, z], [xs.at(-1)! + a, tank, z]], r), pipe(k, [[first, press, z], [xs.at(-1)! + b, press, z]], r),
      ...xs.flatMap((x: number) => [pipe(k, branch(x + a, tank), r * 0.8), pipe(k, branch(x + b, press), r * 0.8)]), pipe(k, way(c, "pressure"), r), pipe(k, way(c, "heaters"), r), pipe(k, way(c, "back"), r));
  },
  C_seawater: (c) => { const k = c.kit, [x, north, south, z] = c.arr("body.sea") as [number, number, number, number]; return k.part("seawater", ...[-1, 1].map((s) => pipe(k, [[s * x, north, z], [s * x, south, z]], radius(c, 3), 0, 24))); },
};
