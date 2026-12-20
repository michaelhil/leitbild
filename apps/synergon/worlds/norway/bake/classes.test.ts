import { expect, test } from "bun:test"; import { BUILDINGS } from "../facts.ts"; import { CLASSES } from "../character.ts"; import { classesOf, countsOf, placeOf, settle } from "./classes.ts";
const raw = (b: [number, number, number, string][]) => Int32Array.from(b.flatMap(([e, n, a, k]) => [e * 100, n * 100, a * 10, (BUILDINGS as readonly string[]).indexOf(k)]));
test("houses 50 m apart are one settlement, a barn links nothing, a school reaches further", () => {
  const b = settle(raw([[0, 0, 100, "house"], [60, 0, 100, "house"], [200, 0, 100, "house"], [130, 0, 100, "barn"], [2000, 0, 100, "house"], [2200, 0, 900, "school"], [2600, 0, 100, "house"]])); expect([...b.home]).toEqual([0, 0, 2, -1, 4, 4, 6]); expect(b.size[0]).toBe(2); expect(b.near(40, 20, 100)).toBe(1); expect(b.near(1000, 0, 100)).toBe(-1);
});
test("a village is a village, the same cells read from two windows get the same class", () => {
  const b: [number, number, number, string][] = []; for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) b.push([500000 + i * 45, 7000000 + j * 45, 110, "house"]); const s = settle(raw(b)), all = [...b.keys()], none = new Int32Array(s.n), anchors = new Int32Array(s.n); anchors[0] = 1;
  const one = classesOf(s, all, { anchors, shore: none, quays: none }, 4990, 69990, 30, 30, () => 0), two = classesOf(s, all, { anchors, shore: none, quays: none }, 4998, 69998, 10, 10, () => 0); expect(CLASSES[one[12 * 30 + 12]!]).toBe("village"); expect(CLASSES[one[0]!]).toBe("none");
  for (let j = 1; j < 9; j++) for (let i = 1; i < 9; i++) expect(two[j * 10 + i]).toBe(one[(j + 8) * 30 + i + 8]!);
  const farm = classesOf(s, all, { anchors, shore: none, quays: none }, 4990, 69990, 30, 30, () => .9); expect(CLASSES[farm[9 * 30 + 15]!]).toBe("farm");
});
test("cabins are nobody's home: a hundred and fifty of them are a cabin area, not a village, and the houses of a village beside them stay one", () => {
  const b: [number, number, number, string][] = []; for (let i = 0; i < 15; i++) for (let j = 0; j < 10; j++) b.push([500000 + i * 45, 7000000 + j * 45, 80, "cabin"]); for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) b.push([500680 + i * 45, 7000000 + j * 45, 110, "house"]);
  const s = settle(raw(b)), none = new Int32Array(s.n), w = 26, h = 10, folk = new Float64Array(w * h), c = classesOf(s, [...b.keys()], { anchors: none, shore: none, quays: none }, 4998, 69998, w, h, () => 0, folk), part = (from: number, to: number) => placeOf(countsOf(c, folk, (function* () { for (let j = 0; j < h; j++) for (let i = from; i < to; i++) yield j * w + i; })()));
  expect(s.size[0]).toBe(294); expect(s.lived[0]).toBe(144); expect(part(0, 8)).toBe("cabin area"); expect(part(10, 18)).toBe("village"); expect(part(20, 26)).toBe("open country");
});
