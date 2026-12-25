// Water: the sea, lakes and rivers as one kind of thing. The survey saw the water's surface, not its bed. So the surface is read from the
// survey where the map has water, as a net of 10 m that follows a river downhill and lies flat on a lake, and the ground beneath it is
// taken down, so that the shore runs where the map draws it. Each point of the net reads only 15 m round it: neighbours agree.
import { SIDE } from "./facts.ts"; import { at, far, S, sheet } from "./region.ts";
/** Metres between two points of the net, and how far each looks for water. */
const STEP = 10, NEAR = 15, N = SIDE / STEP + 1, SEA = .35;
/** The map has no sea: what the survey saw lower than SEA is taken for it. The sea itself was seen down to -1.4 m, at low tide; ground lower than PIT is a dry pit, as the ramp of a tunnel.
 *  The low ground joined to it is dry too: as far as REACH m (less than a square's halo, so that neighbours agree) through what lies lower than FLOOR, and then its slope, RIM m wide. */
const PIT = -1.5, FLOOR = -.25, REACH = 90, RIM = 4;
/** Where the sea is: 1 for each cell the survey saw as low as that, but for dry pits. */
export function sea(raw: Float32Array): Uint8Array {
  const out = sheet(); let at: number[] = []; for (let c = 0; c < S * S; c++) { const h = raw[c]!; if (h < PIT) at.push(c); else if (h < SEA) out[c] = 1; }
  const spread = (under: number, steps: number) => { for (let k = 0; k < steps && at.length; k++) { const next: number[] = []; for (const c of at) { const x = c % S; for (const n of [x ? c - 1 : -1, x < S - 1 ? c + 1 : -1, c - S, c + S]) if (n >= 0 && n < S * S && out[n] && raw[n]! < under) { out[n] = 0; next.push(n); } } at = next; } };
  if (!at.length) return out; spread(FLOOR, REACH); at = []; for (let c = 0; c < S * S; c++) if (raw[c]! < SEA && !out[c]) at.push(c); spread(SEA, RIM); return out;
}
/** The net as a mesh. */
export interface Water { pos: Float32Array; idx: Uint32Array }
/** Lowers `bed` under water (not under a road) and returns the surface above it. `raw`: the heights as surveyed; `wet`: where the map or the sea has water. */
export function water(raw: Float32Array, wet: Uint8Array, road: Uint8Array, bed: Float32Array): Water {
  const M = S / STEP + 1, level = new Float32Array(M * M).fill(NaN);   // over the halo too: the ground there must be the neighbour's
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { let low = Infinity; for (let z = Math.max(0, j * STEP - NEAR); z < Math.min(S, j * STEP + NEAR); z++) for (let x = Math.max(0, i * STEP - NEAR); x < Math.min(S, i * STEP + NEAR); x++) if (wet[z * S + x]) low = Math.min(low, raw[z * S + x]!); if (low < 1e9) level[j * M + i] = low < SEA ? .42 : low + .05; }
  const dry = sheet(); for (let c = 0; c < S * S; c++) dry[c] = wet[c] ? 0 : 1; const shore = far(dry);
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) { const c = z * S + x; if (!wet[c] || road[c] || raw[c]! < SEA) continue;
    const u = (x + .5) / STEP, v = (z + .5) / STEP, i = Math.min(M - 2, Math.floor(u)), j = Math.min(M - 2, Math.floor(v)), p = u - i, q = v - j, k = j * M + i, h = (level[k]! * (1 - p) + level[k + 1]! * p) * (1 - q) + (level[k + M]! * (1 - p) + level[k + M + 1]! * p) * q;
    if (bed[c]! < h + 2) bed[c] = Math.min(bed[c]!, h - Math.min(1.2, .25 + .12 * shore[c]!)); }   // a bank higher than that is a bank, wherever the map has its line
  const pos: number[] = [], idx: number[] = [], of = new Int32Array(N * N).fill(-1), skip = (S - SIDE) / 2 / STEP;
  const point = (i: number, j: number) => { const k = j * N + i; if (of[k]! < 0) { of[k] = pos.length / 3; pos.push(i * STEP - SIDE / 2, level[(j + skip) * M + i + skip]!, j * STEP - SIDE / 2); } return of[k]!; };
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { let some = false; for (let z = 0; z < STEP && !some; z++) for (let x = 0; x < STEP; x++) if (wet[at(i * STEP - SIDE / 2 + x + .5, j * STEP - SIDE / 2 + z + .5)]) { some = true; break; } if (!some) continue; const a = point(i, j), b = point(i + 1, j), c = point(i, j + 1), d = point(i + 1, j + 1); idx.push(a, c, d, a, d, b); }
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) };
}
