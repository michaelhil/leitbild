// The country's railway file, from a tiny extract that is written here: read by the bake's own reader, as the real one is.
import { afterAll, expect, test } from "bun:test"; import { mkdtempSync, rmSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path"; import { deflateSync } from "node:zlib";
import { Extract, type Member, type Tags } from "./pbf.ts"; import { find, railsOf, step, written } from "./rails.ts";

const dir = mkdtempSync(join(tmpdir(), "rails-")); afterAll(() => rmSync(dir, { recursive: true, force: true }));
type Node = [id: number, east: number, north: number, tags?: Tags]; interface Way { id: number; refs: number[]; tags: Tags } interface Relation { id: number; members: Member[]; tags: Tags }
const LON = 100000000, LAT = 600000000, perEast = 1 / step(LON, LAT, LON + 1, LAT)[0], perNorth = 1 / step(LON, LAT, LON, LAT + 1)[1];

/** A small sorted extract in the format of the real one: a header, a block of points, one of ways, one of relations. */
function extract(name: string, nodes: Node[], ways: Way[], relations: Relation[] = []): string {
  const u = (v: number): number[] => { const o: number[] = []; while (v >= 128) { o.push(v % 128 + 128); v = Math.floor(v / 128); } o.push(v); return o; }, z = (v: number) => u(v < 0 ? -v * 2 - 1 : v * 2);
  const field = (n: number, b: ArrayLike<number>) => [...u(n * 8 + 2), ...u(b.length), ...Array.from(b)], num = (n: number, v: number) => [...u(n * 8), ...u(v)], steps = (l: number[]) => l.flatMap((v, k) => z(v - (k ? l[k - 1]! : 0))), text = new TextEncoder();
  const block = (make: (w: (s: string) => number) => number[]) => { const words = [""], group = make((s) => { const k = words.indexOf(s); return k >= 0 ? k : words.push(s) - 1; }); return [...field(1, words.flatMap((w) => field(1, text.encode(w)))), ...field(2, group)]; };
  const blob = (kind: string, data: number[]) => { const raw = Uint8Array.from(data), body = [...num(2, raw.length), ...field(3, deflateSync(raw))], head = [...field(1, text.encode(kind)), ...num(3, body.length)], n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, head.length); return [...n, ...head, ...body]; };
  const tags = (w: (s: string) => number, t: Tags) => [...field(2, Object.keys(t).flatMap((k) => u(w(k)))), ...field(3, Object.values(t).flatMap((v) => u(w(v))))], sorted = [...nodes].sort((a, b) => a[0] - b[0]);
  const points = block((w) => field(2, [...field(1, steps(sorted.map((n) => n[0]))), ...field(8, steps(sorted.map((n) => LAT + Math.round(n[2] * perNorth)))), ...field(9, steps(sorted.map((n) => LON + Math.round(n[1] * perEast)))), ...field(10, sorted.flatMap((n) => [...Object.entries(n[3] ?? {}).flatMap(([k, v]) => [...u(w(k)), ...u(w(v))]), 0]))]));
  const lines = block((w) => ways.flatMap((y) => field(3, [...num(1, y.id), ...tags(w, y.tags), ...field(8, steps(y.refs))]))), sets = block((w) => relations.flatMap((r) => field(4, [...num(1, r.id), ...tags(w, r.tags), ...field(8, r.members.flatMap((m) => u(w(m.role)))), ...field(9, steps(r.members.map((m) => m.ref))), ...field(10, r.members.map((m) => ["node", "way", "relation"].indexOf(m.kind)))])));
  const file = join(dir, name); writeFileSync(file, Uint8Array.from([...blob("OSMHeader", num(32, Date.UTC(2026, 9, 8) / 1000)), ...blob("OSMData", points), ...blob("OSMData", lines), ...blob("OSMData", sets)])); return file;
}
const railway = (name: string, nodes: Node[], ways: Way[], relations?: Relation[]) => { const x = new Extract(extract(name, nodes, ways, relations)), c = railsOf(find(x), x.date); x.close(); return c; };
const rail = (id: number, refs: number[], tags: Tags = {}): Way => ({ id, refs, tags: { railway: "rail", ...tags } });

// a station with a switch and a siding, a road over the line, a platform between the tracks, a buffer at the siding's end
const NODES: Node[] = [[1, 0, 0], [2, 500, 0, { railway: "switch", "railway:switch": "default" }], [3, 600, 5], [4, 700, 0, { railway: "stop", name: "Øvre", "railway:track_ref": "1" }], [5, 900, 0, { railway: "level_crossing", "crossing:barrier": "half", "crossing:light": "yes" }], [6, 1500, 0], [7, 800, 5, { railway: "buffer_stop" }], [8, 700, 40, { railway: "station", name: "Øvre", "name:se": "Badji", "railway:ref": "OVR" }],
  [20, 620, 1.7], [21, 780, 1.7], [22, 780, 3.4], [23, 620, 3.4], [30, 300, -50], [31, 300, 50], [40, 0, 500], [41, 900, 500]];
const WAYS = [rail(11, [1, 2, 4, 5, 6], { usage: "main", maxspeed: "210", "maxspeed:backward": "130", "maxspeed:plus": "fast", electrified: "contact_line", voltage: "15000", gauge: "1435", "railway:preferred_direction": "forward" }), rail(12, [2, 3, 7], { service: "siding", "railway:track_ref": "2" }), { id: 13, refs: [20, 21, 22, 23, 20], tags: { railway: "platform", ref: "1;2" } }, { id: 14, refs: [40, 41], tags: { railway: "tram" } }, rail(15, [30, 31], { bridge: "viaduct", layer: "1", tunnel: "no" })];
const ROUTE: Relation = { id: 50, members: [{ kind: "way", ref: 11, role: "" }, { kind: "way", ref: 13, role: "platform" }], tags: { type: "route", route: "train" } };

test("keeps what the map says of a rail, and leaves out what it does not say", () => {
  const c = railway("all.osm.pbf", NODES, WAYS, [ROUTE]); expect(c.source.date).toBe("2026-10-08"); expect(c.source.licence).toContain("ODbL");
  expect(c.ways).toEqual([{ id: 11, kind: "rail", use: "main", speed: 210, speedBackward: 130, wire: "contact_line", volts: 15000, gauge: 1435, prefers: "forward", passenger: true }, { id: 12, kind: "rail", service: "siding", track: "2" }, { id: 15, kind: "rail", bridge: "viaduct", layer: 1 }]);
  expect(c.says.notRead).toEqual([["maxspeed:plus", "fast", 1]]); expect(c.says.leftOut).toEqual({ tram: 1 }); expect(c.says.main.km).toBeCloseTo(1.6, 1); expect(c.says.main.speed).toBeCloseTo(1.5, 1);
});
test("cuts the rails where they join and where something stands on them", () => {
  const c = railway("cut.osm.pbf", NODES, WAYS), at = (id: number) => c.joints.findIndex((j) => j[0] === id); expect(c.joints[at(2)]![3]).toEqual({ kind: ["switch"], points: "default" }); expect(c.joints[at(4)]![3]).toEqual({ kind: ["stop"], name: "Øvre", track: "1" }); expect(c.joints[at(5)]![3]).toEqual({ kind: ["level"], barrier: "half", light: "yes" }); expect(c.joints[at(7)]![3]).toEqual({ kind: ["buffer"] }); expect(at(3)).toBe(-1); expect(c.joints[at(1)]!.length).toBe(3);
  expect(c.pieces.filter((p) => p[0] === 0).map((p) => [c.joints[p[1]!]![0], c.joints[p[2]!]![0]])).toEqual([[1, 2], [2, 4], [4, 5], [5, 6]]); const side = c.pieces.find((p) => p[0] === 1)!; expect(side.length).toBe(5); const [e, n] = step(0, LAT, side[3]!, LAT + side[4]!); expect(e).toBeCloseTo(100, 1); expect(n).toBeCloseTo(5, 1);   // one point between two joints, as the step to it
  expect(c.stations).toEqual([{ id: 8, kind: "station", name: "Øvre", names: ["Badji"], code: "OVR", at: [LON + Math.round(700 * perEast), LAT + Math.round(40 * perNorth)] }]);
});
test("a platform knows its length, the tracks it lies along and on which side of them", () => {
  const c = railway("platform.osm.pbf", NODES, WAYS), p = c.platforms[0]!; expect(p.kind).toBe("area"); expect(p.ref).toBe("1;2"); expect(p.long).toBeCloseTo(160, 0); const way = (k: number) => c.ways[c.pieces[k]![0]!]!.id;
  expect(p.tracks.map(([k, side]) => [way(k), side])).toEqual([[11, "left"], [11, "left"], [12, "right"]]); const on = p.tracks.filter(([k]) => way(k) === 11).reduce((s, t) => s + t[3] - t[2], 0); expect(on).toBeGreaterThan(159); expect(on).toBeLessThan(161);
});
test("a platform of several ways is one platform", () => {
  const c = railway("joined.osm.pbf", NODES, [WAYS[0]!, WAYS[1]!, { id: 16, refs: [20, 21, 22], tags: {} }, { id: 17, refs: [22, 23, 20], tags: {} }], [{ id: 60, members: [{ kind: "way", ref: 16, role: "outer" }, { kind: "way", ref: 17, role: "outer" }], tags: { type: "multipolygon", railway: "platform" } }]); expect(c.platforms.map((p) => [p.id, p.kind, Math.round(p.long), p.tracks.length])).toEqual([[60, "area", 160, 3]]);
});
test("two rails that cross without a point in common do not meet; two that share one do", () => {
  const over = railway("over.osm.pbf", NODES, WAYS); expect(over.joints.some((j) => j[0] === 30)).toBe(true); expect(over.pieces.filter((p) => over.ways[p[0]!]!.id === 15).length).toBe(1);
  const nodes: Node[] = [[1, -100, 0], [2, 0, 0, { railway: "railway_crossing" }], [3, 100, 0], [4, -100, -20], [5, 100, 20]], c = railway("cross.osm.pbf", nodes, [rail(1, [1, 2, 3]), rail(2, [4, 2, 5])]); expect(c.joints[1]).toEqual([2, LON, LAT, { kind: ["crossing"] }]); expect(c.pieces.length).toBe(4);
});
test("the same extract gives the same bytes, in whatever order its ways come", () => {
  const text = written(railway("one.osm.pbf", NODES, WAYS, [ROUTE])); expect(written(railway("two.osm.pbf", NODES, [...WAYS].reverse(), [ROUTE]))).toBe(text); expect(JSON.parse(text)).toEqual(railway("one.osm.pbf", NODES, WAYS, [ROUTE])); expect(text.split("\n").length).toBeGreaterThan(20);
});
test("the form is the one Leitbild's World reads: its copy of this very file has the same mark", () => {
  // World keeps the file made here as apps/world/src/plugins/railway/country/example.rails.json and reads it in its own test. Whoever changes the form puts the new file there and the new mark in both.
  expect(new Bun.CryptoHasher("sha256").update(written(railway("example.osm.pbf", NODES, WAYS, [ROUTE]))).digest("hex")).toBe("9a71cd04ddc1b3b1272e57ba4ec7b2c016363387c3a3d3fadda51813588cb1ed");
});
