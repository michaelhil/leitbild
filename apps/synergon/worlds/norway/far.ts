// The far land: the ground out to the horizon, made at once from a few coarse height tiles (no map facts), as one mesh of rings round a visitor, the
// farther the wider. It lies under the squares until they stand and beyond them for good (./horizon.ts draws it). A builder makes it (./builder.ts).
import type { Heights, Tiles } from "../../packages/ground/heights.ts"; import { hash } from "./region.ts";
/** Plain arrays for the graphics card: metres east, up and south of the middle; normals and colours four bytes a point. */
export interface Far { /** Its middle on the national grid. */ at: [east: number, north: number]; pos: Float32Array; nor: Int8Array; col: Uint8Array; idx: Uint32Array; /** Points round each ring. */ round: number }
/** The height tiles for one far land. The page never waits for its far land: few are asked for at a time, so that the ground close by always has a connection free,
 *  each of them once, and after the first that fails none (./country.ts asks for the land again later). */
export function once(base: string, atOnce = 3, silent = 5000): Tiles {
  let free = atOnce; const wait: (() => void)[] = [], stop = new AbortController();
  return async (z, x, y) => {
    if (free) free--; else await new Promise<void>((go) => wait.push(go));
    try { stop.signal.throwIfAborted(); const f = `${base}/${z}/${x}/${y}.webp`, r = await fetch(f, { signal: AbortSignal.any([stop.signal, AbortSignal.timeout(silent)]) }); if (r.status === 404 || r.status === 204) return undefined; if (r.status !== 200) throw new Error(`${f}: answer ${r.status}`); return new Uint8Array(await r.arrayBuffer()); }
    catch (e) { stop.abort(e); throw e; } finally { const next = wait.shift(); if (next) next(); else free++; }
  };
}
/** Points round each ring, and on a computer with few cores; metres from the middle to the first ring and to the last. */
export const ROUND = 768, FEW = 256, INNER = 12, OUTER = 45000;
/** Which level of heights is read out to where, m: a cell of it is about as wide as a ring's points lie apart there. */
const TIERS = [[3000, 12], [15000, 10], [OUTER, 9]] as const;
/** How much farther out each ring lies than the one before: near, and beyond the squares, where the ridges are what one sees. */
const GROWS = [1.06, 1.024] as const, NEAR = 1000;
export const rings = (outer = OUTER) => { const r = [INNER]; while (r.at(-1)! < outer) r.push(Math.min(outer, r.at(-1)! * (r.at(-1)! < NEAR ? GROWS[0] : GROWS[1]))); return r; };
/** m from the middle within which it lies a little lower than the ground: beside a square that stands no gap opens under its edge. */ const SUNK = 5000;
/** Metres: the sea as it was surveyed lies lower than this (./water.ts), and is drawn at this height. */ const SEA = .35, LIES = .42;
type C3 = readonly [number, number, number];
/** Linear colours, as the ground of the squares has them from afar (./squares.ts `tone`); wood as its crowns look together. */
const TONE = { sea: [.037, .058, .050], wood: [.040, .054, .024], field: [.128, .138, .052], open: [.105, .110, .048], rock: [.105, .103, .092], snow: [.62, .65, .70] } satisfies Record<string, C3>;
/** Metres above the sea where the woods end: highest inland in the south, lower to the north and at the coast. */
export const treeLine = (east: number, north: number) => { const up = (north - 6_450_000) / 1000, inland = Math.max(0, Math.min(1, (east - up * .45 + 40_000) / 180_000)); return Math.max(150, 620 + 480 * inland - Math.max(0, up - 200) * .62); };
/** What lies on a place, told by its height and how steep it is alone. `lot`: a slow change from place to place, 0 to 1. */
export function tone(up: number, steep: number, line: number, lot: number): C3 {
  const mix = (a: C3, b: C3, t: number): C3 => { const k = Math.max(0, Math.min(1, t)); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
  const low = mix(TONE.wood, TONE.field, (.09 - steep) * 14 * lot - .1), high = mix(TONE.open, TONE.rock, (up - line) / 500 + (lot - .5) * .6), c = mix(low, high, (up - line) / 90 + (lot - .5));
  return mix(mix(c, TONE.rock, (steep - .95 + (lot - .5) * .5) * 2.5), TONE.snow, (up - line - 750) / 160 - steep * 1.2 + (lot - .5) * 1.5);
}
const slow = (e: number, n: number, size: number) => { const x = e / size, y = n / size, i = Math.floor(x), j = Math.floor(y), s = x - i, t = y - j, u = s * s * (3 - 2 * s), v = t * t * (3 - 2 * t); return (hash(i, j, 61) * (1 - u) + hash(i + 1, j, 61) * u) * (1 - v) + (hash(i, j + 1, 61) * (1 - u) + hash(i + 1, j + 1, 61) * u) * v; };
export async function farLand(heights: Pick<Heights, "over">, at: [number, number], outer = OUTER, round = ROUND): Promise<Far> {
  const [E, N] = at, R = rings(outer), n = R.length * round, up = new Float32Array(n), pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4), sin = Array.from({ length: round }, (_, k) => Math.sin(k / round * 2 * Math.PI)), cos = Array.from({ length: round }, (_, k) => Math.cos(k / round * 2 * Math.PI));
  const read = await Promise.all(TIERS.map(([to, level]) => { const r = Math.min(to, outer) * 1.03; return heights.over([E - r, N - r, E + r, N + r], level); })), of = (r: number) => read[TIERS.findIndex(([to]) => r <= to)]!, cell = (r: number) => 40075017 / 2 ** TIERS.find(([to]) => r <= to)![1] / 512 / 2;
  R.forEach((r, a) => { const h = of(r); for (let k = 0; k < round; k++) up[a * round + k] = h(E + sin[k]! * r, N + cos[k]! * r); });
  // Still water: the tiles have their heights in steps, half a metre at level 12 and a whole one farther out, and a lake between two of them lies on both. Land is never so level all round.
  const still = new Uint8Array(n); R.forEach((r, a) => { const h = of(r), c = cell(r) * 4, step = r <= TIERS[0]![0] ? .51 : 1.01; for (let k = 0; k < round; k++) { const e = E + sin[k]! * r, m = N + cos[k]! * r, y = up[a * round + k]!; let lo = y, hi = y; for (const o of [a * round + (k + 1) % round, a * round + (k + round - 1) % round, Math.max(0, a - 1) * round + k, Math.min(R.length - 1, a + 1) * round + k]) { const v = up[o]!; lo = Math.min(lo, v); hi = Math.max(hi, v); }   // what is read already tells most of the land
    for (let q = 0; q < 8 && hi - lo < step; q++) { const v = h(e + sin[q * round / 8]! * c, m + cos[q * round / 8]! * c); lo = Math.min(lo, v); hi = Math.max(hi, v); } if (hi - lo < step) still[a * round + k] = 1; } });
  R.forEach((r, a) => { const h = of(r), A = Math.max(0, a - 1), B = Math.min(R.length - 1, a + 1), wide = r * 4 * Math.PI / round; for (let k = 0; k < round; k++) {
    const p = a * round + k, y = up[p]!, s = sin[k]!, o = cos[k]!, e = E + s * r, m = N + o * r, out = (up[B * round + k]! - up[A * round + k]!) / (R[B]! - R[A]!), turn = (up[a * round + (k + 1) % round]! - up[a * round + (k + round - 1) % round]!) / wide;
    const sea = y < SEA, wet = sea || still[p] === 1 || [[a, k + 1], [a, k + round - 1], [A, k], [B, k]].some(([b, q]) => { const o = b! * round + q! % round; return still[o] === 1 && Math.abs(up[o]! - y) < .1; });   // and its shore, as high as it
    /* how steep the hillside is, not the bank or the terrace on it */ const lies = r < 2500 ? Math.hypot(h(e + 45, m) - h(e - 45, m), h(e, m + 45) - h(e, m - 45)) / 90 : Math.hypot(out, turn);
    const gx = wet ? 0 : -(out * s + turn * o), gz = wet ? 0 : out * o - turn * s, l = 127 / Math.hypot(gx, 1, gz); pos[p * 3] = s * r; pos[p * 3 + 1] = (sea ? LIES : y) - (wet ? .3 : 1.5 + 4 * Math.hypot(out, turn)) * Math.max(0, Math.min(1, (SUNK - r) / 1000)); pos[p * 3 + 2] = -o * r; nor[p * 4] = gx * l; nor[p * 4 + 1] = l; nor[p * 4 + 2] = gz * l;
    const t = wet ? TONE.sea : tone(y, lies, treeLine(e, m), slow(e, m, 900) * .6 + slow(e, m, 210) * .4); for (let q = 0; q < 3; q++) col[p * 4 + q] = Math.round(Math.sqrt(t[q]!) * 255); col[p * 4 + 3] = wet ? 255 : 0;   // the last one: it shines as water
  } });
  // from the farthest ring to the nearest: where two ridges are too far off for the depth to tell them apart, the nearer one is drawn last and stays
  const idx = new Uint32Array(((R.length - 1) * 2 + 1) * round * 3); let i = 0; for (let a = R.length - 2; a >= 0; a--) for (let k = 0; k < round; k++) { const l = (k + 1) % round, p = a * round + k, q = a * round + l, P = p + round, Q = q + round; idx[i++] = p; idx[i++] = Q; idx[i++] = P; idx[i++] = p; idx[i++] = q; idx[i++] = Q; } for (let k = 1; k < round - 1; k++) { idx[i++] = 0; idx[i++] = k + 1; idx[i++] = k; }   // the innermost ring is filled as a fan
  return { at, round, pos, nor, col, idx: idx.slice(0, i) };
}
