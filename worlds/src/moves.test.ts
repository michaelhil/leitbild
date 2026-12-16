// The release's stored searches (moves.ts) against the builder's own search: the same traffic and walks, byte for byte, on one machine.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { fromSteps, ground } from "./data.ts";
import { wallsNear } from "./drive.ts";
import { findMoves, packMoves, readMoves } from "./moves.ts";
import { prepare } from "./squares.ts";
import { drove, routes, traffic } from "./traffic.ts";
import { walkers } from "./walkers.ts";

const HALDEN = join(import.meta.dir, "..", "halden");
const bytes = (a: ArrayBufferView) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);

test("a visitor's traffic and walks read from the stored searches equal the builder's own search, byte for byte", async () => {
  const place = await Bun.file(join(HALDEN, "place.json")).json(), where = await Bun.file(join(HALDEN, "where.json")).json() as { cars: number };
  const raw = gunzipSync(await Bun.file(join(HALDEN, "ground.bin")).arrayBuffer()), heights = fromSteps(new Int16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2).slice());
  const stored = readMoves(packMoves(findMoves(place, heights, where.cars)).buffer as ArrayBuffer);   // findMoves leaves the ground set
  const plan = prepare(place, place.focus), near = wallsNear(place.houses), clear = wallsNear(place.houses, plan.kerbside), signs = place.things.filter((q: { kind: string }) => q.kind === "yield").map((q: { p: [number, number] }) => q.p);
  const run = (found?: typeof stored.routes) => traffic(place.roads, plan.houses.map((q) => q.m), ground, clear, near, plan.bridges, undefined, found ? undefined : where.cars, undefined, signs, found);
  const searched = run(), read = run(stored.routes);
  expect(read.cars).toEqual(searched.cars); expect(read.cars.length).toBe(where.cars);
  expect(read.rounds.map((r) => bytes(r.path).toString("base64"))).toEqual(searched.rounds.map((r) => bytes(r.path).toString("base64")));
  expect(bytes(read.track).equals(bytes(searched.track))).toBe(true);
  for (let minute = 0; minute < 2; minute++) { const a = searched.more!(60), b = read.more!(60); expect([b.from, b.many]).toEqual([a.from, a.many]); expect(bytes(b.track).equals(bytes(a.track))).toBe(true); }
  const own = walkers(plan, place.roads, ground, near, undefined, undefined, true);
  expect(stored.walkers.people.length).toBe(own.people.length);
  own.people.forEach((p, i) => { const q = stored.walkers.people[i]!; expect({ ...q, walk: 0 }).toEqual({ ...p, walk: 0 }); expect(bytes(stored.walkers.walks[q.walk]!.path).equals(bytes(own.walks[p.walk]!.path))).toBe(true); expect(stored.walkers.walks[q.walk]!.long).toBe(own.walks[p.walk]!.long); });
}, 180_000);

test("a place with too few crossings has no traffic, and says so through the stored file", () => {
  const none = routes([], [], () => 0, () => 9, () => 9, [], undefined, 45, []);
  expect(none.none).toBe(true);
  expect(drove(none, undefined, 90).cars).toEqual([]);
  expect(readMoves(packMoves({ routes: none, walkers: { walks: [], people: [] } }).buffer as ArrayBuffer).routes).toEqual(none);
});

test("the number of cars comes from the place, never from a default", () => {
  expect(() => routes([], [], () => 0, () => 9, () => 9, [], undefined, Number.NaN, [])).toThrow(/how many cars/);
});
