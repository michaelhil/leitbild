import { expect, test } from "bun:test";
import { CELL, bearing, cellAt, cellsOf, cornerOf, flowAt, inArc, inside, keyOf, levels, loadCell, metres, near, offset, openSea, rowsText, seen, squeeze, stepsOf, under } from "../../src/file/index.ts";
import { KEY, at, box, madeCell, madeEdition, madeRows } from "./made.ts";

test("what was packed is read back as it was", async () => {
  const { read } = await madeEdition(), sea = await openSea(read), rows = madeRows(), cell = await loadCell(read, sea, KEY);
  expect(cell).toEqual(madeCell()); for (const name of ["marks", "pilot", "fairways", "lanes", "service", "quays", "ramps", "links", "nn2000", "mean"] as const) expect(sea[name] as unknown).toEqual(rows[name] as unknown);
  expect(sea.edition.notice.en).toBe("Not for navigation."); expect(sea.edition.sources[0]!.credit).toBe("made by hand");
});
test("the same rows give the same bytes", async () => { const a = await madeEdition(), b = await madeEdition(); expect(a.files["sea.rows"]).toEqual(b.files["sea.rows"]!); expect(a.files["sea.cells"]).toEqual(b.files["sea.cells"]!); });

test("under a position: land, what dries, water with its band, unsurveyed, and unknown where the file says nothing", async () => {
  const { read } = await madeEdition(), sea = await openSea(read), cell = await loadCell(read, sea, KEY), is = (x: number, y: number) => under(sea, cell, at(x, y));
  expect(is(50_000, 500_000).is).toBe("land"); expect(is(110_000, 500_000).is).toBe("dries");
  expect(is(300_000, 300_000)).toMatchObject({ is: "water", depth: { least: 20, most: 50 }, fairway: true, quality: "A1" });
  // the bank in the hole of the deep water is the bank, not the deep water
  expect(is(450_000, 450_000)).toMatchObject({ is: "water", depth: { least: 0.5, most: 5 } }); expect(is(430_000, 430_000).danger).toBe(true); expect(is(450_000, 450_000).danger).toBeUndefined();
  expect(is(950_000, 100_000).is).toBe("unsurveyed"); expect(is(950_000, 900_000).is).toBe("unknown"); expect(is(950_000, 900_000).depth).toBeUndefined();
  // a point on a border two areas share belongs to exactly one of them
  for (const y of [0, 123_456, CELL - 1]) { const on = at(100_000, y); expect(Number(inside(cell.land, on)) + Number(inside(cell.dries, on))).toBe(1); }
});
test("the traffic areas a position lies in come with it, and the way traffic runs in a lane", async () => {
  const { read } = await madeEdition(), sea = await openSea(read), cell = await loadCell(read, sea, KEY), east = under(sea, cell, at(600_000, 500_000)), west = under(sea, cell, at(400_000, 500_000));
  expect(east.lanes.map((l) => l.scheme)).toEqual(["Made"]); expect(east.service.map((a) => a.rule)).toEqual(["§ 6"]); expect(flowAt(east.lanes[0]!, at(500_000, 500_000))).toBeCloseTo(0, 6); expect(flowAt(west.lanes[0]!, at(400_000, 500_000))).toBeCloseTo(180, 1);   // off the line by a hundredth of a degree: the meridians lean together
  expect(under(sea, cell, at(200_000, 500_000)).lanes).toEqual([]); expect(flowAt(sea.lanes[2]!, at(0, 0))).toBeUndefined();
});
test("a question outside the cell, or in fractions of a step, is refused: no answer is made up", async () => {
  const { read } = await madeEdition(), sea = await openSea(read), cell = await loadCell(read, sea, KEY);
  expect(() => under(sea, cell, at(CELL, 5))).toThrow(/lies in cell/); expect(() => under(sea, cell, at(-1, 5))).toThrow(/lies in cell/); expect(() => under(sea, cell, [105_000_000.5, 594_000_000])).toThrow(/whole steps/);
  // the east and north sides belong to the neighbours, the west and south sides to the cell
  expect(cellAt(at(0, 0))).toBe(KEY); expect(cellAt(at(CELL, 0))).toBe(KEY + 1); expect(cellAt(at(0, CELL))).toBe(KEY + 3600); expect(cornerOf(KEY)).toEqual(at(0, 0)); expect(cellsOf(...at(-1, -1), ...at(CELL, CELL))).toEqual([KEY - 3601, KEY - 3600, KEY - 3599, KEY - 1, KEY, KEY + 1, KEY + 3599, KEY + 3600, KEY + 3601]);
  expect(keyOf(0, 0)).toBe(0); expect(cellAt([-1_800_000_000, -900_000_000])).toBe(0);
});
test("a cell the file does not have is empty, and everything in it unknown", async () => {
  const { read } = await madeEdition(), sea = await openSea(read), cell = await loadCell(read, sea, KEY + 7); expect(cell.land).toEqual([]); expect(under(sea, cell, [cornerOf(KEY + 7)[0] + 5, cornerOf(KEY + 7)[1] + 5]).is).toBe("unknown");
});

test("a light shows the colour of the sector a ship is in, dark outside its sectors, and its own colour all round without any", async () => {
  const { read } = await madeEdition(), sea = await openSea(read), [light, lantern, perch] = sea.marks as [typeof sea.marks[0], typeof sea.marks[0], typeof sea.marks[0]];
  // sectors are bearings of the light as seen from the ship: a ship due east of the light sees it on 270
  expect(seen(light, at(650_000, 500_000))).toBe("white"); expect(bearing(at(650_000, 500_000), light.at)).toBeCloseTo(270, 1);
  expect(seen(light, at(650_000, 560_000))).toBe("green"); expect(seen(light, at(650_000, 440_000))).toBe("red");   // north of the line the light bears south of west
  expect(seen(light, at(150_000, 100_000))).toBe("white");   // from the south it bears north: the sector over 0
  expect(seen(light, at(150_000, 900_000))).toBe("dark"); expect(seen(lantern, at(900_000, 900_000))).toBe("red"); expect(() => seen(perch, at(0, 0))).toThrow(/without a light/);
  expect(inArc(5, 350, 10)).toBe(true); expect(inArc(340, 350, 10)).toBe(false); expect(inArc(123, 0, 360)).toBe(true); expect(inArc(10, 10, 20)).toBe(true); expect(inArc(20, 10, 20)).toBe(true);
});
test("levels come from the grid's nearest value, and are absent where it has none", async () => {
  const { read } = await madeEdition(), sea = await openSea(read);
  expect(levels(sea, at(0, CELL))).toEqual({ nn2000: 0.6, mean: 0.57 }); expect(levels(sea, at(149_999, CELL - 10))).toEqual({ nn2000: 0.61, mean: 0.58 }); expect(levels(sea, at(150_001, CELL))).toEqual({ nn2000: 0.62, mean: 0.59 });
  expect(levels(sea, at(100_000, CELL - 50_000))).toEqual({ nn2000: 0.7, mean: 0.67 }); expect(levels(sea, at(0, CELL - 50_000))).toEqual({}); expect(levels(sea, at(300_000, CELL))).toEqual({}); expect(levels(sea, at(0, 0))).toEqual({ nn2000: 1.1, mean: 1.07 });
});
test("near: what stands within a distance, nearest first, with distance and bearing; measured on the ellipsoid", async () => {
  const { read } = await madeEdition(), sea = await openSea(read), cell = await loadCell(read, sea, KEY), got = near(sea.marks, at(160_000, 110_000), 30_000);
  expect(got.map((g) => g.row.name)).toEqual(["Lantern", "Light with sectors", "Perch"].slice(0, got.length)); expect(got[0]!.metres).toBeCloseTo(111.4, 0); expect(got[0]!.bearing).toBeCloseTo(180, 3);
  expect(near(cell.shoals, at(450_000, 450_100), 50).map((g) => g.row.depth)).toEqual([0.1]); expect(near(cell.islets, at(0, 0), 100)).toEqual([]);
  // a degree of latitude at 60° N is 111.4 km, a degree of longitude 55.8 km; at 70° N 38.2 km
  expect(metres(stepsOf(10, 59.5), stepsOf(10, 60.5)) / 1000).toBeCloseTo(111.41, 1); expect(metres(stepsOf(10, 60), stepsOf(11, 60)) / 1000).toBeCloseTo(55.80, 1); expect(metres(stepsOf(25, 70), stepsOf(26, 70)) / 1000).toBeCloseTo(38.19, 1);
  const [e, n] = offset(stepsOf(10, 60), stepsOf(10.01, 60.01)); expect(e).toBeCloseTo(557.8, 0); expect(n).toBeCloseTo(1114.2, 0);
  // the bearing is the one at the ship: far north and 40 km off, the two ends of one line see each other on bearings that are not opposite
  const a = stepsOf(25, 70.5), b = stepsOf(26, 70.5); expect(bearing(a, b)).toBeCloseTo(89.53, 1); expect(bearing(b, a)).toBeCloseTo(270.47, 1);
});

test("what is not this form is refused, each with a sentence", async () => {
  const spoiled = async (change: Parameters<typeof madeEdition>[0]) => { const { read } = await madeEdition(change); return openSea(read); };
  expect(spoiled((_, e) => { e.form = 2; })).rejects.toThrow(/form 2, this reader reads 1/); expect(spoiled((_, e) => { (e as unknown as Record<string, unknown>).extra = 1; })).rejects.toThrow(/"extra", which this reader does not know/);
  expect(spoiled((_, e) => { e.notice.en = ""; })).rejects.toThrow(/no notice/); expect(spoiled((_, e) => { e.sources = []; })).rejects.toThrow(/no sources/); expect(spoiled((_, e) => { e.files["sea.rows"]!.sha256 = "0"; })).rejects.toThrow(/not the file the edition names/);
  expect(spoiled((f) => { f["sea.rows"] = f["sea.rows"]!.subarray(0, 40); })).rejects.toThrow(/bytes, the edition says/); expect(spoiled((_, e) => { e.files["sea.cells"]!.bytes += 1; })).rejects.toThrow(/the cells take/);
  const withRows = (change: (r: ReturnType<typeof madeRows>) => void, more = "") => spoiled(async (f, e) => { const r = madeRows(); change(r); const text = rowsText(r, [[KEY, f["sea.cells"]!.length]]), b = await squeeze(more ? text.replace('"says"', more + '"says"') : text); f["sea.rows"] = b; e.files["sea.rows"] = { bytes: b.length, sha256: [...new Uint8Array(await crypto.subtle.digest("SHA-256", b as unknown as ArrayBuffer))].map((v) => v.toString(16).padStart(2, "0")).join("") }; });
  expect(withRows((r) => { r.ramps[0]!.quay = 9; })).rejects.toThrow(/ramp 11 names quay 9/); expect(withRows((r) => { r.links[0]!.quays = [1, 5]; })).rejects.toThrow(/link 21 names quay 5/); expect(withRows(() => {}, '"more": 1, ')).rejects.toThrow(/"more", which this reader does not know/);
  expect(withRows((r) => { r.marks[0]!.at = [1.5, 2] as never; })).rejects.toThrow(/no whole number/);
  // a cell that is another cell's, or cut short
  const { read, files } = await madeEdition(), sea = await openSea(read); sea.cells.set(KEY + 1, sea.cells.get(KEY)!); expect(loadCell(read, sea, KEY + 1)).rejects.toThrow(/holds cell/);
  expect(loadCell(async (file, from, to) => (await read(file, from, to)).subarray(0, 10), sea, KEY)).rejects.toThrow(/came as 10 bytes/); expect(files["edition.json"]).toBeDefined();
  expect(box(0, 0, 1, 1).length).toBe(8);
});
