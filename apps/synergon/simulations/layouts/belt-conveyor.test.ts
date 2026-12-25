// A conveyor of any length, slope, width and foot is a closed, plausible machine: held against the pieces as they are built, over a grid of settings.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { assemble, loadSpec } from "../../generator/assemble.ts";
import type { OutNode } from "../../generator/glb.ts";
import type { Mesh } from "../../generator/kit.ts";
import { loadParams } from "../../generator/params.ts";
import { pieceOf, standing, undone, type Copies } from "../../shared/copies.ts";
import { matMul, quatRotate, translation, type Mat4, type Quat, type Vec3 } from "../../shared/math.ts";
import { layout } from "./belt-conveyor.ts"; import { LAYOUTS } from "./index.ts";

const dir = join(import.meta.dir, "../../assets/belt-conveyor"), spec = loadSpec(join(dir, "spec")), params = loadParams(join(dir, "params"), spec.groups), made = await assemble(spec, params, { srcDir: join(dir, "src") });
const size = (key: string): any => { try { return params.num(key); } catch { return params.arr(key); } };
const stored: Record<string, number> = { J_length: size("setting.length"), J_slope: size("setting.slope"), J_belt_width: size("setting.belt"), J_foot_height: size("setting.foot"), J_cover: 1, J_stone_load: 1 }, first = layout(stored, size), deg = Math.PI / 180;
const turn = (q: Quat): Mat4 => { const [x, y, z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec3[]).map((v) => quatRotate(q, v)) as [Vec3, Vec3, Vec3]; return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, 0, 0, 0, 1]; };
/** Every part's pieces with the place its node has in the model. */
const parts: { node: string; into: Mat4; mesh: Mesh }[] = [];
(function walk(n: OutNode, at: Mat4) { const here = matMul(at, matMul(translation(n.translation as Vec3), turn(n.rotation))); for (const p of n.parts ?? []) parts.push({ node: n.name, into: here, mesh: p.mesh }); n.children.forEach((c) => walk(c, here)); })({ ...made.root, translation: [0, 0, 0], rotation: [0, 0, 0, 1] } as OutNode, translation([0, 0, 0]));
const piece = new Map(parts.map((p) => [p, pieceOf(p.mesh, first[p.node]!.map((m) => matMul(undone(p.into), m)))]));
/** The box round every copy of a part. */
const boxes = (at: Copies, node: string) => { const mine = parts.filter((p) => p.node === node); return at[node]!.map((m) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of mine) { const P = standing(piece.get(p)!, [m]).positions; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3]!, P[i]!); hi[i % 3] = Math.max(hi[i % 3]!, P[i]!); } } return { lo, hi }; }); };

const grid = [6, 10, 23, 33, 34, 45, 46, 60].flatMap((J_length) => [0, 7, 15, 20].flatMap((slope) => [.5, .8, 1.2].flatMap((J_belt_width) => [.8, 1.6, 4].map((J_foot_height) => ({ J_length, J_slope: slope * deg, J_belt_width, J_foot_height, J_cover: 1, J_stone_load: 1 })))));
const each = (f: (at: (typeof grid)[number], out: Copies, name: string) => void) => { for (const at of grid) f(at, layout(at, size), `${at.J_length} m, ${Math.round(at.J_slope / deg)}°, ${at.J_belt_width * 1000} mm, foot ${at.J_foot_height} m`); };
/** Where along the belt a copy stands, and how far it reaches from there. */
const along = (at: { J_slope: number; J_foot_height: number }, m: Mat4) => m[3]! * Math.cos(at.J_slope) + (m[11]! - at.J_foot_height) * Math.sin(at.J_slope), stretch = (m: Mat4) => Math.hypot(m[0]!, m[4]!, m[8]!);

test("the model builds, and every part of it is a row the layout knows, with a copy at the stored setting", () => {
  expect(made.errors).toEqual([]); expect(parts.length).toBeGreaterThan(20); expect(Object.keys(first).sort()).toEqual([...new Set(parts.map((p) => p.node))].sort()); expect(Object.entries(first).filter(([, x]) => !x.length)).toEqual([]);
});
test("a piece taken out of its row and set again is the row", () => {
  for (const p of parts) { const again = standing(piece.get(p)!, first[p.node]!.map((m) => matMul(undone(p.into), m))); expect(again.indices.length).toBe(p.mesh.indices.length); expect(Math.max(...again.positions.map((x, i) => Math.abs(x - p.mesh.positions[i]!))), p.node).toBeLessThan(1e-5); expect(Math.max(...again.normals.map((x, i) => Math.abs(x - p.mesh.normals[i]!))), p.node).toBeLessThan(1e-4); }
});
test("no copy is mirrored or without size, at any setting", () => {
  each((_, out, name) => { for (const [node, rows] of Object.entries(out)) for (const m of rows) { const det = m[0]! * (m[5]! * m[10]! - m[6]! * m[9]!) - m[1]! * (m[4]! * m[10]! - m[6]! * m[8]!) + m[2]! * (m[4]! * m[9]! - m[5]! * m[8]!); if (!(det > 1e-4) || !m.every(Number.isFinite)) throw new Error(`${name}: ${node} ${det}`); } });
});
test("the frame runs from end to end without a gap or an overlap: low rails, then girders", () => {
  each((at, out, name) => {
    const bays = [...out.C_rails!, ...out.C_girder!].filter((m) => m[7]! > 0).map((m) => [along(at, m), stretch(m) * size("frame.section")] as const).sort((a, b) => a[0] - b[0]);
    let end = size("ends.length"); for (const [s, long] of bays) { expect(Math.abs(s - end), name).toBeLessThan(.005); end = s + long; expect(long, name).toBeWithin(1, 2.001); } expect(Math.abs(end - (at.J_length - size("ends.length"))), name).toBeLessThan(.005);
  });
});
test("rollers lie no farther apart than a belt under stone allows, from the first full trough to the last", () => {
  each((at, out, name) => {
    const over = out.C_carrying_rollers!.map((m) => along(at, m)), back = out.C_return_rollers!.map((m) => along(at, m)), gaps = (x: number[]) => Math.max(...x.slice(1).map((s, i) => s - x[i]!));
    expect(gaps(over), name).toBeLessThanOrEqual(1.0001); expect(gaps(back), name).toBeLessThanOrEqual(3.0001); expect(over[0]!).toBeCloseTo(size("ends.length"), 6); expect(over.at(-1)!).toBeCloseTo(at.J_length - size("ends.length"), 6);
  });
});
test("it stands: feet on the ground, trestles up to the frame, never more than 34 m between two supports, and nothing reaches into the ground", () => {
  each((at, out, name) => {
    const feet = [...out.C_trestles!, ...out.C_legs!]; expect(feet.length, name).toBeGreaterThan(0); for (const m of feet) { expect(m[11], name).toBe(0); expect(m[10], name).toBeGreaterThan(.03); }
    const x = feet.map((m) => m[3]!).sort((a, b) => a - b), far = at.J_length * Math.cos(at.J_slope); expect(x[0]!, name).toBeLessThan(2.6); expect(Math.max(...x.slice(1).map((s, i) => s - x[i]!), far - x.at(-1)!), name).toBeLessThan(34);
  });
  for (const at of grid.filter((g) => g.J_length === 23 || g.J_length === 6)) { const out = layout(at, size); for (const node of Object.keys(out)) for (const b of boxes(out, node)) if (b.lo[2]! < -.001) throw new Error(`${at.J_length} m, ${at.J_slope / deg}°, ${at.J_belt_width}, foot ${at.J_foot_height}: ${node} reaches ${b.lo[2]!.toFixed(3)} m`); }
});
test("on ground that is not level every foot stands on it, and what is too low for a girder gets rails", () => {
  const hill = (x: number) => .06 * x, out = layout({ ...stored, J_slope: 4 * deg }, size, hill); expect(out.C_rails!.length).toBeGreaterThan(first.C_rails!.length); for (const m of [...out.C_trestles!, ...out.C_legs!]) expect(m[11]).toBeCloseTo(hill(m[3]!), 9);
});
test("the belt is one closed band, as wide as it is set, and stone lies on it from the hopper to the hood", () => {
  each((at, out, name) => {
    const [mid] = boxes(out, "C_belt"), [tail, head] = boxes(out, "C_belt_turns"), [back] = boxes(out, "C_belt_return"), R = size("ends.drum")[0]; if (at.J_slope > 0) return;
    expect(tail!.lo[0]!, name).toBeCloseTo(-R, 3); expect(head!.hi[0]!, name).toBeCloseTo(at.J_length + R, 3); expect(tail!.hi[0]!, name).toBeCloseTo(0, 3); expect(head!.lo[0]!, name).toBeCloseTo(at.J_length, 3); expect(tail!.hi[2]! - tail!.lo[2]!, name).toBeCloseTo(2 * R, 3);
    expect(back!.hi[0]! - back!.lo[0]!, name).toBeCloseTo(at.J_length, 3); expect(back!.hi[1]! - back!.lo[1]!, name).toBeCloseTo(at.J_belt_width, 3); expect(back!.lo[2]!, name).toBeCloseTo(tail!.lo[2]!, 3); expect(mid!.hi[0]! - mid!.lo[0]!, name).toBeCloseTo(at.J_length - 2 * size("ends.length"), 3);
    const stone = boxes(out, "C_stone"); expect(stone[0]!.lo[0]!, name).toBeCloseTo(.6, 2); expect(stone.at(-1)!.hi[0]!, name).toBeCloseTo(at.J_length - .9, 2);
  });
});
test("a conveyor above five metres has a pull cord on both sides from end to end, with a switch at each end", () => {
  each((at, out, name) => { expect(out.C_pull_cord!.map((m) => Math.sign(m[7]!)), name).toEqual([1, -1]); expect(stretch(out.C_pull_cord![0]!), name).toBeCloseTo(at.J_length - 1.4, 6); expect(out.C_cord_switches!.length, name).toBe(4); });
});
test("the outline a scene goes by holds the whole machine, and is nowhere more than half a metre too wide", () => {
  for (const at of grid.filter((g) => g.J_length !== 33 && g.J_length !== 45 && g.J_length !== 46 && g.J_foot_height !== 4)) {
    const out = layout(at, size), { min, max } = LAYOUTS["belt-conveyor"]!.outline(at), all = Object.keys(out).flatMap((node) => boxes(out, node));
    for (const k of [0, 1] as const) { const lo = Math.min(...all.map((b) => b.lo[k]!)), hi = Math.max(...all.map((b) => b.hi[k]!)), name = JSON.stringify([at, k, lo, hi, min, max]); expect(lo, name).toBeWithin(min[k] - .001, min[k] + .5); expect(hi, name).toBeWithin(max[k] - .5, max[k] + .001); }
  }
});
test("every setting is a joint of the model that nothing else moves, with a step or with choices inside its limits", () => {
  for (const [id, { step, choices }] of Object.entries(LAYOUTS["belt-conveyor"]!.settings)) { const j = made.joints.find((j) => j.id === id)!; expect(j, id).toBeDefined(); expect([j.type === "ball", !!j.follows], id).toEqual([false, false]); if (choices) { expect(choices.length, id).toBeGreaterThan(1); for (const [, v] of choices) expect(v, id).toBeWithin(j.lower, j.upper + 1e-9); } else expect(step, id).toBeGreaterThan(0); }
});
test("two belts that are one with a bend meet there: cord, frame, belt and return belt go up to it, and no end stands in the way", () => {
  const at = { ...stored, J_length: 30, J_slope: 0, J_foot_height: 4 }, reaches = (out: Copies, node: string) => { const b = boxes(out, node); return [Math.min(...b.map((x) => x.lo[0]!)), Math.max(...b.map((x) => x.hi[0]!))] as const; };
  const before = layout({ ...at, head: 0 }, size), after = layout({ ...at, tail: 0 }, size);
  for (const node of ["C_pull_cord", "C_girder", "C_belt", "C_belt_return"]) { expect(reaches(before, node)[1], node).toBeCloseTo(30, 1); expect(reaches(after, node)[0], node).toBeCloseTo(0, 1); }
  for (const node of ["C_head_frame", "C_head_drum", "C_head_hood", "C_drive", "C_scraper"]) expect([before[node]!.length, after[node]!.length], node).toEqual([0, 1]); for (const node of ["C_tail_frame", "C_tail_drum", "C_tail_guard", "C_feed_hopper"]) expect([before[node]!.length, after[node]!.length], node).toEqual([1, 0]);
  expect([before.C_cord_switches!.length, after.C_cord_switches!.length]).toEqual([2, 2]);
});
test("a return roller that can be reached from the ground has a guard", () => {
  each((at, out, name) => { const held = out.C_roller_guards!.map((m) => m[3]!); for (const m of out.C_return_rollers!) if (m[11]! < 2.4 && along(at, m) > 3) expect(held.some((x) => Math.abs(x - m[3]!) < 1e-6), `${name} at ${m[11]!.toFixed(2)} m`).toBe(true); });
});
test("open, empty and half full: only what is meant goes", () => {
  const bare = layout({ ...stored, J_cover: 0, J_stone_load: 0 }, size); expect(Object.keys(bare).filter((k) => bare[k]!.length !== first[k]!.length).sort()).toEqual(["C_cover", "C_hopper_stone", "C_stone"]);
  const some = layout({ ...stored, J_load_from: 6, J_load_to: 12 }, size); expect(some.C_stone!.map((m) => +along(stored as never, m).toFixed(3))).toEqual([6.6, 8.1, 9.6, 11.1]); expect(some.C_hopper_stone).toEqual([]);
});
