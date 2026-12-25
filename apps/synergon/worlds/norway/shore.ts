// Where land meets water, and where fields meet: quays in towns, houses on posts with their piers, drying racks, stone walls.
import { CLASS, FARM, HOUSES, SHORE, type Cls } from "./character.ts"; import type { P } from "./data.ts"; import { at, chanceAt, fill, HALF, hash, inn, S, toLine, type Frame } from "./region.ts"; import type { Built } from "./house.ts";
export interface Coast { f: Frame; cls: (p: P) => Cls; bed: Float32Array; ground: (x: number, z: number) => number; wet: Uint8Array; /** The quays that a special place tells: they have their own walls (./quay.ts). */ quay: Uint8Array; houseNear: Float32Array; roadNear: Float32Array }
const POSTS = HOUSES.boathouse.posts;
export interface Extra { line: P[]; kind: string }
export function shores(l: Coast, houses: Built[], piers: P[][]) {
  const { bed, wet, f } = l, lines: Extra[] = [], made: { line: P[]; width: number }[] = [], lot = chanceAt(f), two = (v: number) => +v.toFixed(2), kind = (p: P) => CLASS[l.cls(p)].kind;
  // a quay: land within 2 m of the water and within reach of a building, in a town. The land there is raised, the water by it made deep, a wall drawn between
  const quay = new Uint8Array(S * S); for (let j = 2; j < S - 2; j++) for (let i = 2; i < S - 2; i++) { const c = j * S + i; if (wet[c] || l.quay[c] || l.houseNear[c]! > SHORE.quayReach) continue; let by = false; for (let b = -2; b <= 2 && !by; b++) for (let a = -2; a <= 2; a++) if (wet[c + b * S + a]) { by = true; break; } if (by && SHORE.quayKinds.includes(kind([i - HALF + .5, j - HALF + .5]))) quay[c] = 1; }
  for (let c = 0; c < S * S; c++) if (quay[c]) bed[c] = Math.max(bed[c]!, SHORE.quayHeight);
  for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) { const c = j * S + i; if (quay[c]) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const d = c + b * S + a; if (!wet[d]) continue; bed[d] = Math.min(bed[d]!, -2.5); const x = i - HALF + .5 + a * .5, z = j - HALF + .5 + b * .5; lines.push({ line: b ? [[x - .5, z], [x + .5, z]] : [[x, z - .5], [x, z + .5]], kind: "quay" }); } }
  // elsewhere a house that stands partly in the water stands on posts; in a fishing village it has its own small pier, if the map shows none there
  for (const h of houses) { const k = CLASS[h.cls].kind; if (k === "city" || k === "town") continue; let n = 0, w = 0; fill([h.ring], (c) => { n++; w += wet[c]!; }); if (!n || w / n < .03) continue; h.posts = POSTS; h.ground = Math.max(h.ground, POSTS); if (k !== "fishing") continue; const m = h.mid2; let best: { d: number; u: P } | undefined;
    for (let a = 0; a < 16; a++) { const u: P = [Math.cos(a / 16 * 6.283), Math.sin(a / 16 * 6.283)]; for (let d = 2; d < (best?.d ?? 30); d++) { const p: P = [m[0] + u[0] * d, m[1] + u[1] * d]; if (!inn(p, 10)) break; if (wet[at(...p)]) { best = { d, u }; break; } } }
    if (!best || piers.some((q) => q.some((b, i) => i && toLine(m, q[i - 1]!, b).d < 30))) continue; const { d, u } = best, long = SHORE.pier.length[0] + (SHORE.pier.length[1] - SHORE.pier.length[0]) * lot(m, 150), from = d - 3, end = (s: number): P => [two(m[0] + u[0] * s), two(m[1] + u[1] * s)]; made.push({ line: [end(from), end(from + long)], width: SHORE.pier.width }); }
  // drying racks on open flat land 15 to 150 m from the water: at most one to a hundred-metre cell
  for (let J = 0; J < S / 100; J++) for (let I = 0; I < S / 100; I++) { const mid: P = [I * 100 - HALF + 50, J * 100 - HALF + 50]; if (kind(mid) !== "fishing" || lot(mid, 163) > SHORE.racks.share) continue;
    for (let k = 0; k < 4; k++) { const p: P = [mid[0] + (lot(mid, 170 + k) - .5) * 70, mid[1] + (lot(mid, 180 + k) - .5) * 70], t = lot(mid, 190 + k) * Math.PI, L = SHORE.racks.length / 2, a: P = [two(p[0] - Math.cos(t) * L), two(p[1] - Math.sin(t) * L)], b: P = [two(p[0] + Math.cos(t) * L), two(p[1] + Math.sin(t) * L)], g0 = l.ground(...p); if (!inn(a, 5) || !inn(b, 5) || l.houseNear[at(...p)]! < 12) continue;
      let good = true, by = false; for (let s = 0; s <= 6 && good; s++) { const q: P = [a[0] + (b[0] - a[0]) * s / 6, a[1] + (b[1] - a[1]) * s / 6], c = at(...q), g = l.ground(...q); good = !wet[c] && l.houseNear[c]! >= 6 && l.roadNear[c]! >= 3 && Math.abs(g - g0) <= 2.5 && g >= 1; } for (let d = 15; d < 100 && good && !by; d += 5) for (let n = 0; n < 8 && !by; n++) { const q: P = [p[0] + Math.cos(n * .785) * d, p[1] + Math.sin(n * .785) * d]; by = inn(q) && !!wet[at(...q)]; } if (good && by) { lines.push({ line: [a, b], kind: "rack" }); break; } } }
  return { lines, piers: made };
}

/** Stone walls along the edges of fields, in the regions that have them, clear of roads and houses. `walled`: whether the region here builds them. */
export function walls(l: Coast, fields: { rings: P[][]; key: number }[], walled: (p: P) => boolean): Extra[] {
  const out: Extra[] = []; for (const { rings, key } of fields) { if (hash(key, key >>> 7, 170) > FARM.wallShare) continue;
    for (const ring of rings) ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]!, long = Math.hypot(b[0] - a[0], b[1] - a[1]); if (long < 3) return; let run: P[] = []; const n = Math.ceil(long / 2), end = () => { if (run.length > 2) out.push({ line: run, kind: "stonewall" }); run = []; };
      for (let k = 0; k <= n; k++) { const p: P = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], c = at(...p); if (inn(p, 2) && l.houseNear[c]! > 4 && l.roadNear[c]! > 3 && walled(p) && /^(farm|other|village)$/.test(CLASS[l.cls(p)].kind)) run.push(p); else end(); } end(); }); }
  return out;
}
