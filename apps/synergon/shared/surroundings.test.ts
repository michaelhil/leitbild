import { expect, test } from "bun:test";
import type { Manifest } from "./manifest.ts";
import { leftOut } from "./surroundings.ts";

const node = (id: string, parent: string | null, ...tags: string[]) => ({ id, parent, tags });
const of = (...components: ReturnType<typeof node>[]) => ({ components, surfaces: [] }) as unknown as Pick<Manifest, "components" | "surfaces">;

test("a scene leaves out what a thing is drawn standing in, and shows what fills it", () => {
  const vessel = of(node("C_vessel", null), node("C_lead", "C_vessel", "surroundings"), node("C_cold_lead", "C_lead"), node("C_beads_down", "C_lead"), node("C_floor", "C_vessel", "surroundings"));
  expect([...leftOut(vessel, ["C_cold_lead"])].sort()).toEqual(["C_beads_down", "C_floor"]);
  expect([...leftOut(vessel)].sort()).toEqual(["C_beads_down", "C_cold_lead", "C_floor", "C_lead"]);
  expect([...leftOut(of(node("C_belt", null), node("C_stone", "C_belt", "surroundings")), ["C_stone"])]).toEqual([]);
});
