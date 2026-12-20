// The README's table "A unit and the hands", every cell played against this engine. A cell as it was is held to what the older engine
// did there, step for step (recorded by tools/hands-table.ts); a cell changed on purpose is held to the table, and a unit that ends at
// the road's edge holds nobody up for more than a few seconds.
import { expect, test } from "bun:test";
import { INPUTS, play, STATES, type Outcome } from "./table.ts";
import * as E from "../src/index.ts";

const readme = await Bun.file(new URL("../README.md", import.meta.url)).text();
const recorded = (await Bun.file(new URL("./hands-table.origin.json", import.meta.url)).json()) as { commit: string; cells: Record<string, Outcome> };
/** The table's lines: the header (the inputs) and a line for every state. */
const lines = readme.slice(readme.indexOf("## A unit and the hands")).split("\n").filter((l) => l.startsWith("| ")).map((l) => l.split("|").slice(1, -1).map((x) => x.trim()));

test("the table has every state and every input, once", () => {
  expect(lines[0]).toEqual(["state", ...INPUTS]); expect(lines.slice(1).map((l) => l[0])).toEqual([...STATES]);
  expect(recorded.commit.startsWith("d0bcf2192")).toBe(true); expect(readme.replace(/\s+/g, " ").includes("from Leitbild d0bcf2192")).toBe(true);
});

for (const row of lines.slice(1)) {
  const state = row[0] as typeof STATES[number];
  test(`a unit ${state}: every input as the table says`, () => {
    INPUTS.forEach((input, k) => {
      const cell = row[k + 1]!, end = cell.split(" ")[0]!, changed = /\([a-e]\)$/.test(cell), o = play(E, state, input), where = `${state} | ${input}`;
      expect(o.end, where).toBe(end);
      if (!changed) expect(o, `${where}: as it was`).toEqual(recorded.cells[where]!);
      else if (end.endsWith("edge")) expect(o.waited, `${where}: held up behind it, s`).toBeLessThanOrEqual(3);
    });
  });
}
