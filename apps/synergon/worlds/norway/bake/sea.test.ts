import { expect, test } from "bun:test"; import { toUtm } from "@leitbild/street"; import { seaFile } from "@leitbild/sea";
import { areas, degrees, fairways, features, ferries, flowOf, flowsAgainstRoutes, levelsOf, marks, routes, runOf, schemes, Tally } from "./sea-sources.ts";
// Made sources only: squares on the national grid, far from any real place.

test("the national grid turns to degrees and back within a millimetre, from the south-west to the far north-east", () => {
  for (const [lon, lat] of [[4.5, 57.9], [10.6, 59.4], [15, 65], [24, 70.6], [31.2, 70.4], [28, 80]] as const) { const [e, n] = toUtm(lon, lat, 33), [lon2, lat2] = degrees(e, n), [e2, n2] = toUtm(lon2, lat2, 33); expect(Math.hypot(e2 - e, n2 - n)).toBeLessThan(0.01); expect(Math.abs(lon2 - lon)).toBeLessThan(2e-7); expect(Math.abs(lat2 - lat)).toBeLessThan(1e-7); }
});
test("a run is rounded once, drops a point that falls on the one before it, and a ring's closing point", () => {
  const ring = runOf([500000, 6600000, 500100, 6600000, 500100, 6600000.001, 500100, 6600100, 500000, 6600000], true); expect(ring.length).toBe(6); expect(ring.every(Number.isInteger)).toBe(true); expect(runOf([500000, 6600000, 500100, 6600000, 500000, 6600000], false).length).toBe(6);
});

const square = (w: number, s: number, e: number, n: number) => [w, s, e, s, e, n, w, n, w, s], gml = (members: string[]) => `<wfs:FeatureCollection>${members.map((m) => `<gml:featureMember>${m}</gml:featureMember>`).join("")}</wfs:FeatureCollection>`;
const part = (id: number, kind: string, ring: number[], name = "Made scheme") => `<ms:layer_1><ms:id>${id}</ms:id><ms:objekttype>${kind}</ms:objekttype><ms:tss_navn>${name}</ms:tss_navn><ms:msGeometry><gml:Polygon><gml:outerBoundaryIs><gml:LinearRing><gml:posList srsDimension="2">${ring.join(" ")}</gml:posList></gml:LinearRing></gml:outerBoundaryIs></gml:Polygon></ms:msGeometry></ms:layer_1>`;
const bearingOf = (lane: seaFile.Lane) => { const l = lane.flow![0]!; return seaFile.bearing([l[0]!, l[1]!], [l[l.length - 2]!, l[l.length - 1]!]); };

test("traffic in a lane keeps the separation zone to port: east of the zone it runs north, west of it south", () => {
  const zone = square(500000, 6600000, 500200, 6604000), east = square(500200, 6600000, 501200, 6604000), west = square(499000, 6600000, 500000, 6604000);
  expect(flowOf([east], [[zone]], [[west]])).toEqual([[500200, 6600000, 500200, 6604000]]); expect(flowOf([west], [[zone]], [[east]])).toEqual([[500000, 6604000, 500000, 6600000]]);
  // the same ring written the other way round says the same
  expect(flowOf([[...Array(5).keys()].reverse().flatMap((k) => [east[k * 2]!, east[k * 2 + 1]!])], [[zone]], [])).toEqual([[500200, 6600000, 500200, 6604000]]);
  const t = new Tally(), s = schemes(gml([part(1, "Seilingsled", east), part(2, "Seilingsled", west), part(3, "Separasjonssone", zone), part(4, "Aktsomhetsområde", square(499000, 6604000, 501200, 6605000))]), t);
  expect(s.lanes.length).toBe(2); expect(s.separations.length).toBe(1); expect(s.precaution.length).toBe(1); const bearings = s.lanes.map(bearingOf).sort((a, b) => a - b); expect(bearings[0]!).toBeLessThan(1); expect(bearings[1]!).toBeCloseTo(180, 0);
});
test("where a scheme has a line and no zone, the opposite lane is what a lane keeps to port; a lane alone has no flow, and says why", () => {
  const east = square(500000, 6600000, 501000, 6604000), west = square(499000, 6600000, 500000, 6604000); expect(flowOf([east], [], [[west]])).toEqual([[500000, 6600000, 500000, 6604000]]); expect(flowOf([west], [], [[east]])).toEqual([[500000, 6604000, 500000, 6600000]]);
  expect(flowOf([east], [], [])).toBe("it touches no separation zone and no other lane"); expect(flowOf([east], [[square(499900, 6600000, 500000, 6604000)], [square(501000, 6600000, 501100, 6604000)]], [])).toBe("it touches more than one");
  const t = new Tally(), s = schemes(gml([part(1, "Seilingsled", east, "Alone")]), t); expect(s.lanes[0]!.flow).toBeUndefined(); expect(t.leftOut["lanes without a flow: it touches no separation zone and no other lane"]).toBe(1);
});
test("a reference route through a lane is counted for or against its flow", () => {
  const t = new Tally(), s = schemes(gml([part(1, "Seilingsled", square(500000, 6600000, 501000, 6604000)), part(2, "Seilingsled", square(499000, 6600000, 500000, 6604000))]), t), line = (e: number, n0: number, n1: number) => [...runOf([e, n0, e, n1], false)];
  const votes = flowsAgainstRoutes(s.lanes, [{ nr: "1", lines: [line(500500, 6600500, 6603500)] }, { nr: "2", lines: [line(499500, 6600500, 6603500)] }], t); expect(votes.map((v) => [v[0] > 0, v[1] > 0].join()).sort()).toEqual(["false,true", "true,false"]);
  expect(t.notes["lanes with a derived flow that a reference route follows"]).toBe(1); expect(t.notes["lanes with a derived flow that a reference route runs against"]).toBe(1);
});
test("fairway lines and ruled areas keep what the source says, and count what they leave", () => {
  const t = new Tally(), line = (nr: string, kind: string) => `<app:HovedledOgBiled gml:id="a"><app:farlednavn>Made &amp; long</app:farlednavn><app:farlednummer>${nr}</app:farlednummer><app:farledtype>${kind}</app:farledtype><app:senterlinje><gml:LineString><gml:posList>500000 6600000 500000 6601000</gml:posList></gml:LineString></app:senterlinje></app:HovedledOgBiled>`;
  const rows = fairways(gml([line("12", "Hovedled"), line("7", "Biled"), line("9", "Annet")]), t); expect(rows.map((r) => [r.nr, r.kind, r.name])).toEqual([[7, "side", "Made & long"], [12, "main", "Made & long"]]); expect(t.says().notRead).toEqual([["farledtype", "Annet", 1]]); expect(t.in["fairway lines"]).toBe(3); expect(t.stored["fairway lines"]).toBe(2);
  const a = areas(gml([`<ms:layer_0><ms:omraadenavn>Made area</ms:omraadenavn><ms:forskriftsreferanse>§ 6</ms:forskriftsreferanse><gml:posList srsDimension="2">${square(500000, 6600000, 501000, 6601000).join(" ")}</gml:posList></ms:layer_0>`]), "service areas", t, "omraadenavn"); expect(a).toEqual([{ name: "Made area", rule: "§ 6", rings: [expect.any(Array)] }]); expect(a[0]!.rings[0]!.length).toBe(8);
  expect(() => [...features(gml([part(1, "x", [1, 2, 3])]))]).toThrow("no pairs of numbers");
});

const pointAt = (e: number, n: number) => { const [lon, lat] = degrees(e, n); return { type: "Point", coordinates: [lon, lat] }; };
test("marks come as one list in English words; a light's sectors are joined by its id, and one that is put out is left and counted", () => {
  const t = new Tally(), light = { geometry: pointAt(500000, 6600000), properties: { globalid: "{A}", klasse: "LB - Lykt", navn: "Made light", sjomerke_nr: "012345", karakter: "Iso WRG 6s", lys_hoyde: 12.5, rekkevidde_hvit: 7.1, rekkevidde_rod: 5, rekkevidde_gronn: 0, navigasjonsinstallasjon_eier: "nobody" } };
  const sector = (colour: string, from: number, to: number) => ({ geometry: null, properties: { fknavinst: "{A}", sektor_tekst: colour, retning_sektorlinje_1: from, retning_sektorlinje_2: to } });
  const buoy = { geometry: pointAt(500500, 6600500), properties: { globalid: "{B}", sjomerke_type: "Babord Lateralmerke", boye_form: "Stake", farge_1: "Rød", farge_2: "Udefinert", toppmerke_type: "Ingen", radar_reflektor: "Ja", refleks_farge: "Turkis" } };
  const out = { geometry: pointAt(500900, 6600900), properties: { globalid: "{C}", klasse: "LB - Lykt", s57_status: "Slukket" } }, rows = marks({ lights: [light, out], floodlit: [], fixed: [], floating: [buoy], sectors: [sector("G", 350, 20), sector("W", 20, 40), sector("R", 40, 90), sector("X", 1, 2), { geometry: null, properties: { fknavinst: "{Z}", sektor_tekst: "R", retning_sektorlinje_1: 1, retning_sektorlinje_2: 2 } }] }, t);
  expect(rows.length).toBe(2); const [a, b] = rows; expect(a).toEqual({ at: expect.any(Array), nr: "012345", name: "Made light", set: "light", kind: "LB", light: { says: "Iso WRG 6s", height: 12.5, range: { white: 7.1, red: 5 }, sectors: [["white", 20, 40], ["red", 40, 90], ["green", 350, 20]] } });
  expect(b).toEqual({ at: expect.any(Array), set: "floating", role: "port", shape: "Stake", colours: ["red"], radar: true }); expect(JSON.stringify(rows)).not.toContain("nobody");
  expect(t.leftOut).toMatchObject({ "lights the register marks as put out or removed": 1, "light sectors of a colour not read": 1, "light sectors whose light is not in the list": 1 }); expect(t.says().notRead).toEqual([["refleks_farge", "Turkis", 1], ["sektor_tekst", "X", 1]]);
  // seen from the south-east of the light (the light bears 315): no sector covers it; seen from due south (the light bears 0): green
  const from = (e: number, n: number): seaFile.At => { const [lon, lat] = degrees(e, n); return [Math.round(lon * 1e7), Math.round(lat * 1e7)]; }; expect(seaFile.seen(a!, from(500000, 6599000))).toBe("green"); expect(seaFile.seen(a!, from(499400, 6599000))).toBe("white"); expect(seaFile.seen(a!, from(501000, 6599000))).toBe("dark");
});
test("ferry quays, ramps and links are tied by the road database's own ids; a ramp without its quay is left", () => {
  const t = new Tally(), prop = (navn: string, verdi: unknown) => ({ navn, verdi }), quay = (id: number, name: string, e: number) => ({ id, egenskaper: [prop("Navn", name), prop("Driftsstatus", "Trafikkeres"), prop("Antall ferjelemmer", 2), prop("NSR_Stopplace_ID", "NSR:StopPlace:" + id), prop("Geometri, punkt", `POINT Z (${e} 6600000 2.1)`)], relasjoner: { foreldre: [{ type: { id: 770 }, vegobjekter: [30] }] } });
  const got = ferries([quay(10, "West quay", 500000), quay(11, "East quay", 510000)], [{ id: 30, egenskaper: [prop("Navn", "West - East"), prop("Sambandstype", "Riksvegferjesamband"), prop("Driftsstatus", "Helårssamband"), prop("FDB_Ferjesambands_Id", 99)], geometri: { wkt: "LINESTRING Z (500000 6600000 0, 505000 6600100 0, 510000 6600000 0)" }, relasjoner: { barn: [{ type: { id: 64 }, vegobjekter: [11, 10, 12] }] } }],
    [{ id: 20, egenskaper: [prop("Geometri, punkt", "POINT Z (500010 6600000 2)"), prop("Ferje til", "East"), prop("NSR_Quay_ID", "NSR:Quay:1")], relasjoner: { foreldre: [{ type: { id: 64 }, vegobjekter: [10] }] } }, { id: 21, egenskaper: [prop("Geometri, punkt", "POINT Z (1 2 3)")], relasjoner: { foreldre: [{ type: { id: 64 }, vegobjekter: [77] }] } }], t);
  expect(got.quays.map((q) => [q.id, q.name, q.state, q.ramps, q.stop])).toEqual([[10, "West quay", "in use", 2, "NSR:StopPlace:10"], [11, "East quay", "in use", 2, "NSR:StopPlace:11"]]); expect(got.ramps).toEqual([{ id: 20, quay: 10, at: expect.any(Array), stop: "NSR:Quay:1", to: "East" }]);
  expect(got.links).toEqual([{ id: 30, nr: 99, name: "West - East", kind: "national road", season: "all year", quays: [10, 11], lines: [expect.any(Array)] }]); expect(got.links[0]!.lines[0]!.length).toBe(6); expect(t.leftOut).toMatchObject({ "ferry ramps whose quay is not in the list": 1, "quays a ferry link names that are not in the list": 1 });
});
test("reference routes keep their way points and validity; the level grid keeps every value it has and makes none", () => {
  const t = new Tally(), r = routes([{ routenumber: "R1", fullname: "Made route", validityperiodstart: "2026-01-01T00:00:00Z", otherRouteLimitations: null }, { routenumber: "R2" }], [{ routeInfo: { vesselVoyage: "R1" }, waypoints: { waypoint: [{ position: { lat: 59, lon: 10 } }, { position: { lat: 59, lon: 10 } }, { position: { lat: 59.1, lon: 10.1 } }] } }], t);
  expect(r).toEqual([{ nr: "R1", name: "Made route", from: "2026-01-01", lines: [[100000000, 590000000, 101000000, 591000000]] }]); expect(t.leftOut["reference routes without way points"]).toBe(1);
  const values = [[undefined, 0.574, 0.581], [undefined, undefined, undefined], [1.2, undefined, 1.25]], g = { across: 3, down: 3, west: 4, north: 72, dLon: 0.01, dLat: 0.005, bands: 3, points: true, nothing: 9999.999, says: {}, at: (i: number, j: number) => values[j]?.[i] };
  expect(levelsOf(g, "made", t)).toEqual({ west: 40000000, north: 720000000, dLon: 100000, dLat: 50000, rows: [[0, 1, 57, 58], [2, 0, 120], [2, 2, 125]] }); expect(() => levelsOf({ ...g, points: false }, "made", t)).toThrow("stand for areas");
});
