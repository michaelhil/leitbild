// Places on the street: metres east and north of the place's middle (the architecture's frame: east, north, up; heading 0 = east, to
// the left). The world stores x east and z SOUTH of its middle. Longitude and latitude only for whatever speaks them (a link, a router).
export type XY = readonly [number, number];
/** The place's frame: its middle in UTM metres (EPSG:25832, zone 32). */
export interface Frame { grid: string; e: number; n: number; turnDeg?: number; side?: number }

/** The world's stored (x, z south) to (east, north). */
export const fromWorld = (p: readonly number[]): XY => [p[0]!, -p[1]!];
export const dist = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Heading of a step from a to b: radians, 0 = east, counter-clockwise. */
export const heading = (a: XY, b: XY) => Math.atan2(b[1] - a[1], b[0] - a[0]);
/** Smallest signed turn from heading a to heading b, -π..π; positive = to the left. */
export const turn = (a: number, b: number) => { let d = b - a; if (d > 100 || d < -100) d %= 2 * Math.PI; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

/** Longitude/latitude to UTM metres (ETRS89 ~ WGS84), Krueger series. */
export const toUtm = (lon: number, lat: number, zone = 32): [number, number] => {
  const a = 6378137, f = 1 / 298.257222101, n = f / (2 - f), A = a / (1 + n) * (1 + n ** 2 / 4 + n ** 4 / 64);
  const al = [n / 2 - 2 * n ** 2 / 3 + 5 * n ** 3 / 16, 13 * n ** 2 / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240];
  const p = lat * Math.PI / 180, l = (lon - (zone * 6 - 183)) * Math.PI / 180, e = 2 * Math.sqrt(n) / (1 + n);
  const t = Math.sinh(Math.atanh(Math.sin(p)) - e * Math.atanh(e * Math.sin(p)));
  const xi = Math.atan2(t, Math.cos(l)), eta = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t));
  let x = eta, y = xi;
  al.forEach((v, i) => { const k = 2 * (i + 1); x += v * Math.cos(k * xi) * Math.sinh(k * eta); y += v * Math.sin(k * xi) * Math.cosh(k * eta); });
  return [500000 + 0.9996 * A * x, 0.9996 * A * y];
};
/** UTM back to longitude/latitude, by Newton steps on toUtm (good to a millimetre). */
export const fromUtm = (e: number, n: number, zone = 32): [number, number] => {
  let lon = zone * 6 - 183, lat = n / 111200;
  for (let k = 0; k < 8; k++) { const [e1, n1] = toUtm(lon, lat, zone); lat += (n - n1) / 111200; lon += (e - e1) / (111320 * Math.cos(lat * Math.PI / 180)); }
  return [lon, lat];
};
export const lonLatOf = (f: Frame, [east, north]: XY): [number, number] => fromUtm(f.e + east, f.n + north);
export const fromLonLat = (f: Frame, lon: number, lat: number): XY => { const [e, n] = toUtm(lon, lat); return [e - f.e, n - f.n]; };
