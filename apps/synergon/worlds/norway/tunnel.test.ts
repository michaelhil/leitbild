import { expect, test } from "bun:test"; import type { P, Road } from "./data.ts"; import { At, Batch, KIND, rgb } from "./town.ts"; import { crossed, crown, draw, floorAt, grownInto, housed, MOUTH, openings, outside, tubes, zone, reaching } from "./tunnel.ts";
// a residential tunnel 45 m long running east, its floor falling from 10 m to 1 m, its first point a mouth
const road = (o: Partial<Road> = {}): Road => ({ line: [[0, 0], [30, 0], [45, 0]], kind: "residential", tunnel: 1, heights: [10, 4, 1], mouth: [true, false], ...o });
const pieces = (line: P[], _: number, f: (a: P, e: P, s: number, s1: number) => void) => { let s = 0; for (let k = 1; k < line.length; k++) { const a = line[k - 1]!, e = line[k]!, l = Math.hypot(e[0] - a[0], e[1] - a[1]); f(a, e, s, s + l); s += l; } };
const batches = () => ({ b: new Batch(), decals: new Batch() }), xs = (b: Batch) => b.pos.filter((_, k) => k % 3 === 0);
test("a tube is made only of a drivable tunnel with a floor under every point", () => {
  const [t] = tubes([road()]); expect(t!.half).toBe(5.5 / 2 + 1); expect(t!.run).toEqual([0, 30, 45]); expect(floorAt(t!, 15)).toBe(7); expect(floorAt(t!, 99)).toBe(1);
  expect(tubes([road({ heights: [10, NaN, 1] }), road({ heights: undefined }), road({ kind: "footway" }), road({ tunnel: undefined })])).toEqual([]);
});
test("ground inside a tube is opened within 30 m of a mouth, deeper in it is marked, and elsewhere it is left", () => {
  const T = tubes([road()]); expect(zone(T, 15, 0, 9)).toBe(1); expect(zone(T, 15, 3, 9)).toBe(1); expect(zone(T, 40, 0, 4)).toBe(2);
  expect(zone(T, 15, 0, 7 + crown(3.75) + .5)).toBe(0); expect(zone(T, 15, 0, 6.9)).toBe(0); expect(zone(T, 15, 4.5, 9)).toBe(0); expect(zone(T, -2, 0, 11)).toBe(0); expect(zone(T, 47, 0, 2)).toBe(0);
  expect(zone(T, -1.5, 0, 11)).toBe(0); expect(zone(T, -1.5, 0, 11, 2)).toBe(1); expect(zone(T, -2.5, 0, 11, 2)).toBe(0);   // the ground is cut from a little before a mouth
 
  expect(zone(tubes([road({ mouth: [false, false] })]), 15, 0, 9)).toBe(2); expect(MOUTH).toBe(30); const flat = tubes([road({ line: [[0, 0], [100, 0]], heights: [10, 10] , mouth: [true, true] })]); expect([10, 9.8, 9.6].map((y) => zone(flat, 50, 0, y))).toEqual([2, 2, 0]); expect(zone(flat, 10, 0, 10)).toBe(0);   // ground at the floor's own height
});
test("a tree beside a tunnel that lies as low as the ground does not reach into it with its leaves; one on the ground above it stays", () => {
  const T = tubes([road()]), tree = (x: number, z: number, y: number, wide = 5) => grownInto(T, x, z, y, 12, wide), half = 3.75 + .3;
  expect(tree(15, half + 4, 7)).toBe(true); expect(tree(15, half + 6, 7)).toBe(false); expect(tree(15, -half - 4, 7)).toBe(true);   // beside it, on the floor's height
  expect(tree(15, half + 4, 7 + crown(3.75) + 1)).toBe(false); expect(tree(15, 0, 7 + crown(3.75) + 1)).toBe(false);   // on the slope above
  expect(tree(15, half + 4, -8)).toBe(false); expect(tree(-3, half, 10)).toBe(true); expect(tree(-4, half, 10, 1)).toBe(false);   // far below, and before the mouth
});
test("a track or a fence on the ground over a tube goes with that ground", () => {
  const T = tubes([road()]), on = (h: number) => () => h;
  expect(crossed(T, [15, -8], [15, 8], 1.25, on(9))).toBe(1); expect(crossed(T, [40, -8], [40, 8], 1.25, on(4))).toBe(2);   // straight across: at a mouth, and deeper in
  expect(crossed(T, [40, 5], [40, 9], 0, on(4))).toBe(0); expect(crossed(T, [36, 5], [44, 5], 1.25, on(4))).toBe(2);   // beside it: only the band's edge reaches in
  expect(crossed(T, [15, -8], [15, 8], 1.25, on(30))).toBe(0); expect(crossed([], [15, -8], [15, 8], 1.25, on(9))).toBe(0);
});
test("a tube is drawn piece by piece with a lamp every 20 m, and a collar at its mouth", () => {
  const [t] = tubes([road()]), to = batches(), inner = batches(); draw(t!, to, inner, 2, pieces, () => true, () => 100);
  const L = rgb("#fff1c8"); let lit = 0; for (let k = 0; k < to.b.col.length; k += 3) if (to.b.col[k] === L[0] && to.b.col[k + 1] === L[1] && to.b.col[k + 2] === L[2]) lit++;
  expect(lit).toBe(2 * 20);   // lamps at 10 and 30 m, five faces of four corners each
  expect(Math.min(...xs(to.b))).toBeCloseTo(-1, 6);   // the collar stands a metre out of the hill
  expect(inner.b.idx.length).toBe(0); expect(to.decals.idx.length).toBeGreaterThan(0);
  const without = batches(); draw(t!, without, batches(), 2, pieces, () => false, () => 100); expect(Math.min(...xs(without.b))).toBeCloseTo(0, 6);
});
test("deeper than 30 m, a piece that would stand out of the ground is drawn only for an eye inside", () => {
  const [t] = tubes([road()]), to = batches(), inner = batches(); draw(t!, to, inner, 2, pieces, () => true, () => 0);
  expect(Math.min(...xs(inner.b))).toBeGreaterThanOrEqual(30 - .6 - 1e-6); expect(Math.max(...xs(inner.b))).toBeCloseTo(45, 6); expect(Math.max(...xs(to.b))).toBeLessThanOrEqual(30 + 1e-6);   // the lamp at 30 m reaches 0.6 m back expect(inner.decals.idx.length).toBeGreaterThan(0);
});
test("a house stands in a tube that goes through its walls or under its floor, and not in one deep under it or beside it", () => {
  const T = tubes([road({ heights: [4, 4, 4], mouth: [false, false] })]), at = (z: number): P[] => [[20, z], [32, z], [32, z + 9], [20, z + 9]];
  expect(housed(T, at(-4), 5, 14)).toBe(true); expect(housed(T, at(-4), 1, 14)).toBe(true); expect(housed(T, at(-4), 12, 20)).toBe(false); expect(housed(T, at(6), 5, 14)).toBe(false); expect(housed([], at(-4), 5, 14)).toBe(false);
});
test("a road's tunnel is left open where it reaches into the tunnel of a told track, and that one stays whole", () => {
  const flat = road({ line: [0, 5, 10, 15, 20, 25, 30, 35, 40, 45].map((x): P => [x, 0]), heights: Array(10).fill(0), mouth: [false, false] }), rail = (h: number) => tubes([road({ kind: "rail", line: [[22, -30], [22, 30]], heights: [h, h], mouth: [false, false] })]);
  const part = (h: number) => { const to = batches(); draw(tubes([flat])[0]!, to, batches(), 2, pieces, () => true, () => 100, rail(h)); return xs(to.b); }, between = (x: number[]) => { let n = 0; for (let k = 0; k < x.length; k += 4) { const m = (x[k]! + x[k + 1]! + x[k + 2]! + x[k + 3]!) / 4; if (m > 18 && m < 26) n++; } return n; };   // sides whose middle lies there
  expect(between(part(20))).toBeGreaterThan(0);   // far over it: whole
  const x = part(3); expect(between(x)).toBe(0); expect(Math.min(...x)).toBeCloseTo(0, 6); expect(Math.max(...x)).toBeCloseTo(45, 6);   // through its vault: open there, and only there
  const own = batches(); draw(rail(3)[0]!, own, batches(), 2, pieces, () => true, () => 100); expect(own.b.idx.length).toBeGreaterThan(0);
});
test("in a bend the pieces of a tube end on the same corners, so that no light comes in between them", () => {
  const T = tubes([road({ line: [[0, 0], [5, 0], [9.9, 1], [14.6, 2.7]], heights: [1, 1.2, 1.4, 1.5], mouth: [false, false] })])[0]!, to = batches(), ends: string[][] = [];
  draw(T, to, batches(), 2, (line, _, f) => pieces(line, _, (a, e, s, s1) => { const n = to.b.pos.length; f(a, e, s, s1); const c = new Set<string>(); for (let k = n; k < to.b.pos.length; k += 3) c.add(to.b.pos.slice(k, k + 3).map((v) => (v + 0).toFixed(3)).join()); ends.push([...c]); }), () => true, () => 100);
  for (const k of [0, 1]) expect(ends[k]!.filter((c) => ends[k + 1]!.includes(c)).length).toBeGreaterThanOrEqual(12);
});
/** The ground over a tube as cells of a metre, cut along its openings; what is left, as three-cornered pieces. */
const cutGround = (list: ReturnType<typeof tubes>, from: P, to: P, ground: (x: number, z: number) => number) => { const open = openings(list, 1, 1), left: number[][][] = []; for (let x = from[0]; x < to[0]; x++) for (let z = from[1]; z < to[1]; z++) { const c = ([[x, z], [x, z + 1], [x + 1, z + 1], [x + 1, z]] as P[]).map(([p, q]) => [p, ground(p, q), q]); left.push(...outside([c[0]!, c[1]!, c[2]!], open), ...outside([c[0]!, c[2]!, c[3]!], open)); } return left; };
const plan = (piece: number[][]) => Math.abs(piece.reduce((s, b, k) => { const a = piece[(k + piece.length - 1) % piece.length]!; return s + a[0]! * b[2]! - b[0]! * a[2]!; }, 0)) / 2, middle = (piece: number[][]) => [0, 1, 2].map((k) => piece.reduce((s, p) => s + p[k]!, 0) / piece.length);
test("the ground is cut along the opening: at a steep mouth nothing of it stands in the tube or before it, and nothing is missing beside it", () => {
  // a level place before the mouth, then a wall of rock 12 m high within two metres
  const T = tubes([road({ heights: [10, 10, 10], mouth: [true, false] })]), h = (x: number) => Math.min(22, 9.9 + Math.max(0, x + 1) * 8), left = cutGround(T, [-6, -8], [20, 8], h), { half } = T[0]!, high = 10 + crown(half);
  for (const piece of left) for (const [x, y, z] of [...piece, middle(piece)] as [number, number, number][]) expect(x > -.99 && Math.abs(z) < half + .29 && y > 10.06 && y < high + .29, `${x} ${y} ${z}`).toBe(false);
  // seen from above, what is gone is as wide as the opening and as long as the rock takes from its floor to its top
  const gone = 26 * 16 - left.reduce((s, p) => s + plan(p), 0), long = (high + .3 - 10.05) / 8; expect(gone).toBeCloseTo((half + .3) * 2 * long, 1); expect(left.every((p) => p.length > 2)).toBe(true);
});
test("in a bend the openings of two pieces meet, neither leaving rock between them nor cutting beyond the walls; both ends of a short tunnel are opened", () => {
  const T = tubes([road({ line: [[0, 0], [12, 0], [20, 6]], heights: [0, 0, 0], mouth: [true, true] })]), left = cutGround(T, [-4, -8], [28, 16], () => 2); let there = 0, sum = 0; const step = .25;
  const at = (x: number, z: number) => left.some((p) => p.every((b, k) => { const a = p[(k + p.length - 1) % p.length]!; return (b[0]! - a[0]!) * (z - a[2]!) - (b[2]! - a[2]!) * (x - a[0]!) <= 1e-9; })), off = (x: number, z: number) => Math.min(...[[[0, 0], [12, 0]], [[12, 0], [20, 6]]].map(([a, b]) => { const dx = b![0]! - a![0]!, dz = b![1]! - a![1]!, l = dx * dx + dz * dz, u = Math.max(0, Math.min(1, ((x - a![0]!) * dx + (z - a![1]!) * dz) / l)); return Math.hypot(x - a![0]! - dx * u, z - a![1]! - dz * u); }));
  for (let x = .1; x < 19; x += step) for (let z = -5; z < 10; z += step) { const o = off(x, z); if (x > .5 && o < T[0]!.half && !(x > 17)) { sum++; if (at(x, z)) there++; } if (o > T[0]!.half + 1.6) expect(at(x, z), `${x} ${z}`).toBe(true); } expect(sum).toBeGreaterThan(500); expect(there).toBe(0);
  expect(openings(tubes([road({ mouth: [false, false] })]), 1, 1)).toEqual([]);
});
test("where the ground before a mouth stands higher than the floor, the step that the cut leaves is told, exactly under its edge; level ground leaves none", () => {
  const open = openings(tubes([road({ heights: [10, 10, 10], mouth: [true, false] })]), 1, 1), told: number[][] = [], tell = (h: (z: number) => number) => { told.length = 0; for (let z = -5; z < 5; z++) outside([[-2, h(z), z], [-2, h(z + 1), z + 1], [2, h(z + 1), z + 1], [2, h(z), z]], open, (a, b, floor, into) => { told.push([a[0]!, b[0]!, a[1]! - floor[0], b[1]! - floor[1], ...into]); }); };
  tell(() => 9.9); expect(told).toEqual([]); tell((z) => z > 0 ? 10 + z * .5 : 9.9); expect(told.length).toBeGreaterThan(3);
  const across = told.filter((t) => Math.abs(t[4]! - 1) < 1e-6); expect(across.length).toBeGreaterThan(3); for (const [x0, x1, h0, h1, e, n] of told as [number, number, number, number, number, number][]) { if (Math.abs(e - 1) > 1e-6) { expect(Math.abs(e)).toBeCloseTo(0, 6); expect(Math.max(h0, h1)).toBeGreaterThan(.05); continue; } expect(x0).toBeCloseTo(-1, 6); expect(x1).toBeCloseTo(-1, 6); expect(Math.max(h0, h1)).toBeGreaterThan(.05); expect(Math.max(h0, h1)).toBeLessThan(2.55); expect(e).toBeCloseTo(1, 6); expect(n).toBeCloseTo(0, 6); }
});
test("a short tunnel open at both ends has a step told only before its two mouths, not where the opening from one of them ends", () => {
  for (const long of [29.5, 30.9, 31, 31.05, 33, 45]) { const open = openings(tubes([road({ line: [[0, 0], [long, 0]], heights: [0, 0], mouth: [true, true] })]), 1, 1), at = new Set<string>(); for (let x = -3.3; x < long + 3; x++) outside([[x, 2, -1], [x, 2, 1], [x + 1, 2, 1], [x + 1, 2, -1]], open, (a, _, __, into) => { at.add(`${a[0]!.toFixed(2)} ${into[0].toFixed(0)}`); }); expect([...at].sort()).toEqual([`-1.00 1`, `${(long + 1).toFixed(2)} -1`].sort()); }
});
test("a cut edge that rises from the floor to over the vault is told whole, one that lies wholly over the vault not at all", () => {
  const open = openings(tubes([road({ heights: [10, 10, 10], mouth: [true, false] })]), 1, 1), faces = (h: (z: number) => number) => { let n = 0; outside([[-2, h(0), 0], [-2, h(3), 3], [2, h(3), 3], [2, h(0), 0]], open, (a, b, _, into) => { if (into[0] > .9 && Math.abs(a[0]! + 1) + Math.abs(b[0]! + 1) < 1e-6) n++; }); return n; };
  expect(faces((z) => 9.9 + z * 5)).toBe(1); expect(faces((z) => 30 + z)).toBe(0);
});
test("what reaches from the ground through the vault of a shallow tunnel is taken out of what is always drawn, also a wall with all its corners outside; the tube's own pieces are not", () => {
  const T = tubes([road({ line: [[0, 0], [100, 0]], heights: [10, 10] })]), top = 10 + crown(T[0]!.half), b = new Batch(), wall = (x: number, z0: number, z1: number, y: number) => b.quad(new At(x, y, 0), [0, 0, z1], [0, 0, z0], [0, 5, z0], [0, 5, z1], KIND.plain, [1, 1, 1]);
  wall(20, -.1, .1, top - 1); wall(30, -12, 12, top - 1); const from = b.idx.length; wall(50, -.1, .1, 10.1); const to = b.idx.length; wall(50, -.1, .1, top + 1); wall(50, 9, 12, 11); const all = [...b.idx], up = reaching(T, b, [from, to]);
  expect(up.slice(0, 6)).toEqual(all.slice(0, 6)); expect(up.length).toBeGreaterThan(6); expect(b.idx.slice(-18)).toEqual(all.slice(from)); expect(up.length + b.idx.length).toBe(all.length); expect(reaching([], b, [0, 0])).toEqual([]);
});
