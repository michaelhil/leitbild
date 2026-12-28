// The two flat maps of the ground: national metres (UTM 33, EPSG:25833), in which everything is placed, and Web Mercator metres
// (EPSG:3857), in which the height tiles are cut. Only functions of ./exact.ts, so a place has the same numbers in every engine.
import { asinh, atan, atanh, exp, sinCos, sinhCosh, tanh } from "./exact.ts";

/** Half the width of the Web Mercator world, m. */
export const HALF = Math.PI * 6378137;
const R = 6378137, RAD = Math.PI / 180, MIDDLE = 15 * RAD, EAST = 500000;
// The ellipsoid GRS80 and the transverse Mercator series of Krueger to the fourth order (Karney 2011, equations 12, 35 and 36).
const f = 1 / 298.257222101, e = Math.sqrt(f * (2 - f)), n = f / (2 - f), n2 = n * n, n3 = n2 * n, n4 = n3 * n;
const A = .9996 * R / (1 + n) * (1 + n2 / 4 + n4 / 64);
const THERE = [n / 2 - 2 * n2 / 3 + 5 * n3 / 16 + 41 * n4 / 180, 13 * n2 / 48 - 3 * n3 / 5 + 557 * n4 / 1440, 61 * n3 / 240 - 103 * n4 / 140, 49561 * n4 / 161280];
const BACK = [n / 2 - 2 * n2 / 3 + 37 * n3 / 96 - n4 / 360, n2 / 48 + n3 / 15 - 437 * n4 / 1440, 17 * n3 / 480 - 37 * n4 / 840, 4397 * n4 / 161280];
const wave = (c: readonly number[], sign: number, xi: number, eta: number): [number, number] => {
  let x = xi, y = eta;
  c.forEach((v, i) => { const k = 2 * (i + 1), [s, co] = sinCos(k * xi), [sh, ch] = sinhCosh(k * eta); x += sign * v * s * ch; y += sign * v * co * sh; });
  return [x, y];
};

/** Longitude and latitude, degrees, to national metres east and north. */
export const national = (lon: number, lat: number): [number, number] => {
  const [sin] = sinCos(lat * RAD), [t] = sinhCosh(atanh(sin) - e * atanh(e * sin)), [sl, cl] = sinCos(lon * RAD - MIDDLE);
  const [xi, eta] = wave(THERE, 1, atan(t / cl), asinh(sl / Math.sqrt(t * t + cl * cl)));
  return [EAST + A * eta, A * xi];
};
/** National metres to Web Mercator metres, exactly; `patches` below gives the same within a micrometre, much faster. */
export const mercator = (east: number, north: number): [number, number] => {
  const [xi, eta] = wave(BACK, -1, north / A, (east - EAST) / A), [s, c] = sinCos(xi), [sh] = sinhCosh(eta);
  const conformal = asinh(s / Math.sqrt(sh * sh + c * c)); let y = conformal;
  for (let i = 0; i < 8; i++) y = conformal + e * atanh(e * tanh(y));   // from the ellipsoid to the sphere: each round gains two digits
  return [R * (MIDDLE + atan(sh / c)), R * y];
};
/** Web Mercator metres to longitude and latitude, degrees. */
export const lonLat = (x: number, y: number): [number, number] => [x / R / RAD, (2 * atan(exp(y / R)) - Math.PI / 2) / RAD];

const SIDE = 1000, STEP = SIDE / 4;
/** Weights of five points a quarter apart at u = 0 to 4. */
const weights = (u: number, w: Float64Array) => {
  const b = u - 1, c = u - 2, d = u - 3, g = u - 4;
  w[0] = b * c * d * g / 24; w[1] = -u * c * d * g / 6; w[2] = u * b * d * g / 4; w[3] = -u * b * c * g / 6; w[4] = u * b * c * d / 24;
};
/** `mercator`, fast: every square kilometre of the national grid keeps 5 x 5 exact points and goes between them by one polynomial.
 *  A point is always read through the square it lies in, so whoever asks gets the same bits. The answer is in `out`: x, y. */
export const patches = (keep = 64) => {
  const all = new Map<number, Float64Array>(), we = new Float64Array(5), wn = new Float64Array(5), out = new Float64Array(2);
  let last = NaN, now: Float64Array = new Float64Array(0);
  return (east: number, north: number) => {
    const i = Math.floor(east / SIDE), j = Math.floor(north / SIDE), key = j * 65536 + i;
    if (key !== last) {
      let p = all.get(key);
      if (!p) {
        p = new Float64Array(50);
        for (let b = 0; b < 5; b++) for (let a = 0; a < 5; a++) { const [x, y] = mercator(i * SIDE + a * STEP, j * SIDE + b * STEP), k = 2 * (b * 5 + a); p[k] = x; p[k + 1] = y; }
        for (let k = 48; k > 0; k -= 2) { p[k]! -= p[0]!; p[k + 1]! -= p[1]!; }   // from the corner: small numbers keep their digits
        if (all.size >= keep) all.delete(all.keys().next().value!);
        all.set(key, p);
      }
      last = key; now = p;
    }
    weights((east - i * SIDE) / STEP, we); weights((north - j * SIDE) / STEP, wn);
    let x = 0, y = 0;
    for (let b = 0, k = 0; b < 5; b++) for (let a = 0; a < 5; a++, k += 2) if (k) { const w = we[a]! * wn[b]!; x += w * now[k]!; y += w * now[k + 1]!; }
    out[0] = now[0]! + x; out[1] = now[1]! + y;
    return out;
  };
};
