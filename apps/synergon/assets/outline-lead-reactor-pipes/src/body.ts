// Steam, feedwater and the two relief pipes in the reactor building of LFR-01 as paths. Numbers: params/body.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { pipe } from "../../../generator/pipes.ts";

/** A ring round the vessel, a branch over the head of each steam generator to it, and the way from the ring out of the house. */
function circuit(c: Ctx, name: "steam" | "feed", r: number, z: number) {
  const k = c.kit, [big, small] = c.arr("body." + name) as Vec2, n = c.p("body.heads"), way = c.arr(`body.${name}_way`) as unknown as Vec3[], y = way[0]![1];
  const ring = k.tubePath(Array.from({ length: 49 }, (_, i): Vec3 => { const a = (i / 48) * 2 * Math.PI; return [r * Math.cos(a), r * Math.sin(a), z]; }), big * 0.7, { segments: 12 }), branch = pipe(k, c.arr(`body.${name}_branch`) as unknown as Vec3[], small, 3 * small, 10);
  return [ring, ...Array.from({ length: n }, (_, i) => k.rotate(branch, [0, 0, 1], (i / n) * 2 * Math.PI)), pipe(k, [[Math.sqrt(r * r - y * y), y, z], ...way], big)];
}
export const components: GroupModule["components"] = {
  C_steam: (c) => { const [r, z] = c.arr("body.ring") as number[]; return c.kit.part("steam", circuit(c, "steam", r!, z!)); },
  C_feedwater: (c) => { const [, , r, z] = c.arr("body.ring") as number[]; return c.kit.part("feedwater", circuit(c, "feed", r!, z!)); },
  C_relief: (c) => c.kit.part("relief_paint", ["first", "second"].map((name) => pipe(c.kit, c.arr(`body.relief_${name}`) as unknown as Vec3[], c.p("body.relief")))),
};
