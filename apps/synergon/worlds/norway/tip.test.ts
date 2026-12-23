import { expect, test } from "bun:test"; import { tipIn, tipSays } from "./tip.ts";

test("a place to tip at is said whole or not at all", () => {
  const tip = tipIn("11.474726,59.004665,12")!; expect(tip.within).toBe(12); expect(tip.at.every(Number.isFinite)).toBe(true);
  for (const wrong of [null, "", "11.47,59", "11.47,59,", "11.47,59,0", "a,59,12", "11.47,95,12", "11.47,59,12,1"]) expect(tipIn(wrong)).toBeUndefined();
});
test("its sign says how far it is until it counts, and to those in no machine what it is", () => {
  const tip = tipIn("11.474726,59.004665,12")!, off = (m: number): [number, number] => [tip.at[0] + m, tip.at[1]];
  expect(tipSays(tip, off(45))).toBe("50 m"); expect(tipSays(tip, off(12.1))).toBe("10 m"); expect(tipSays(tip, off(11.9))).toBe("Tip here"); expect(tipSays(tip)).toBe("Tip here");
});
