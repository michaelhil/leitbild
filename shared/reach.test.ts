// Who can see and reach work through an opening (shared/reach.ts): against numbers worked out by hand, the platform's own standing
// people, and the pump's description file.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ManifestWork } from "./manifest.ts";
import { answer, band, bands, BODIES, common, count, inSight, shoulders, short, string } from "./reach.ts";
import { applySet, defaultPerson } from "./person.ts";
import { bodyOf, controlValues, readPackage } from "./person-model.ts";
import { Stander } from "../viewer/src/person/standing.ts";

const ROOT = join(import.meta.dir, "..");
/** A wall 10 cm thick round the axis, one opening from 1.0 to 1.8 m, one point 0.5 m inside its outer face. Everything is in sight from 1.1 to 1.7 m. */
const wall = (z: number, extra: Partial<ManifestWork> = {}): ManifestWork => ({ id: "x", label: "X", node: "C_x", range: .05, points: [[.5, 0, z]], opening: { label: "opening", node: "C_w", count: 1, outer: 1, inner: .9, width: .8, low: 1, high: 1.8 },
  sight: { from: .9, step: .01, through: [Array.from({ length: 101 }, (_, i) => i >= 20 && i <= 80 ? 1 : 0)] }, ...extra });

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
    for (const b of BODIES) for (let z = .3; z < 1.8; z += .05) for (let feet = -.4; feet < .6; feet += .1) { const w = wall(z), { sure, best, word } = answer(w, b, feet, true).leaning; seen.add(word); expect(best.short).toBeLessThanOrEqual(sure.short); if (word === "yes") expect(sure.short).toBeLessThan(-w.range); if (word === "no") expect(best.short).toBeGreaterThan(w.range); }
    expect(seen.size).toBe(3); });
  test("too close to call where the sizes decide it, and not where they do not", () => {
    const at = (u: number) => answer(wall(1.4, { points: [[1 - u, 0, 1.4]] }), man, 1.4 - man.shoulder, true).upright, far = man.arm - man.half;
    expect(at(far - .06)).toMatchObject({ word: "yes", reaches: 1 }); expect(at(far - .04)).toMatchObject({ word: "too close to call", reaches: 1 }); expect(at(far + .04)).toMatchObject({ word: "too close to call", reaches: 0 }); expect(at(far + .06)).toMatchObject({ word: "no", reaches: 0 });
    const eye = (z: number) => answer(wall(1.4), man, z - man.eye, true).sight; expect([1.0, 1.07, 1.13, 1.4, 1.67, 1.73, 1.8].map(eye)).toEqual(["no", "too close to call", "too close to call", "yes", "too close to call", "too close to call", "no"]);
  });
  test("going round to every opening never does worse than one", () => { const w = wall(.9, { points: [[.5, 0, .9], [-.5, 0, .9]], opening: { ...wall(1).opening, count: 2 }, sight: { from: .9, step: .01, through: [Array(101).fill(1), Array(101).fill(2)] } });
    const one = answer(w, man, 0, false), all = answer(w, man, 0, true); expect([one.sees, all.sees]).toEqual([1, 2]); expect(all.leaning.best.short).toBeLessThan(one.leaning.best.short - .3); });
  test("the longest run of heights, and what all runs share", () => { expect(band([1, 2, 3, 4, 5, 6], (x) => x !== 3)).toEqual([4, 6]); expect(band([1, 2], () => false)).toBeUndefined(); expect(common([[1, 3], [2, 5]])).toEqual([2, 3]); expect(common([[1, 2], [3, 4]])).toBeUndefined(); expect(common([[1, 2], undefined])).toBeUndefined(); });
});

test("the three people are the platform's own standing figures", () => {
  const pkg = (id: string) => { const d = join(ROOT, "assets/manikin", id), m = JSON.parse(readFileSync(join(d, `${id}.avatar.json`), "utf8")); return readPackage(id, m, new Uint8Array(readFileSync(join(d, m.glb))), JSON.parse(readFileSync(join(d, m.posesFile), "utf8"))); };
  const packages = Object.fromEntries(["operator-m", "operator-f", "clay-m", "clay-f"].map((id) => [id, pkg(id)])) as unknown as Parameters<typeof defaultPerson>[0], first = defaultPerson(packages)!;
  for (const b of BODIES) {
    const p = applySet({ packages, defaultPerson: first } as never, first, { preset: b.id }), k = (packages as Record<string, ReturnType<typeof pkg>>)[p.sex === "female" ? "operator-f" : "operator-m"]!, body = bodyOf(k, controlValues(k, p.body)), st = new Stander(body.rest, k.manifest, body.measures), r = st.solve({}), P = (n: string) => st.P[st.j(n)] as number[], d = (a: number[], c: number[]) => Math.hypot(a[0]! - c[0]!, a[1]! - c[1]!, a[2]! - c[2]!);
    expect(p.sex).toBe(b.sex); expect(p.body).toEqual(b.shape);
    for (const [is, should] of [[r.eyes.mid[1], b.eye], [P("upperarm_r")[1]! - r.lift, b.shoulder], [P("thigh_r")[1]! - r.lift, b.hip], [d(P("upperarm_r"), P("lowerarm_r")) + d(P("lowerarm_r"), P("hand_r")) + d(P("hand_r"), P("index_01_r")), b.arm], [(body.measures as Record<string, number>).chestdepth! / 2000, b.half]] as [number, number][]) expect(Math.abs(is - should)).toBeLessThan(.004);
  }
});

const file = join(ROOT, "assets/reactor-coolant-pump/build/reactor-coolant-pump.manifest.json");
test.skipIf(!existsSync(file))("the pump's seals: what the model says about them", () => {
  const work = JSON.parse(readFileSync(file, "utf8")).work as ManifestWork[], first = work.find((w) => w.id === "first-seal-bolts")!, upper = work.find((w) => w.id === "upper-seal-bolts")!;
  // eyes below the lower edge or above the upper one see nothing
  for (const w of work) { expect(inSight(w, w.opening.low - .1)).toBe(0); expect(inSight(w, w.opening.high + .1)).toBe(0); expect(Math.max(...w.sight.through[0]!.map(count))).toBeGreaterThan(0); }
  // the first seal's bolts lie further below the edge than any arm is long over it
  for (const b of bands(first, true)) { expect(b.word).toBe("no"); expect(b.short).toBeGreaterThan(first.range); }
  expect(Math.max(...bands(upper, true).map((b) => b.short))).toBeLessThan(Math.min(...bands(first, true).map((b) => b.short)));
});
