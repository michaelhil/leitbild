import { expect, test } from "bun:test"; import { mkdtempSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { EVERY, keptIn, placesOf } from "./rail-heights.ts"; import { step } from "./rails.ts";

// One piece of about 111 m with a corner in it, and the same in a tunnel.
const rails = { ways: [{ id: 1, kind: "rail" }, { id: 2, kind: "rail", tunnel: "yes" }], joints: [[1, 100_000_000, 600_000_000], [2, 100_010_000, 600_005_000]] as [number, number, number][], pieces: [[0, 0, 1, 10_000, 0], [1, 0, 1, 10_000, 0]] };
test("heights are asked for at even steps along the piece, both ends included; of a tunnel at its ends only", () => {
  const l = placesOf(rails, 0), far = l.slice(1).map((p, k) => Math.hypot(...step(l[k]![0] * 1e7, l[k]![1] * 1e7, p[0] * 1e7, p[1] * 1e7)));
  expect(l[0]).toEqual([10, 60]); expect(l.at(-1)![0]).toBeCloseTo(10.001, 9); expect(l.at(-1)![1]).toBeCloseTo(60.0005, 9); expect(Math.max(...far)).toBeLessThanOrEqual(EVERY); expect(l.length).toBeGreaterThan(8);
  expect(placesOf(rails, 1).length).toBe(2); expect(() => placesOf(rails, 7)).toThrow("no piece 7");
});
test("a tile is asked for once, one that is not there too", async () => {
  const folder = mkdtempSync(join(tmpdir(), "rail-heights-")), count = { asked: 0, bytes: 0 }, tiles = keptIn(folder, async (z) => z === 1 ? new Uint8Array([1, 2, 3]) : undefined, count);
  try { for (let k = 0; k < 2; k++) { expect(await tiles(1, 0, 0)).toEqual(new Uint8Array([1, 2, 3])); expect(await tiles(2, 0, 0)).toBeUndefined(); } expect(count).toEqual({ asked: 2, bytes: 3 });
    let now = 0, most = 0; const slow = keptIn(folder, async () => { most = Math.max(most, ++now); await Bun.sleep(1); now--; return undefined; }); await Promise.all([1, 2, 3, 4].map((x) => slow(9, x, 0))); expect(most).toBe(1); } finally { rmSync(folder, { recursive: true, force: true }); }
});
