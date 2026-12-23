// The regional train (assets/electric-regional-train): what its drawing must keep, and what no general check looks at.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { COMMON, read, resolve } from "@shared/components";
import { assemble, loadSpec, paletteOf } from "./assemble.ts";
import type { OutNode } from "./glb.ts";
import { loadParams } from "./params.ts";
import { met } from "../tools/curve.ts";
import type { Vec3 } from "./math.ts";

const dir = join(import.meta.dir, "..", "assets", "electric-regional-train"), spec = loadSpec(join(dir, "spec")), params = loadParams(join(dir, "params"), spec.groups), lib = read([COMMON]);
const list = (key: string) => params.arr(key) as number[][], fact = (name: string) => [resolve(lib, "electric-regional-train", name).value].flat().map((v) => parseFloat(String(v)));

test("the places that the drawing repeats are the component's", () => {
  expect(params.arr("bogie.places")).toEqual(fact("bogie-places")); expect(params.arr("door.places")).toEqual(fact("door-places"));
  expect((params.arr("bogie.driven") as number[]).reduce((a, b) => a + b, 0)).toBe(fact("driven-bogies")[0]!);
});
test("240 seats, none too close to the next, with an aisle between", () => {
  const rows = list("seat.rows"), folding = list("seat.folding"), both = (side: number) => (side ? 1 : 2);
  const cars = [1, 2, 3, 4, 5].map((n) => rows.filter((r) => r[0] === n).reduce((s, r) => s + 2 * r[4]! * both(r[1]!), 0) + folding.filter((r) => r[0] === n).reduce((s, r) => s + r[3]! * both(r[1]!), 0));
  expect(cars).toEqual(fact("seats-by-car")); expect(cars.reduce((a, b) => a + b, 0)).toBe(fact("seats")[0]!);
  expect(folding.reduce((s, r) => s + r[3]! * both(r[1]!), 0)).toBe(fact("folding-seats")[0]!);
  // on each side of each car, from the front: how far one row is from the next, both ways of facing
  for (let car = 1; car <= 5; car++) for (const side of [1, -1]) {
    const all = rows.filter((r) => r[0] === car && (r[1] === 0 || r[1] === side)).flatMap((r) => Array.from({ length: r[4]! }, (_, i) => ({ at: r[2]! + i * r[3]!, way: r[5]! }))).sort((a, b) => a.at - b.at);
    all.slice(1).forEach((b, i) => { const a = all[i]!, room = b.at - a.at; if (a.way === b.way) expect(room).toBeGreaterThanOrEqual(0.75); else if (a.way < b.way) expect(room).toBeGreaterThanOrEqual(1.7); });
  }
  expect(2 * Math.min(...list("seat.across").flat())).toBeGreaterThanOrEqual(0.55);
});
/** The triangles that hide something, of all parts of a node and what hangs on it, in the model's frame. */
async function solid(groups: string[]) {
  const { root } = await assemble(spec, params, { srcDir: join(dir, "src"), only: groups, palette: paletteOf(spec) }), out: [Vec3, Vec3, Vec3][] = [], eyes = new Map<string, Vec3>();
  const walk = (n: OutNode, up: (p: Vec3) => Vec3) => {
    const [x, y, z, w] = n.rotation, put = (p: Vec3): Vec3 => { const c: Vec3 = [y * p[2] - z * p[1] + w * p[0], z * p[0] - x * p[2] + w * p[1], x * p[1] - y * p[0] + w * p[2]]; return up([p[0] + 2 * (y * c[2] - z * c[1]) + n.translation[0], p[1] + 2 * (z * c[0] - x * c[2]) + n.translation[1], p[2] + 2 * (x * c[1] - y * c[0]) + n.translation[2]]); };
    if (n.name.startsWith("D_eye")) eyes.set(n.name, put([0, 0, 0]));
    for (const p of n.parts ?? []) if (!/glass/.test(p.material)) for (let i = 0; i < p.mesh.indices.length; i += 3) out.push([0, 1, 2].map((k) => put(p.mesh.positions.slice(3 * p.mesh.indices[i + k]!, 3 * p.mesh.indices[i + k]! + 3) as Vec3)) as [Vec3, Vec3, Vec3]);
    for (const c of n.children) walk(c, put);
  };
  for (const c of root.children) walk(c, (p) => p); return { tris: out, eyes };
}
test("the driver sees the track over glass edge and desk from about 8 m ahead of the nose, at both ends", async () => {
  const { tris, eyes } = await solid(["cars", "lamps"]), tip = params.num("train.length") / 2 - Math.min(...list("nose.line").map((p) => p[1]!)), named = fact("first-sight")[0]!, most = 15;
  for (const [id, way] of [["D_eye_front", 1], ["D_eye_rear", -1]] as const) {
    const eye = eyes.get(id)!; expect(eye[2]).toBeCloseTo(fact("eye-height")[0]!, 6);
    const near = tris.filter((t) => t.some((p) => way * p[0] > way * eye[0] - 1)), seen = (ahead: number, y: number) => !met(near, eye, [way * (tip + ahead), y, 0]);
    // the middle of the track and both rails: hidden close to the nose, then in sight and never again hidden
    for (const y of [0, fact("gauge")[0]! / 2, -fact("gauge")[0]! / 2]) {
      let first = 0; while (first < 40 && !seen(first, y)) first += 0.1;
      if (y === 0) console.log(`${id}: the track is seen from ${first.toFixed(1)} m ahead of the nose`);
      expect(first).toBeLessThanOrEqual(most); expect(Math.abs(first - named)).toBeLessThan(1.5); for (let d = first + 0.1; d < 200; d *= 1.2) expect(seen(d, y)).toBe(true);
    }
  }
});
