// The reader on a piece of the real file: a cell of the Oslofjord with a ferry's crossing through two traffic lanes, and a cell in
// Finnmark, 1,300 km away. `places/` is cut from an edition by apps/synergon/worlds/norway/bake/sea-excerpt.ts, cells byte for byte.
import { expect, test } from "bun:test"; import { join } from "node:path";
import { boxOf, cellAt, flowAt, inside, levels, loadCell, near, openSea, seen, stepsOf, under, type At, type Read } from "../../src/file/index.ts";
const read: Read = async (file, from, to) => { const f = Bun.file(join(import.meta.dir, "places", file)); return new Uint8Array(await (from === undefined ? f : f.slice(from, to)).arrayBuffer()); };
const sea = await openSea(read), SOUTH = stepsOf(10.55, 59.45), NORTH = stepsOf(23.55, 70.55), cells = new Map(await Promise.all([SOUTH, NORTH].map(async (p) => [cellAt(p), await loadCell(read, sea, cellAt(p))] as const)));
const ask = (lon: number, lat: number) => { const at = stepsOf(lon, lat); return under(sea, cells.get(cellAt(at))!, at); };

test("a piece of the real file opens, carries its notice and credits, and says it is a piece", () => {
  expect(sea.edition.trial).toBe(true); expect(sea.edition.notice.en).toStartWith("Not for navigation"); expect(sea.edition.notice.no).toStartWith("Ikke for navigasjon"); expect(sea.edition.sources.length).toBe(8); expect(String(sea.says.notes.excerpt)).toContain("for tests only"); expect([...sea.cells.keys()].sort()).toEqual([...cells.keys()].sort());
});
test("the ferry's crossing goes over two lanes that run opposite ways, north in the east and south in the west", () => {
  const east = ask(10.575, 59.403), west = ask(10.555, 59.4026); expect(east).toMatchObject({ is: "water", quality: "B", fairway: true }); expect(east.depth!.least).toBeGreaterThanOrEqual(100); expect(west.is).toBe("water");
  expect([east.lanes.length, west.lanes.length]).toEqual([1, 1]); expect(flowAt(east.lanes[0]!, stepsOf(10.575, 59.403))!).toBeCloseTo(349, 0); expect(flowAt(west.lanes[0]!, stepsOf(10.555, 59.4026))!).toBeCloseTo(169, 0);
  expect(east.service.map((a) => a.rule)).toEqual(["Sjøtrafikkforskriften §6"]); expect(ask(10.52, 59.4068).lanes).toEqual([]);
});
test("a ferry link names its two quays, and each quay its ramps", () => {
  const link = sea.links.find((l) => l.quays.length === 2 && l.lines.some((r) => { const b = boxOf([r]); return b[0] < SOUTH[0] && b[2] > SOUTH[0] && b[1] < 595_000_000; }))!, quays = link.quays.map((id) => sea.quays.find((q) => q.id === id)!);
  expect(quays.map((q) => q.state)).toEqual(["in use", "in use"]); for (const q of quays) { expect(q.stop).toStartWith("NSR:StopPlace:"); expect(sea.ramps.filter((r) => r.quay === q.id).length).toBeGreaterThanOrEqual(q.ramps!); }
});
test("chart zero lies further under the land's zero in the north, where the tide is larger", () => {
  const south = levels(sea, SOUTH), north = levels(sea, NORTH); expect(south.nn2000!).toBeCloseTo(0.59, 1); expect(south.mean!).toBeCloseTo(0.58, 1); expect(north.nn2000!).toBeGreaterThan(1); expect(north.nn2000! - south.nn2000!).toBeGreaterThan(0.5); expect(Math.abs(north.mean! - north.nn2000!)).toBeLessThan(0.4);
});
test("in both cells every position has at most one depth band, and land is never water", () => {
  for (const p of [SOUTH, NORTH]) { const cell = cells.get(cellAt(p))!, [w, s] = [Math.floor(p[0] / 1e6) * 1e6, Math.floor(p[1] / 1e6) * 1e6], count: Record<string, number> = {};
    for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) { const at: At = [w + i * 25_000 + 137, s + j * 25_000 + 911], u = under(sea, cell, at), bands = cell.depth.filter((d) => inside(d.rings, at)).length; count[u.is] = (count[u.is] ?? 0) + 1; expect(bands).toBeLessThanOrEqual(1); if (u.is === "land" || u.is === "dries") expect(bands).toBe(0); if (u.is === "water") expect(u.depth!.most).toBeGreaterThan(u.depth!.least); }
    expect(count.water ?? 0).toBeGreaterThan(400); expect(count.unknown ?? 0).toBe(0); }
});
test("a quay and the marks round it are found by distance in the north, and a light with sectors shows one of them or none", () => {
  const [quay] = near(sea.quays, NORTH, 8000); expect(quay!.row.state).toBeDefined(); expect(near(sea.marks, quay!.row.at, 8000).length).toBeGreaterThan(0);
  for (const m of sea.marks) if (m.light?.sectors) for (const [dx, dy] of [[0, 90_000], [90_000, 0], [0, -90_000], [-90_000, 0]] as const) expect(["white", "red", "green", "dark"]).toContain(seen(m, [m.at[0] + dx, m.at[1] + dy])!);
});
