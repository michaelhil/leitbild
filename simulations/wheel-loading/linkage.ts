// Where the bucket stands for each place of the two rods. ONLY until the model has its own tables of the same linkage: then this file goes, and the
// run reads the model's. Closed form from the angles of boom and bucket to the rod; the pins are fitted to the maker's table (mm, front axle's middle).
const P = { O: [-960, 1475], P: [-984.8, 873.7], E: [-929.5, 1239.3], R: 3240, C: [1697.2, -51.9], D: [1342.8, 326.7], B: [2927.5, -74.4], DG: 888.3, DF: 439.3, bend: 8.8, GH: 1406.4, HI: 400.8, IJ: 348.7, kink: .2, BI: 629.8, AJ: 497.9, floor: 65.9, lift: 1403.3, tilt: 968.8, stroke: 455, back: 79.5, dump: -93.4 } as const;
const RAD = Math.PI / 180, { hypot, cos, sin, atan2, acos } = Math; type V = readonly [number, number];
const rot = ([u, v]: V, t: number): V => [u * cos(t) - v * sin(t), u * sin(t) + v * cos(t)], add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1]], far = (a: V, b: V) => hypot(a[0] - b[0], a[1] - b[1]);
const meet = (a: V, r: number, b: V, s: number): V => { const dx = b[0] - a[0], dy = b[1] - a[1], L = hypot(dx, dy), k = (r * r - s * s + L * L) / (2 * L), h = Math.sqrt(Math.max(0, r * r - k * k)); return [a[0] + (dx * k - dy * h) / L, a[1] + (dy * k + dx * h) / L]; };
const boomAt = (lift: number) => { const d: V = [P.P[0] - P.O[0], P.P[1] - P.O[1]], a = hypot(...d), c = hypot(...P.C), l = P.lift + lift * 1000; return atan2(d[1], d[0]) + acos((a * a + c * c - l * l) / (2 * a * c)) - atan2(P.C[1], P.C[0]); };
/** The tilt rod, m out, that this boom and bucket angle ask for. */
function rod(boom: number, bucket: number) {
  const on = (v: V) => add(P.O, rot(v, boom)), J = add(on([P.R, 0]), rot([P.AJ, 0], bucket + P.floor * RAD)), I = meet(on(P.B), P.BI, J, P.IJ), H = add(I, rot([P.HI, 0], atan2(J[1] - I[1], J[0] - I[0]) + Math.PI + P.kink * RAD)), D = on(P.D), G = meet(D, P.DG, H, P.GH);
  return (far(add(D, rot([P.DF, 0], atan2(G[1] - D[1], G[0] - D[0]) - Math.PI - P.bend * RAD)), P.E) - P.tilt) / 1000;
}
export interface Arms { /** The boom's angle, and the bucket's pins: ahead of the joint in the middle and above the ground, m. */ boom: number; x: number; z: number; /** The tilt rod at its stops. */ least: number; most: number; /** The bucket's angle, rolled back is more. */ tilt: number }
const LIFTS = 48, TILTS = 64, boom: number[] = [], least: number[] = [], most: number[] = [], tilts: number[][] = [];
for (let i = 0; i <= LIFTS; i++) {
  const b = boomAt(.768 * i / LIFTS), row: number[] = [], find = (t: number) => { let lo = b + P.dump * RAD, hi = b + P.back * RAD; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (rod(b, m) < t) lo = m; else hi = m; } return (lo + hi) / 2; };
  boom.push(b); least.push(Math.max(0, rod(b, b + P.dump * RAD))); most.push(Math.min(P.stroke / 1000, rod(b, b + P.back * RAD))); for (let k = 0; k <= TILTS; k++) row.push(find(least[i]! + (most[i]! - least[i]!) * k / TILTS)); tilts.push(row);
}
export function arms(lift: number, tilt: number): Arms {
  const f = Math.max(0, Math.min(LIFTS - 1e-9, lift / .768 * LIFTS)), i = Math.floor(f), u = f - i, mix = (a: readonly number[]) => a[i]! + (a[i + 1]! - a[i]!) * u, b = mix(boom), lo = mix(least), hi = mix(most);
  const g = Math.max(0, Math.min(TILTS - 1e-9, (tilt - lo) / (hi - lo) * TILTS)), k = Math.floor(g), w = g - k, row = (r: readonly number[]) => r[k]! + (r[k + 1]! - r[k]!) * w;
  return { boom: b, x: (1850 + P.O[0] + P.R * cos(b)) / 1000, z: (860 + P.O[1] + P.R * sin(b)) / 1000, least: lo, most: hi, tilt: row(tilts[i]!) + (row(tilts[i + 1]!) - row(tilts[i]!)) * u };
}
