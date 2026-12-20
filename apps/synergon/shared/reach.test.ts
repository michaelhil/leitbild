// Who can see and reach work through an opening or in the open (shared/reach.ts): against numbers worked out by hand, the platform's own standing
// people, and the pump's description file.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ManifestWork } from "./manifest.ts";
import { answer, BODIES, count, inSight, longest, place, scan, shoulders, short, stretches, string, usable } from "./reach.ts";
import { applySet, defaultPerson } from "./person.ts";
import { bodyOf, controlValues, readPackage } from "./person-model.ts";
import { Stander } from "../viewer/src/person/standing.ts";

const ROOT = join(import.meta.dir, "..");
/** A wall 10 cm thick round the axis, one opening from 1.0 to 1.8 m, one point 0.5 m inside its outer face. Everything is in sight from 1.1 to 1.7 m. */
type Through = ManifestWork & { opening: NonNullable<ManifestWork["opening"]> };
const wall = (z: number, extra: Partial<Through> = {}): Through => ({ id: "x", label: "X", things: "points", node: "C_x", range: .05, points: [[.5, 0, z]], opening: { label: "opening", node: "C_w", count: 1, outer: 1, inner: .9, width: .8, low: 1, high: 1.8 },
  sight: { from: .9, step: .01, through: [Array.from({ length: 101 }, (_, i) => i >= 20 && i <= 80 ? 1 : 0)], stand: [-9] }, ...extra });

describe("a string drawn tight through an opening", () => {
  test("straight where nothing is in the way", () => { expect(string(wall(1.4), [0, 1.4], [.5, 1.4])).toBeCloseTo(.5, 9); expect(string(wall(1.4), [0, 1.4], [.5, 1.4], 1.2)).toBeCloseTo(1.3, 9); });
  test("over the inner edge down to a point below it", () => { expect(string(wall(.6), [0, 1.2], [.5, .6])).toBeCloseTo(Math.hypot(.5, .6), 9); expect(string(wall(.6), [0, 1.05], [.5, .6])).toBeCloseTo(Math.hypot(.1, .05) + Math.hypot(.4, .4), 9); });
  test("over both edges from below the opening to a point below it", () => { expect(string(wall(.6), [-.1, .8], [.5, .6])).toBeCloseTo(Math.hypot(.1, .2) + .1 + Math.hypot(.4, .4), 9); });
  test("under the upper edge to a point above it", () => { expect(string(wall(2.2), [0, 1.79], [.5, 2.2])).toBeCloseTo(Math.hypot(.1, .01) + Math.hypot(.4, .4), 9); });
  test("never shorter than the straight line", () => { for (let a = .5; a < 2.3; a += .1) for (let b = .5; b < 2.3; b += .1) expect(string(wall(1), [-.1, a], [.5, b])).toBeGreaterThanOrEqual(Math.hypot(.6, a - b) - 1e-9); });
});

describe("a person at an opening", () => {
  const man = BODIES[1]!;
  test("upright the shoulder is behind the wall's face; bent forward it comes in, never below half a chest over the edge, and no further than the trunk is long", () => {
    for (const b of BODIES) for (let feet = -.4; feet < 1; feet += .1) {
      const w = wall(.6), [up, ...bent] = shoulders(w, b, feet, "round"); expect(up![0]).toBe(-b.half); expect(up![1]).toBeCloseTo(feet + b.shoulder, 9);
      for (const [u, z] of bent) { expect(z).toBeGreaterThanOrEqual(w.opening.low); expect(u).toBeLessThanOrEqual(b.shoulder - b.hip + 1e-9); if (u > 0) expect(z).toBeGreaterThan(w.opening.low + .05); }
    }
  });
  test("how much too short the arm is, by hand: shoulder at the height of the point, straight in", () => { const w = wall(1.4); expect(short(w, man, 1.4 - man.shoulder, "upright")[0]).toBeCloseTo(.5 + man.half - man.arm, 9); });
  test("with a straight back: the trunk keeps its length, stands on hips no nearer than upright, and its front clears the edge", () => {
    for (const b of BODIES) for (let feet = -.4; feet < 1; feet += .1) { const w = wall(.6), H = feet + b.hip, T = b.shoulder - b.hip;
      for (const [u, z] of shoulders(w, b, feet, "straight").slice(1)) { const c = (z - H) / T, s = Math.sqrt(1 - c * c), hip = u - T * s; expect(hip).toBeLessThanOrEqual(-b.half + 1e-9);
        // how far the edge is from the trunk's middle line, where it is beside the trunk at all
        const along = -hip * s + (w.opening.low - H) * c, off = -hip * c - (w.opening.low - H) * s; if (along >= 0) expect(off).toBeGreaterThanOrEqual(b.half - 1e-9); } }
  });
  test("leaning in never makes the arm shorter", () => { for (const b of BODIES) for (let z = .5; z < 2; z += .25) for (let feet = -.4; feet < 1; feet += .1) for (const how of ["straight", "round"] as const) expect(short(wall(z), b, feet, how)[0]).toBeLessThanOrEqual(short(wall(z), b, feet, "upright")[0]! + 1e-9); });
  test("leaning in is a yes or a no only where a straight back and the best case agree", () => { const seen = new Set<string>();
    for (const b of BODIES) for (let z = .3; z < 1.8; z += .05) for (let feet = -.4; feet < .6; feet += .1) { const w = wall(z), { sure, best, reach } = answer(w, b, feet); seen.add(reach); expect(best.short).toBeLessThanOrEqual(sure.short); if (reach === "yes") expect(sure.short).toBeLessThan(-w.range); if (reach === "no") expect(best.short).toBeGreaterThan(w.range); }
    expect(seen.size).toBe(3); });
  test("seeing: yes, no, and too close to call where the sizes decide it", () => {
    const eye = (z: number) => answer(wall(1.4), man, z - man.eye).sight; expect([1.0, 1.07, 1.13, 1.4, 1.67, 1.73, 1.8].map(eye)).toEqual(["no", "too close to call", "too close to call", "yes", "too close to call", "too close to call", "no"]);
  });
  test("an opening counts only where there is room to stand in front of it", () => { const w = wall(.9, { points: [[.5, 0, .9], [-.5, 0, .9]], opening: { ...wall(1).opening, count: 2 }, sight: { from: .9, step: .01, through: [Array(101).fill(1), Array(101).fill(2)], stand: [-9, -.2] } });
    expect([usable(w, 0), usable(w, -.2), usable(w, -.3)]).toEqual([[0, 1], [0, 1], [0]]); const both = answer(w, man, -.2), one = answer(w, man, -.21); expect([both.sees, one.sees]).toEqual([2, 1]); expect(both.best.short).toBeLessThan(one.best.short - .3);
    expect(answer({ ...w, sight: { ...w.sight, stand: [9, 9] } }, man, 0)).toMatchObject({ sees: 0, sight: "no", reach: "no", best: { reaches: 0, short: Infinity } }); });
  test("the stretches of heights with a yes, and the longest of them", () => { const s = stretches([1, 2, 3, 4, 5, 6].map((edge) => ({ edge })), (x) => x.edge !== 3); expect(s).toEqual([[1, 2], [4, 6]]); expect(longest(s)).toEqual([4, 6]); expect(longest([])).toBeUndefined(); });
});

describe("a person in the open", () => {
  const [woman, man] = BODIES as [typeof BODIES[0], typeof BODIES[0]];
  /** Somebody on a floor at height 2, the front of the body above (1, 1), who looks along +y at points 0.5 m in front; all in sight above 1.3 m. */
  const open = (z: number, over?: { height: number; depth: number }, aside = 0): ManifestWork => ({ id: "x", label: "X", things: "points", node: "C_x", range: .02, points: [[1 - aside, 1.5, 2 + z], [1 + aside, 1.5, 2 + z]], stand: { on: "floor", at: [1, 1, 2], ...(over ? { over: { node: "C_o", label: "Box" } } : {}) },
    sight: { from: 3.3, step: .01, through: [Array(80).fill(3)], stand: [-8], ...(over ? { over } : {}) } });
  test("stands before the points and faces them", () => { const p = place(open(1), 0); expect([p.x, p.y]).toEqual([1, 1]); expect(p.turn).toBeCloseTo(-Math.PI / 2, 9); });
  test("how much too short the arm is, by hand: straight, beside the middle, and over a box", () => {
    expect(short(open(woman.shoulder), woman, 2, "upright")[0]).toBeCloseTo(.5 + woman.half - woman.arm, 9); expect(short(open(1), man, 2, "upright")[0]).toBeCloseTo(Math.hypot(.5 + man.half, man.shoulder - 1) - man.arm, 9);
    expect(short(open(woman.shoulder, undefined, .3), woman, 2, "upright")[1]).toBeCloseTo(Math.hypot(.5 + woman.half, .3 - .14) - woman.arm, 9);
    // over a box 1 m high that ends 0.3 m in front, down to a point 0.2 m below its top
    expect(short(open(.8, { height: 3, depth: .3 }), woman, 2, "upright")[0]).toBeCloseTo(Math.hypot(.3 + woman.half, woman.shoulder - 1) + Math.hypot(.2, .2) - woman.arm, 9);
  });
  test("there is one answer, for the floor there is: sight, reach and by how much, and leaning forward helps", () => {
    const all = scan(open(1.2)); expect(all).toHaveLength(1); for (const a of all[0]!.of) { expect(a).toMatchObject({ sees: 2, sight: "yes", reach: "yes" }); expect(a.sure.short).toBeLessThan(-.02); }
    const far = { ...open(1.1), points: [[1, 2.3, 3.1]] } as ManifestWork, [w, m] = scan(far)[0]!.of as [ReturnType<typeof answer>, ReturnType<typeof answer>]; expect([w.reach, m.reach]).toEqual(["no", "no"]); expect(w.best.short).toBeGreaterThan(m.best.short); expect(w.best.short).toBeLessThan(short(far, woman, 2, "upright")[0]!);
  });
  test("a box in front makes the way longer, and somebody who has no room to stand does nothing", () => {
    for (const b of BODIES) for (const z of [.6, .9, 1.2]) for (const how of ["upright", "straight", "round"] as const) expect(short(open(z, { height: 2.95, depth: .4 }), b, 2, how)[0]).toBeGreaterThanOrEqual(short(open(z), b, 2, how)[0]! - 1e-9);
    const w = open(1.2); expect(answer({ ...w, sight: { ...w.sight, stand: [2.5] } }, man, 2)).toMatchObject({ sees: 0, sight: "no", reach: "no" });
  });
});

test("the two people are the platform's own standing figures", () => {
  const pkg = (id: string) => { const d = join(ROOT, "assets/manikin", id), m = JSON.parse(readFileSync(join(d, `${id}.avatar.json`), "utf8")); return readPackage(id, m, new Uint8Array(readFileSync(join(d, m.glb))), JSON.parse(readFileSync(join(d, m.posesFile), "utf8"))); };
  const packages = Object.fromEntries(["operator-m", "operator-f"].map((id) => [id, pkg(id)])) as unknown as Parameters<typeof defaultPerson>[0], first = defaultPerson(packages)!;
  for (const b of BODIES) {
    const p = applySet({ packages, defaultPerson: first } as never, first, { preset: b.id }), k = (packages as Record<string, ReturnType<typeof pkg>>)[p.sex === "female" ? "operator-f" : "operator-m"]!, body = bodyOf(k, controlValues(k, p.body)), st = new Stander(body.rest, k.manifest, body.measures), r = st.solve({}), P = (n: string) => st.P[st.j(n)] as number[], d = (a: number[], c: number[]) => Math.hypot(a[0]! - c[0]!, a[1]! - c[1]!, a[2]! - c[2]!);
    expect(p.sex).toBe(b.sex); expect(p.body).toEqual(b.shape);
    for (const [is, should] of [[r.eyes.mid[1], b.eye], [P("upperarm_r")[1]! - r.lift, b.shoulder], [P("thigh_r")[1]! - r.lift, b.hip], [d(P("upperarm_r"), P("lowerarm_r")) + d(P("lowerarm_r"), P("hand_r")) + d(P("hand_r"), P("index_01_r")), b.arm], [(body.measures as Record<string, number>).chestdepth! / 2000, b.half]] as [number, number][]) expect(Math.abs(is - should)).toBeLessThan(.004);
  }
});

// of the run's own editions (tools/check.ts), so that no check leaves this out; by hand, of the asset's build if there is one
const editions = process.env.SYNERGON_EDITIONS, pump = editions && readdirSync(editions).find((e) => e.startsWith("reactor-coolant-pump@"));
const file = join(pump ? join(editions, pump) : join(ROOT, "assets/reactor-coolant-pump/build"), "reactor-coolant-pump.manifest.json");
test.skipIf(!existsSync(file))("the pump's seals: what the model says about them", () => {
  const work = JSON.parse(readFileSync(file, "utf8")).work as Through[], first = work.find((w) => w.id === "first-seal-bolts")!, upper = work.find((w) => w.id === "upper-seal-bolts")!;
  // eyes below the lower edge or above the upper one see nothing
  for (const w of work) { const every = w.sight.stand.map((_, k) => k); expect(inSight(w, w.opening.low - .1, every)).toBe(0); expect(inSight(w, w.opening.high + .1, every)).toBe(0); expect(Math.max(...w.sight.through[0]!.map(count))).toBeGreaterThan(0); }
  // nobody can stand inside the casing: one opening is above a nozzle
  expect(new Set(first.sight.stand).size).toBeGreaterThan(1); for (const z of first.sight.stand) expect(z).toBeLessThan(first.opening.low - .9);
  // the first seal's bolts lie further below the edge than any arm is long over it
  const least = (w: ManifestWork, i: number) => Math.min(...scan(w).map((x) => x.of[i]!.best.short));
  BODIES.forEach((_, i) => { for (const x of scan(first)) expect(x.of[i]!.reach).toBe("no"); expect(least(first, i)).toBeGreaterThan(first.range); expect(least(upper, i)).toBeLessThan(least(first, i)); });
});
