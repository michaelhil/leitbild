import { expect, test } from "bun:test";
import { anchorAt, fromGrid, moved, toGrid, wayFromGrid, wayToGrid } from "./anchor.ts";
import { lonLat, mercator, national } from "./frame.ts";
import { Heights } from "./heights.ts";
import { madeTile } from "./made-tiles.ts";

// The ground itself, reckoned here with the engine's own maths: the GRS80 ellipsoid and the plane that touches it at a point.
const D = Math.PI / 180, e2 = (2 - 1 / 298.257222101) / 298.257222101, space = (lon: number, lat: number) => { const s = Math.sin(lat * D), c = Math.cos(lat * D), n = 6378137 / Math.sqrt(1 - e2 * s * s); return [n * c * Math.cos(lon * D), n * c * Math.sin(lon * D), n * (1 - e2) * s] as const; };
const plane = (lon: number, lat: number, lo: number, la: number) => { const o = space(lon, lat), p = space(lo, la), x = p[0] - o[0], y = p[1] - o[1], z = p[2] - o[2], sl = Math.sin(lon * D), cl = Math.cos(lon * D), sp = Math.sin(lat * D), cp = Math.cos(lat * D); return [cl * y - sl * x, cp * z - sp * (cl * x + sl * y)] as const; };
const PLACES = { Halden: [11.39, 59.12], Bergen: [5.32, 60.39], Vardo: [31.1, 70.37], Lindesnes: [7.05, 57.98], "North Cape": [25.78, 71.17], Trondheim: [10.4, 63.43] } as const;
const ring = (km: number, f: (lon: number, lat: number, lo: number, la: number) => void) => { for (const [lon, lat] of Object.values(PLACES)) for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; f(lon, lat, lon + km * Math.cos(a) / (111.32 * Math.cos(lat * D)), lat + km * Math.sin(a) / 111.32); } };

test("a place in the scene and the same place in the grid: within 1 cm as far as 5 km from the anchor, 2 cm at 10 km, both ways", () => {
  for (const [km, most] of [[.05, .001], [1, .01], [3, .01], [5, .01], [10, .02]] as const) { let there = 0, back = 0; ring(km, (lon, lat, lo, la) => { const a = anchorAt(lon, lat), w = plane(lon, lat, lo, la), g = national(lo, la), t = toGrid(a, ...w), b = fromGrid(a, ...g); there = Math.max(there, Math.hypot(t[0] - g[0], t[1] - g[1])); back = Math.max(back, Math.hypot(b[0] - w[0], b[1] - w[1])); }); expect(there).toBeLessThan(most); expect(back).toBeLessThan(most); }
});
test("there and back is the same place to a hundredth of a millimetre, and so is a direction", () => {
  for (const km of [1, 5, 10]) ring(km, (lon, lat, lo, la) => { const a = anchorAt(lon, lat), w = plane(lon, lat, lo, la), g = toGrid(a, ...w), b = fromGrid(a, ...g), v = wayFromGrid(a, ...g, ...wayToGrid(a, ...w, 3, 4)); expect(Math.hypot(b[0] - w[0], b[1] - w[1])).toBeLessThan(1e-5); expect(Math.hypot(v[0] - 3, v[1] - 4)).toBeLessThan(1e-7); });
});
test("directions and lengths are the ground's, not the grid's: a kilometre north is a kilometre, and north is true north", () => {
  ring(0, (lon, lat) => { const a = anchorAt(lon, lat), [e, n] = national(lon, lat + 1e-5), [dx, dy] = wayFromGrid(a, a.east, a.north, e - a.east, n - a.north); expect(Math.abs(Math.atan2(dx, dy) / D)).toBeLessThan(1e-4); const l = plane(lon, lat, lon, lat + 1e-5)[1]; expect(Math.abs(dy / l - 1)).toBeLessThan(1e-7); });
});
test("a long drive takes a new anchor and nothing jumps: the same spot, heading, speed and ground height from both", async () => {
  const [lon, lat] = PLACES.Bergen, a = anchorAt(lon, lat), b = anchorAt(lon + .3, lat + .08);   // 18 km apart
  const there = { east: 8300.25, north: 4400.5, de: 19.2, dn: -11.1 }, then = moved(a, b, there), back = moved(b, a, then); expect(Math.hypot(back.east - there.east, back.north - there.north)).toBeLessThan(1e-5); expect(Math.hypot(back.de - there.de, back.dn - there.dn)).toBeLessThan(1e-6);
  expect(Math.abs(Math.hypot(then.de, then.dn) / Math.hypot(there.de, there.dn) - 1)).toBeLessThan(3e-6);   // the speed on the ground stays, but for the ground's roundness against a flat plane
  const ga = toGrid(a, there.east, there.north), gb = toGrid(b, then.east, then.north), rough = (x: number, y: number) => 300 + 80 * Math.sin(x / 60) * Math.cos(y / 45), g = new Heights(async (z, x, y) => z > 15 ? undefined : madeTile(z, x, y, rough)), at = await g.over([ga[0] - 50, ga[1] - 50, ga[0] + 50, ga[1] + 50], 15); expect(Math.abs(at(...ga) - at(...gb))).toBeLessThan(1e-4);
});
test("the anchor's own point is the national one", () => { for (const [lon, lat] of Object.values(PLACES)) { const a = anchorAt(lon, lat); expect(toGrid(a, 0, 0)).toEqual(national(lon, lat)); const [lo, la] = lonLat(...mercator(a.east, a.north)); expect(Math.abs(lo - lon) + Math.abs(la - lat)).toBeLessThan(1e-9); } });
