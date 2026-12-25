// The switchyard row as a circuit: two rows side by side, as LD-01's yard has them. Everything is read from the list of conductors that is also drawn.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { switchyard } from "../scenes/standing.ts";
import { loadParams } from "./params.ts";
import { apart, between, row, span, unit, type Conductor } from "./yard.ts";

const table = loadParams(join(import.meta.dir, "..", "assets", "switchyard-row", "params"), ["row"]), n = { p: (k: string) => table.num(k), arr: (k: string) => table.arr(k) }, one = row(n);
/** How far a busbar tube hangs through over a row of 21 m, computed; it is drawn straight. */
const SAG = .19;
/** Both rows, the second one 21 m to the right; a switch is known by its row and its name. */
const yard = [0, 1].flatMap((i) => one.live.map((w): Conductor => ({ ...w, id: w.id.startsWith("bar") || w.id === "wire" ? w.id : `${i} ${w.id}`, line: w.line.map(([x, y, z]) => [x, y - 2 * i * n.p("row.half"), z]) })));
const ends = [0, 1].flatMap((i) => (n.arr("at.voltage") as number[]).map((x) => ({ at: x, row: i })));
/** Which conductors hang together, by joints of a centimetre. */
function groups(list: Conductor[]): number[] {
  const up = list.map((_, i) => i), top = (i: number): number => up[i] === i ? i : (up[i] = top(up[i]!)), meets = (a: Conductor, b: Conductor) => [a.line[0]!, a.line.at(-1)!].some((p) => b.line.slice(1).some((q, j) => apart(p, p, b.line[j]!, q) < .01));
  for (const [i, a] of list.entries()) for (const [j, b] of list.entries()) if (j < i && a.phase === b.phase && (meets(a, b) || meets(b, a))) up[top(i)] = top(j);
  return list.map((_, i) => top(i));
}
/** The four circuits of a phase: whether they all hang together. */
const joined = (list: Conductor[]) => { const g = groups(list); return one.phases.map((y, phase) => new Set(ends.map((e) => g[list.findIndex((w) => w.phase === phase && apart([e.at, y - 2 * e.row * n.p("row.half"), n.p("row.live")], [e.at, y - 2 * e.row * n.p("row.half"), n.p("row.live")], w.line[0]!, w.line.at(-1)!) < .01)])).size === 1); };

test("in every phase the two busbars and all four circuits hang together, and no phase meets another", () => {
  expect(joined(yard)).toEqual([true, true, true]);
  const g = groups(yard); expect(one.phases.map((_, phase) => new Set(yard.flatMap((w, i) => w.phase === phase ? [g[i]] : [])).size)).toEqual([1, 1, 1]);
});
test("any one breaker out, or either busbar dead, and all four circuits stay joined", () => {
  const without = (gone: (w: Conductor) => boolean) => joined(yard.filter((w) => !gone(w))).every(Boolean), breakers = [0, 1].flatMap((i) => [1, 2, 3].map((b) => `${i} breaker ${b}`));
  expect(breakers.filter((id) => !yard.some((w) => w.id === id) || !without((w) => w.id === id))).toEqual([]);
  expect(["bar 1", "bar 2"].filter((id) => !without((w) => w.id === id))).toEqual([]);
  expect(without((w) => w.id === "0 breaker 1" || w.id === "0 breaker 2")).toBe(false);         // the test can say no: this circuit has lost both its ways
});
test("between phases 4.2 m, to earthed steel 3.4 m, above the ground 5.9 m", () => {
  const sag = (w: Conductor) => w.id.startsWith("bar") ? SAG : 0, near = yard.flatMap((a, i) => yard.slice(i + 1).filter((b) => b.phase !== a.phase).map((b) => between(a, b) - a.r - b.r - Math.max(sag(a), sag(b))));
  expect(Math.min(...near)).toBeGreaterThan(4.2);
  expect(Math.min(...yard.flatMap((w) => w.line.map((p) => p[2] - w.r - sag(w))))).toBeGreaterThan(5.9);
  // the legs of the portals, left and right of each row, and their beams
  const half = n.p("row.half"), wide = Math.max(...n.arr("portal.leg") as number[]) / 2, beam = n.p("portal.beam"), over = n.p("row.over"), steel = one.portals.flatMap((x) => [[[x, half, 0], [x, half, over + beam]], ...[0, 1].flatMap((i) => [[[x, half - 2 * i * half, over + beam / 2], [x, -half - 2 * i * half, over + beam / 2]], [[x, -half - 2 * i * half, 0], [x, -half - 2 * i * half, over + beam]]])] as [[number, number, number], [number, number, number]][]);
  const wires = yard.filter((w) => !w.id.startsWith("bar")); expect(Math.min(...wires.flatMap((w) => w.line.slice(1).flatMap((q, j) => steel.map(([a, b]) => apart(w.line[j]!, q, a, b) - w.r - (a[2] ? beam / Math.SQRT2 : wide))))) ).toBeGreaterThan(3.4);
});
test("a line's wires end at the terminals of the row, and keep their distance from one another, the earth wires and the ground", () => {
  const t = loadParams(join(import.meta.dir, "..", "assets", "line-end-tower", "params"), ["line"]), line = span({ p: (k) => t.num(k), arr: (k) => t.arr(k) }), long = t.num("line.long"), portal = one.portals.at(-1)!, last = (n.arr("at.voltage") as number[])[1]!;
  const moved = line.live.map((w): Conductor => ({ ...w, line: w.line.map(([x, y, z]) => [x + long + portal, y, z]) }));
  for (const [phase, y] of one.phases.entries()) { const end = moved.filter((w) => w.phase === phase).at(-1)!.line.at(-1)!; expect(Math.hypot(end[0] - last, end[1] - y, end[2] - n.p("row.live"))).toBeLessThan(.01); }
  const gap = (a: Conductor, b: Conductor) => between(a, b) - a.r - b.r; expect(Math.min(...line.live.flatMap((a, i) => line.live.slice(i + 1).filter((b) => b.phase !== a.phase).map((b) => gap(a, b))))).toBeGreaterThan(4.2);
  expect(Math.min(...line.live.flatMap((a) => line.earth.map((b) => gap(a, b))))).toBeGreaterThan(3.4); expect(Math.min(...line.live.flatMap((w) => w.line.map((p) => p[2])))).toBeGreaterThan(5.9);
  // the line beside it, 21 m away
  expect(2 * n.p("row.half") - 2 * Math.max(...t.arr("line.phases") as number[])).toBeGreaterThan(4.2);
});
/** The numbers of an asset, as the drawing code reads them. */
const numbers = (asset: string, group: string) => { const t = loadParams(join(import.meta.dir, "..", "assets", asset, "params"), [group]); return { p: (k: string) => t.num(k), arr: (k: string) => t.arr(k) }; };
test("the unit's bus makes a ring through the three transformers, their neutrals one star, and each phase comes to its own place in the row", () => {
  const c = numbers("unit-connection", "unit"), u = unit(c, numbers("generator-step-up-transformer", "transformer")), windings = [0, 1, 2].map((i) => u.taps.slice(2 * i, 2 * i + 2).map((w) => w.phase));
  expect(windings).toEqual([[0, 1], [1, 2], [2, 0]]);
  // every tap starts on the tube of its own phase and touches no other phase's
  const tubes = u.tubes.filter((w) => w.line.length === 2);
  for (const tap of u.taps) for (const tube of tubes) { const gap = between(tap, tube); if (tap.phase === tube.phase) expect(gap).toBeLessThan(.01); else expect(gap - tap.r - tube.r).toBeGreaterThan(.3); }
  for (const [i, a] of u.taps.entries()) for (const b of u.taps.slice(i + 1)) expect(between(a, b) - a.r - b.r).toBeGreaterThan(a.phase === b.phase ? -1 : .3);
  expect(new Set(groups(u.star)).size).toBe(1); expect(u.star.filter((w) => w.id === "earth").length).toBe(1);
  // the house's transformers stand 3 m nearer the hall, and the taps end on their terminals
  const a = numbers("unit-auxiliary-transformer", "transformer"), house = c.arr("house.terminals") as number[]; for (const [i, v] of [a.arr("low.at")[0]! - 3, a.arr("low.at")[1]!, a.p("cover.top") + a.p("low.long") + a.arr("low.cap")[1]! / 2].entries()) expect(house[i]!).toBeCloseTo(v, 6);
  expect(c.p("house.along")).toBe(-3);
  // from the transformers to the yard: one wire for each phase, ending where the row begins
  const g = groups(u.high), first = one.portals[0]!, to = c.arr("gate.at")[0]! + c.p("line.long");
  for (const [phase, y] of one.phases.entries()) { const mine = u.high.flatMap((w, i) => w.phase === phase ? [i] : []), end = u.high[mine.at(-1)!]!.line.at(-1)!; expect(new Set(mine.map((i) => g[i])).size).toBe(1); expect(Math.hypot(end[0] - to - (n.arr("at.voltage") as number[])[0]! + first, end[1] - y, end[2] - n.p("row.live"))).toBeLessThan(.01); }
});
test("the unit's wires keep 4.2 m from one another, 3.4 m from star bar, earth wires, portal and fire walls, 5.9 m from the ground", () => {
  const c = numbers("unit-connection", "unit"), u = unit(c, numbers("generator-step-up-transformer", "transformer")), [x, half, over] = c.arr("gate.at") as [number, number, number], beam = c.p("portal.beam"), gap = (a: Conductor, b: Conductor) => between(a, b) - a.r - b.r, least = (l: number[]) => Math.min(...l);
  expect(least(u.high.flatMap((a, i) => u.high.slice(i + 1).filter((b) => b.phase !== a.phase).map((b) => gap(a, b))))).toBeGreaterThan(4.2);
  const steel: Conductor[] = [...[-half, half].map((y): Conductor => ({ id: "leg", phase: -1, r: c.arr("portal.leg")[0]! / 2, line: [[x, y, 0], [x, y, over + beam]] })), { id: "beam", phase: -1, r: beam / Math.SQRT2, line: [[x, -half, over + beam / 2], [x, half, over + beam / 2]] }, ...u.star, ...u.earth, ...[30, 18, 6, -6, -18].map((y): Conductor => ({ id: "wall", phase: -1, r: .15, line: [[-8, y, 10.2], [8, y, 10.2]] }))];
  expect(steel.map((s) => [s.id, least(u.high.map((w) => gap(w, s)))] as const).filter(([, d]) => d < 3.4)).toEqual([]);
  expect(least(u.high.flatMap((w) => w.line.map((p) => p[2])))).toBeGreaterThan(5.9);
});
test("the whole yard as its scene stands: wires of two circuits keep their distances, and every circuit ends on its own phase", () => {
  const u = unit(numbers("unit-connection", "unit"), numbers("generator-step-up-transformer", "transformer")), line = span(numbers("line-end-tower", "line")), all: (Conductor & { of: string })[] = [];
  const parts: Record<string, Conductor[]> = { "unit-connection": [...u.high, ...u.star, ...u.earth], "switchyard-row": one.live, "line-end-tower": [...line.live, ...line.earth] };
  switchyard((of, asset, _label, x, y, z, yaw = 0) => { const s = yaw === 180 ? -1 : 1; for (const w of parts[asset] ?? []) all.push({ ...w, phase: s < 0 && w.phase >= 0 ? 2 - w.phase : w.phase, of, line: w.line.map(([a, b, c]) => [x + s * a, y + s * b, z + c]) }); });
  const live = all.filter((w) => w.phase >= 0), bad: string[] = [];
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) if (a.of !== b.of && a.phase !== b.phase) { const gap = between(a, b) - a.r - b.r, need = a.phase >= 0 && b.phase >= 0 ? 4.2 : 3.4; if (gap < need) bad.push(`${a.of} ${a.id} ${a.phase} and ${b.of} ${b.id} ${b.phase}: ${gap.toFixed(2)} m`); }
  expect(bad).toEqual([]);
  // unit, three lines and two rows hang together in every phase
  const g = groups(live); expect([0, 1, 2].map((phase) => new Set(live.flatMap((w, i) => w.phase === phase ? [g[i]] : [])).size)).toEqual([1, 1, 1]);
});
