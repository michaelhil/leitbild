// The ground under the roads. The survey sees a road where it really runs; the map's line lies a few metres off it, and the width as drawn is a
// rule's. So the survey's fall across a road as drawn is often that of the bank or the ditch beside it. Here a road gets ground of its own, level
// across, and what that moved runs out beyond it into the land. One rule for streets, junctions, hairpins and drives. Every square that sees a
// road lays it the same, to the bit: places are whole centimetres, weights and heights whole numbers, so the order of the roads never counts.
import { HALO, SIDE, type RoadFact } from "./facts.ts"; import { S } from "./region.ts"; import { WIDE } from "./ways.ts";
/** m beyond a road's edge that the ground is still the road's own: a height is read from places up to 1.41 m off. */
export const STRIP = 1.5;
/** m beyond a road's edge that its line still counts: a street's height is the mean over about 10 m of it. */
const REACH = 3.5;
/** What a road moved its ground by shrinks by a metre in this many metres beyond it. */
const OUT = 4;
/** Half a road's width as drawn, m; 0 for what is no road. */
export const halfOf = (r: { kind: string; service?: string }) => r.service === "driveway" ? 1.5 : (WIDE[r.kind] ?? 0) / 2;
/** What gets ground of its own, and how: half its width (0: none), m beyond that which is still its own, m beyond which its line still counts, and, where it matters, how far a height on a line may lie from a cell's own to count for it. */
export interface Laid { half: (r: RoadFact) => number; strip: number; reach: number; within?: number }
const STREETS: Laid = { half: halfOf, strip: STRIP, reach: REACH };
/** Rails lie evener than a road: over some 25 m of them. A track on a bank or behind a wall beside another says nothing of that one's height. */
export const RAILS: Laid = { half: (r) => r.kind === "rail" ? 1.25 : 0, strip: .9, reach: 12, within: 1 };
/** The roads' own ground: which cells (rows from the north, a cell a metre) and how high. The height of a cell is the mean of the survey on the
 * roads' lines round it, read about every metre, the nearer the heavier: on an even climb the places ahead and behind cancel out, so a road lies
 * level across, and where roads meet there is one surface. At a bridge the road's ground goes on 2 m under the deck and ends straight across
 * (`meet` in ./make.ts lays it to the deck); at a tunnel's mouth it ends where the road does, and the hill begins. */
export function lay(roads: readonly RoadFact[], survey: Float32Array, { half, strip, reach: beyond, within }: Laid = STREETS): { own: Uint8Array; high: Float32Array } {
  const own = new Uint8Array(S * S), high = new Float32Array(S * S), sum = new Float64Array(S * S), all = new Float64Array(S * S), most = (S - 1) * 100 - 1, key = (l: ArrayLike<number>, k: number) => l[k * 2]! + "," + l[k * 2 + 1]!;
  // a place in whole centimetres from the square's south-west corner; the survey there in whole millimetres
  const read = (e: number, n: number) => { const u = Math.max(0, Math.min(most, e + HALO * 100 - 50)), v = Math.max(0, Math.min(most, (SIDE + HALO) * 100 - 50 - n)), i = Math.floor(u / 100), j = Math.floor(v / 100), a = (u - i * 100) / 100, b = (v - j * 100) / 100, c = j * S + i; return Math.round(((survey[c]! * (1 - a) + survey[c + 1]! * a) * (1 - b) + (survey[c + S]! * (1 - a) + survey[c + S + 1]! * a) * b) * 1000); };
  const stops = new Map<string, number>(); for (const r of roads) if ((r.bridge || r.tunnel) && (half === halfOf ? WIDE[r.kind] : half(r))) for (const k of [0, r.line.length / 2 - 1]) stops.set(key(r.line, k), Math.max(stops.get(key(r.line, k)) ?? 0, r.bridge ? 200 : 0));
  // every metre along the lines: first which cells are the roads' own, then their heights; `row`: the cells of a row within `reach` of a place
  const west = (x: number) => Math.max(0, Math.ceil((x - 50) / 100) + HALO), east = (x: number) => Math.min(S - 1, Math.floor((x - 50) / 100) + HALO), centre = (j: number) => (SIDE + HALO - 1 - j) * 100 + 50;
  const rows = (x: number, y: number, reach: number, row: (j: number, oy: number, i0: number, i1: number) => void) => { for (let j = Math.max(0, SIDE + HALO - 1 - Math.floor((y + reach - 50) / 100)), end = Math.min(S - 1, SIDE + HALO - 1 - Math.ceil((y - reach - 50) / 100)); j <= end; j++) { const oy = centre(j) - y, w = Math.sqrt(reach * reach - oy * oy); row(j, oy, west(x - w), east(x + w)); } };
  const laid = roads.filter((r) => !r.bridge && !r.tunnel && half(r) && r.line.length > 3), walk = (l: ArrayLike<number>, at: (x: number, y: number, weight: number) => void) => { for (let k = 1; k < l.length / 2; k++) { const ax = l[k * 2 - 2]!, ay = l[k * 2 - 1]!, dx = l[k * 2]! - ax, dy = l[k * 2 + 1]! - ay, L = Math.sqrt(dx * dx + dy * dy); if (!L) continue; const m = Math.max(1, Math.round(L / 100)), part = Math.max(1, Math.round(L / m)); for (let q = 0; q <= m; q++) at(ax + Math.round(dx * q / m), ay + Math.round(dy * q / m), q && q < m ? 2 * part : part); } };
  for (const r of laid) { const l = r.line, n = l.length / 2, near = Math.round((half(r) + strip) * 100), ends: [number, number, number, number, number][] = [];
    for (const [k, q] of [[0, 1], [n - 1, n - 2]] as const) { const past = stops.get(key(l, k)); if (past === undefined) continue; const x = l[k * 2]!, y = l[k * 2 + 1]!, dx = x - l[q * 2]!, dy = y - l[q * 2 + 1]!; ends.push([x, y, dx, dy, past * Math.sqrt(dx * dx + dy * dy)]); }
    walk(l, (x, y) => { const cut = ends.filter((e) => Math.abs(e[0] - x) < 2 * near && Math.abs(e[1] - y) < 2 * near); rows(x, y, near, cut.length ? (j, _, i0, i1) => { for (let i = i0; i <= i1; i++) if (!cut.some((e) => ((i - HALO) * 100 + 50 - e[0]) * e[2] + (centre(j) - e[1]) * e[3] > e[4])) own[j * S + i] = 1; } : (j, _, i0, i1) => { if (i0 <= i1) own.fill(1, j * S + i0, j * S + i1 + 1); }); }); }
  for (const r of laid) { const reach = Math.round((half(r) + beyond) * 100), R2 = reach * reach; walk(r.line, (x, y, weight) => { const h = read(x, y); rows(x, y, reach, (j, oy, i0, i1) => { for (let i = i0, c = j * S + i0; i <= i1; i++, c++) if (own[c] && (within === undefined || Math.abs(survey[c]! - h / 1000) <= within)) { const ox = (i - HALO) * 100 + 50 - x, u = 1 - (ox * ox + oy * oy) / R2, w = Math.round(u * u * 1024) * weight; sum[c]! += w * h; all[c]! += w; } }); }); }
  for (let c = 0; c < S * S; c++) if (own[c]) { if (all[c]) high[c] = sum[c]! / all[c]! / 1000; else own[c] = 0; }
  return { own, high };
}
/** What the roads moved their own ground by runs out beyond it: the bank is the land's own slope, steeper or gentler by 1 in OUT, as far out as
 * the move needs, but never higher than the road that it holds up, nor is a cut dug below its road. Where the moves of two places reach one, the
 * larger counts; up and down add. `land`: the ground before the roads were laid, `bed`: with them, changed here; `still`: the ground over a
 * tunnel and the map's water, which are never moved: a bank ends at the shore, as a quay does. */
export function runOut(own: Uint8Array, land: Float32Array, bed: Float32Array, still: Uint8Array) {
  const one = Math.round(1000 / OUT), slant = Math.round(1414 / OUT), mm = (v: number) => Math.round(v * 1000);
  for (const way of [1, -1]) { const move = new Int32Array(S * S), road = new Int32Array(S * S); for (let c = 0; c < S * S; c++) if (own[c]) { road[c] = mm(bed[c]!) * way; move[c] = Math.max(0, road[c]! - mm(land[c]!) * way); }
    const from = (c: number, a: number, b: number) => { let most = move[c]!; if (own[c] || still[c]) return; const l = move[c + a]! - one, s = move[c + b]! - one, p = move[c + b - 1]! - slant, q = move[c + b + 1]! - slant; if (l <= most && s <= most && p <= most && q <= most) return; const g = mm(land[c]!) * way, take = (v: number, o: number) => { v = Math.min(v, road[o]! - g); if (v > most) { move[c] = most = v; road[c] = road[o]!; } }; take(l, c + a); take(s, c + b); take(p, c + b - 1); take(q, c + b + 1); };
    for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) from(j * S + i, -1, -S); for (let j = S - 2; j > 0; j--) for (let i = S - 2; i > 0; i--) from(j * S + i, 1, S);
    for (let c = 0; c < S * S; c++) if (move[c] && !own[c]) bed[c] = bed[c]! + move[c]! / 1000 * way; }
}
