import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { roadsOf, lanesOf, zonesOf, traffic, onPiece, km, rankOf, HALF, type RoadLine, type Roads, type Sign } from "../src/index.ts";

const place = async (name: string) => { const d = await Bun.file(new URL(`../fixtures/${name}-roads.json`, import.meta.url)).json() as { roads: RoadLine[]; signs: Sign[] }; return roadsOf(d.roads, d.signs); };
/** Four arms of 120 m meeting at one node, as the world stores lines (x east, z south). */
const crossroads = (kinds: { we?: string; sn?: string } = {}, signs: Sign[] = []) => roadsOf([
  { line: [[-120, 0], [0, 0]], kind: kinds.we ?? "residential" }, { line: [[0, 0], [120, 0]], kind: kinds.we ?? "residential" },
  { line: [[0, 120], [0, 0]], kind: kinds.sn ?? "residential" }, { line: [[0, 0], [0, -120]], kind: kinds.sn ?? "residential" },
], signs);
const nodeAt = (R: Roads, x: number, y: number) => R.nodes.findIndex((n) => Math.hypot(n.at[0] - x, n.at[1] - y) < 0.5);
const edge = (R: Roads, from: [number, number], to: [number, number]) => R.edges.find((e) => e.from === nodeAt(R, ...from) && e.to === nodeAt(R, ...to))!.id;
/** The meeting place of two ways through the middle, and which of them goes first. */
const firstOf = (R: Roads, a: [[number, number], [number, number], [number, number]], b: [[number, number], [number, number], [number, number]]) => {
  const L = lanesOf(R), Z = zonesOf(R, L), ta = L.turnOf.get(`${edge(R, a[0], a[1])}:${edge(R, a[1], a[2])}`)!, tb = L.turnOf.get(`${edge(R, b[0], b[1])}:${edge(R, b[1], b[2])}`)!;
  const z = Z.zones.find((z) => (z.side[0].piece === ta && z.side[1].piece === tb) || (z.side[0].piece === tb && z.side[1].piece === ta));
  if (!z) return "none"; if (z.first === -1) return "neither"; return z.side[z.first].piece === ta ? "a" : "b";
};
const W: [number, number] = [-120, 0], E: [number, number] = [120, 0], S: [number, number] = [0, -120], N: [number, number] = [0, 120], M: [number, number] = [0, 0];

test("a place's roads are one piece in which every road reaches every other (Halden, Aurland)", async () => {
  for (const name of ["halden", "aurland"]) {
    const R = await place(name), seen = new Set([0]), todo = [0];
    while (todo.length) { const n = todo.pop()!; for (const o of R.nodes[n]!.out) { const t = R.edges[o]!.to; if (!seen.has(t)) { seen.add(t); todo.push(t); } } }
    const used = R.nodes.filter((n) => n.out.length || n.in.length).length;
    expect(seen.size).toBe(used); expect(km(R)).toBeGreaterThan(name === "halden" ? 80 : 20);
  }
});

test("every lane leads on through a junction curve, the two lanes of a road keep apart (2.6 m on the straight, over 2.2 m at the sharpest corner of a narrow service road), and curves join their lanes without a step", async () => {
  const R = await place("halden"), L = lanesOf(R);
  for (const p of L.pieces) {
    expect(p.next.length).toBeGreaterThan(0);
    const end = onPiece(p, p.len);
    for (const n of p.next) { const q = onPiece(L.pieces[n]!, 0); expect(Math.hypot(end.x - q.x, end.y - q.y)).toBeLessThan(0.01); }
  }
  for (const e of R.edges) {
    if (e.rev === undefined || e.len < 20) continue;
    const a = onPiece(L.pieces[L.laneOf[e.id]!]!, L.pieces[L.laneOf[e.id]!]!.len / 2), b = L.pieces[L.laneOf[e.rev]!]!;
    let near = Infinity; for (let m = 0; m <= b.len; m += 0.5) { const q = onPiece(b, m); near = Math.min(near, Math.hypot(q.x - a.x, q.y - a.y)); }
    expect(near).toBeGreaterThan(2.2);
  }
});

test("who goes first: the bigger road; on equal roads whoever comes from the right; a give-way sign counts nothing; oncoming before a left turn", () => {
  // going east and going north cross in the middle: on equal roads the one going north comes from the east-goer's right
  expect(firstOf(crossroads(), [W, M, E], [S, M, N])).toBe("b");
  expect(firstOf(crossroads({ we: "primary" }), [W, M, E], [S, M, N])).toBe("a");
  // a give-way sign on the south arm, near the middle: the one going north gives way
  expect(firstOf(crossroads({}, [{ p: [0, 6], kind: "give_way" }]), [W, M, E], [S, M, N])).toBe("a");
  // turning left from the west (to the north) against one coming straight from the east: the oncoming one goes first
  expect(firstOf(crossroads(), [W, M, N], [E, M, W])).toBe("b");
});

test("the same seed gives the same drive, another seed another; the order cars are kept in changes nothing", async () => {
  const R = await place("halden");
  const hash = (seed: string, shuffle = false) => {
    const T = traffic({ roads: R, seed, cars: 60 });
    if (shuffle) T.cars.reverse();
    for (let i = 0; i < 600; i++) T.step();
    return createHash("sha256").update([...T.cars].sort((a, b) => a.n - b.n).map((c) => `${c.n}:${c.x.toFixed(3)},${c.y.toFixed(3)}`).join(";")).digest("hex");
  };
  const a = hash("17"); expect(hash("17")).toBe(a); expect(hash("18")).not.toBe(a); expect(hash("17", true)).toBe(a);
});

test("nobody stands for a minute: Halden, 45 cars, seed 29, where a waiting car's nose once locked a turning car for good (17 December)", async () => {
  const R = await place("halden"), T = traffic({ roads: R, seed: "29", cars: 45 }), still = new Float64Array(T.cars.length); let worst = 0;
  for (let i = 0; i < 13000; i++) { T.step(); T.cars.forEach((c, k) => { still[k] = c.v < 0.05 ? still[k]! + 0.1 : 0; worst = Math.max(worst, still[k]!); }); }
  expect(worst).toBeLessThan(60);
});

/** A roundabout as small as the one in Halden's centre, 40 m round, whose three arms part round an island 25 m long. */
const smallRing = () => {
  const on = (deg: number, r = 6.5): [number, number] => [r * Math.cos(deg * Math.PI / 180), -r * Math.sin(deg * Math.PI / 180)], roads: RoadLine[] = [];
  for (const d of [0, 120, 240]) {
    const arc = (a: number, b: number) => Array.from({ length: (b - a) / 10 + 1 }, (_, i) => on(a + 10 * i)), tip = on(d, 32), far = on(d, 180), left = on(d + 25, 260), right = on(d - 25, 260);
    roads.push({ line: arc(d - 40, d + 40), kind: "tertiary", round: true, oneway: 1 }, { line: arc(d + 40, d + 80), kind: "tertiary", round: true, oneway: 1 },
      { line: [on(d - 40), tip], kind: "tertiary", oneway: 1 }, { line: [tip, on(d + 40)], kind: "tertiary", oneway: 1 },
      { line: [tip, far], kind: "tertiary" }, { line: [far, left], kind: "tertiary" }, { line: [far, right], kind: "tertiary" }, { line: [left, right], kind: "tertiary" });
  }
  return roadsOf(roads);
};
test("a small roundabout with 40 cars never locks: nobody stands for good, and nobody turns back at an island's tip (two seeds, ten minutes each)", () => {
  for (const seed of ["3", "4"]) {
    const T = traffic({ roads: smallRing(), seed, cars: 40 }), still = new Float64Array(T.cars.length); let worst = 0, back = 0;
    for (let i = 0; i < 6000; i++) {
      T.step(); T.cars.forEach((c, k) => { still[k] = c.v < 0.05 ? still[k]! + 0.1 : 0; worst = Math.max(worst, still[k]!); if (c.v > 1 && Math.hypot(c.x, c.y) > 30 && Math.hypot(c.x, c.y) < 34 && Math.abs(T.lanes.pieces[c.path[0]!]!.bend) > 2.6) back++; });
    }
    expect(worst).toBeLessThan(150); expect(back).toBe(0);
  }
});

test("somebody waiting at a small ring that others keep driving through is let in: whoever is on it stops for them where nobody is held up behind", () => {
  const on = (deg: number, r: number): [number, number] => [r * Math.cos(deg * Math.PI / 180), -r * Math.sin(deg * Math.PI / 180)], half = (d: number) => Array.from({ length: 19 }, (_, i) => on(d + 10 * i, 6.5));
  const T = traffic({ roads: roadsOf([{ line: half(0), kind: "tertiary", round: true, oneway: 1 }, { line: half(180), kind: "tertiary", round: true, oneway: 1 },
    { line: [on(0, 6.5), on(0, 60)], kind: "tertiary" }, { line: [on(180, 6.5), on(180, 60)], kind: "tertiary" }, { line: [on(0, 60), on(90, 60), on(180, 60)], kind: "tertiary" }]), seed: "1", cars: 7 });
  const still = new Float64Array(T.cars.length); let worst = 0; expect(T.cars.length).toBe(7);
  for (let i = 0; i < 3000; i++) { T.step(); T.cars.forEach((c, k) => { still[k] = c.v < 0.05 ? still[k]! + 0.1 : 0; worst = Math.max(worst, still[k]!); }); }
  expect(worst).toBeLessThan(60);
});

test("cars drive smoothly: no step sideways or forwards beyond what they drove, on any piece or joint (Aurland, 60 cars, 5 minutes)", async () => {
  const R = await place("aurland"), T = traffic({ roads: R, seed: "17", cars: 60 }); let worst = 0;
  for (let i = 0; i < 3000; i++) {
    const before = T.cars.map((c) => ({ x: c.x, y: c.y, s: c.s })); T.step();
    T.cars.forEach((c, k) => { const b = before[k]!; worst = Math.max(worst, Math.hypot(c.x - b.x, c.y - b.y) - (c.s - b.s)); });
  }
  expect(worst).toBeLessThan(0.05);
  expect(T.stats.km).toBeGreaterThan(100);
});

test("a crossroads with cars from every arm: everybody gets through, nobody touches", () => {
  const T = traffic({ roads: crossroads(), seed: "x", cars: 10 }); let worst = 0; const still = new Float64Array(T.cars.length);
  for (let i = 0; i < 6000; i++) { T.step(); T.cars.forEach((c, k) => { still[k] = c.v < 0.05 ? still[k]! + 0.1 : 0; worst = Math.max(worst, still[k]!); }); }
  expect(T.cars.length).toBe(10); expect(T.stats.touches).toBe(0); expect(worst).toBeLessThan(60); expect(T.stats.gave).toBeGreaterThan(0);
});

test("where a bridge ends in a junction, whoever turns round there and whoever comes along the road on the ground wait for each other (Halden)", () => {
  // a one-way road reaches the end of a two-way bridge, whose cars can only turn round there
  const R = roadsOf([{ line: [[0, 0], [60, 0]], kind: "residential", bridge: true }, { line: [[-150, 40], [0, 0]], kind: "residential", oneway: 1 }, { line: [[60, 0], [60, 150], [-150, 150], [-150, 40]], kind: "residential" }]), L = lanesOf(R), Z = zonesOf(R, L);
  const end = R.nodes.find((n) => !n.at[0] && !n.at[1])!.id, round = L.pieces.find((p) => p.kind === "turn" && p.node === end && R.edges[p.edge]!.rev === p.to)!, comes = new Set(L.pieces.filter((p) => p.node === end && R.edges[p.edge]!.oneway).map((p) => p.id));
  expect(R.edges[round.edge]!.level).toBe(1); expect(Z.zones.some((z) => { const s = z.side.map((q) => q.piece); return s.includes(round.id) && s.some((p) => comes.has(p)); })).toBe(true);
});

test("a car standing at the line of its next places holds none it has passed (Aurland, 60 cars, 10 minutes)", async () => {
  const R = await place("aurland"), T = traffic({ roads: R, seed: "23", cars: 60 }); let bad = 0, standing = 0;
  for (let i = 0; i < 6000; i++) {
    T.step();
    for (const c of T.cars) if (c.v < 0.05 && c.base - c.s < HALF + 1.5) { standing++; if (c.held.some((h) => h.start < c.s)) bad++; }
  }
  expect(standing).toBeGreaterThan(0); expect(bad).toBe(0);
});

test("two roads that part at a narrow fork get no meeting place where they part", () => {
  const a = 30 * Math.PI / 180, R = roadsOf([
    { line: [[-100, 0], [0, 0]], kind: "residential" },
    { line: [[0, 0], [100, 0]], kind: "residential" },
    { line: [[0, 0], [100 * Math.cos(a), -100 * Math.sin(a)]], kind: "residential" },
  ]);
  const L = lanesOf(R), Z = zonesOf(R, L), out = R.edges.filter((e) => e.from === nodeAt(R, 0, 0)).map((e) => L.laneOf[e.id]!);
  expect(Z.zones.filter((z) => out.includes(z.side[0].piece) && out.includes(z.side[1].piece))).toHaveLength(0);
});

test("a sign on a short two-way road belongs to the direction driving towards it", () => {
  // a 30 m road between two junctions, a give-way sign 4 m before the east one
  const R = roadsOf([
    { line: [[-100, 0], [0, 0]], kind: "residential" }, { line: [[0, 0], [30, 0]], kind: "residential" }, { line: [[30, 0], [130, 0]], kind: "residential" },
    { line: [[0, 0], [0, -100]], kind: "residential" }, { line: [[30, 0], [30, -100]], kind: "residential" },
  ], [{ p: [26, 0], kind: "give_way" }]);
  const signed = R.edges.filter((e) => e.sign);
  expect(signed).toHaveLength(1); expect(R.nodes[signed[0]!.to]!.at[0]).toBeCloseTo(30, 3);
});

test("on ice cars drive slower and touch nobody (Halden, 45 cars, 10 minutes)", async () => {
  const R = await place("halden"), dry = traffic({ roads: R, seed: "17", cars: 45 }), ice = traffic({ roads: R, seed: "17", cars: 45, conditions: "ice" });
  for (let i = 0; i < 6000; i++) { dry.step(); ice.step(); }
  expect(ice.stats.km).toBeLessThan(dry.stats.km * 0.8); expect(ice.stats.touches).toBe(0);
});

test("real give-way and stop signs (the national road database, Halden and Aurland): nearly all belong to a road into a junction, the smaller road there or a way onto a roundabout, and that road's ways give way", async () => {
  const real = await Bun.file(new URL("../fixtures/give-way-signs.json", import.meta.url)).json() as Record<string, Sign[]>;
  for (const name of ["halden", "aurland"]) {
    const d = await Bun.file(new URL(`../fixtures/${name}-roads.json`, import.meta.url)).json() as { roads: RoadLine[] }, R = roadsOf(d.roads, real[name]!);
    const signed = R.edges.filter((e) => e.sign), L = lanesOf(R), Z = zonesOf(R, L), P = L.pieces; let atJunction = 0, wrong = 0, yielded = 0, firstWhere = 0;
    for (const e of signed) {
      const node = R.nodes[e.to]!, ends = [...node.in, ...node.out].map((i) => R.edges[i]!), others = node.in.filter((i) => i !== e.id && i !== e.rev).map((i) => R.edges[i]!);
      if (new Set(ends.map((x) => x.piece)).size < 3) continue; atJunction++;
      if (!ends.some((x) => x.round) && rankOf(e) > Math.max(...others.map(rankOf)) && !e.kind.endsWith("_link")) wrong++;
      // wherever a way from the signed road meets a way from a bigger road (not oncoming), the bigger road's goes first
      for (const z of Z.zones) for (const k of [0, 1] as const) {
        const a = P[z.side[k].piece]!, b = P[z.side[1 - k].piece]!; if (a.kind !== "turn" || a.edge !== e.id || b.kind !== "turn" || b.node !== a.node || rankOf(R.edges[b.edge]!) === 0 || R.edges[b.edge]!.sign) continue;
        if (Math.abs(Math.abs(a.bend) - Math.PI) < 0.3 || Math.abs(Math.abs(b.bend) - Math.PI) < 0.3) continue;
        if (z.first === 1 - k) yielded++; else if (z.first === k) firstWhere++;
      }
    }
    // several plates can stand on one road (both sides, or two on a post): three signed roads for every four plates
    const n = real[name]!.length; expect(signed.length).toBeGreaterThanOrEqual(0.75 * n); expect(atJunction).toBeGreaterThanOrEqual(0.7 * n); expect(wrong).toBeLessThanOrEqual(1);
    expect(yielded).toBeGreaterThan(0); expect(firstWhere).toBe(0);
  }
});
