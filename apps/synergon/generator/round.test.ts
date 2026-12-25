// Round houses, and the containment made of them: that the tower's numbers hold what the shared facts say of it.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { kit } from "./kit.ts";
import { loadParams } from "./params.ts";
import { across, dome, shell, shown, turned } from "./round.ts";
import type { Vec2 } from "./math.ts";
import { components } from "../assets/containment-building/src/tower.ts";
import type { Ctx } from "./assemble.ts";

test("half a turn of a wall fills half a ring, and its cut lies on the plane between the halves", () => {
  const section = shell([[10, 0], [10, 5]], 1), m = turned(kit, section, 0, Math.PI, 96), b = kit.bounds(m);
  expect(b.min[1]).toBeCloseTo(0, 6); expect(b.max[1]).toBeCloseTo(10, 6); expect(b.max[2] - b.min[2]).toBeCloseTo(5, 6);
  const s = kit.bounds(shown(kit, section, -1)); expect(s.min[0]).toBeCloseTo(-10, 6); expect(s.max[0]).toBeCloseTo(-9, 6); expect(s.max[1]).toBeCloseTo(0, 6);
  expect(dome(10, 5, 0)).toBe(10); expect(dome(10, 5, 5)).toBe(0); expect(across([[1, 2], [3, 4]] as Vec2[])).toEqual([[3, -4], [1, -2]]);
});
test("the containment holds the water its facts state, on the roof and inside", () => {
  const t = loadParams(join(import.meta.dir, "..", "assets", "containment-building", "params"), ["tower", "inside"]), c = { kit, p: (n: string) => t.num(n), arr: (n: string) => t.arr(n) } as unknown as Ctx;
  const volume = (id: string) => [components[id]!(c)].flat(9).filter((p) => (p as { material: string }).material === "water").reduce((sum, p) => {
    const { positions: q, indices: ix } = (p as { mesh: { positions: number[]; indices: number[] } }).mesh; let v = 0;
    const at = (i: number) => [q[3 * i]!, q[3 * i + 1]!, q[3 * i + 2]!] as const;
    for (let i = 0; i < ix.length; i += 3) { const [a, b, d] = [at(ix[i]!), at(ix[i + 1]!), at(ix[i + 2]!)]; v += (a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6; }
    return sum + v; }, 0);
  const roof = volume("C_roof") + volume("C_roof_front"), pool = volume("C_storey_2") + volume("C_storey_2_front");
  expect(Math.abs(roof - 2900)).toBeLessThan(150); expect(Math.abs(pool - 2070)).toBeLessThan(60);
});
