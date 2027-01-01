// The keys and sticks of a table that says what its levers do, and of something in hand (levers.ts).
import { expect, test } from "bun:test"; import type { Work } from "@leitbild/view"; import type { Control, Setting } from "../../shared/simulation.ts"; import { SIMULATIONS } from "../../simulations/index.ts"; import { FIXED } from "./input.ts"; import { keyed, tableOf } from "./levers.ts";
const control = (lever: string, ends: [string, string], from: -1 | 0 = -1): Control => ({ signal: lever.replace("-", ""), label: lever, ends, from, lever, by: [[], []] });

test("a lever has the keys and the stick of its word, first end first; a minus turns it round, what the table says besides stays behind, and twice is the same as once", () => {
  const settings: Setting[] = [{ id: "stop", label: "Stop", options: [{ id: "on", label: "On", lever: "brake", by: ["KeyO"] }, { id: "off", label: "Off" }] }], table = keyed({ controls: [control("go", ["Back", "Ahead"]), { ...control("-turn", ["Left", "Right"]), by: [["station:a"], []] }], settings });
  expect(table.controls!.map((c) => c.by)).toEqual([[["KeyS", "axis1"], ["KeyW", "-axis1"]], [["KeyA", "-axis0", "station:a"], ["KeyD", "axis0"]]]); expect(table.settings[0]!.options.map((o) => o.by)).toEqual([["Space", "button6", "KeyO"], undefined]); expect(keyed(table)).toEqual(table);
  expect(() => keyed({ controls: [control("goes", ["a", "b"])], settings: [] })).toThrow("No lever is called goes"); const plain = { controls: [{ ...control("go", ["a", "b"]), lever: undefined } as unknown as Control], settings: [] }; expect(keyed(plain)).toBe(plain);
});
test("a machine with its real levers has them on the keys of those, and the arms stay where they are on every machine", () => {
  const by = Object.fromEntries(keyed({ controls: [control("wheel", ["Right", "Left"]), control("throttle", ["Up", "Down"], 0), control("brake", ["Up", "Down"], 0), control("lift", ["Lower", "Raise"])], settings: [] }).controls!.map((c) => [c.signal, c.by]));
  expect(by.wheel).toEqual([["KeyD", "axis0"], ["KeyA", "-axis0"]]); expect(by.throttle![1]).toEqual(["KeyW", "button7"]); expect(by.brake![1]).toEqual(["Space", "button6"]); expect(by.lift).toEqual([["KeyK", "axis3"], ["KeyI", "-axis3"]]);
});
test("something in hand is a table: one lever for each word, two ends where it goes both ways, and the look on what is left", () => {
  const work = (lever: string, more: Partial<Work> = {}): Work => ({ id: lever, lever, component: "/x", action: "a", name: lever, held: true, rest: 0, ends: [-1, 1], label: lever, says: ["Less", "More"], ...more }), look = [{ ...control("-look across", ["Left", "Right"]), signal: "camera-round" }];
  const table = tableOf({ works: [work("go"), work("turn"), work("turn", { component: "/y" }), work("brake", { ends: [0, 1] }), work("own 1", { held: false, ends: [0, 1] })], ofs: [] }, look); expect(table.map((c) => [c.signal, c.from])).toEqual([["lever go", -1], ["lever turn", -1], ["lever brake", 0], ["lever own 1", 0], ["camera-round", -1]]);
  expect(table.at(-1)!.by).toEqual([["ArrowLeft", "-axis2"], ["ArrowRight", "axis2"]]); expect(tableOf({ works: [work("lift"), work("tilt")], ofs: [] }, look).at(-1)!.by).toEqual([["ArrowLeft"], ["ArrowRight"]]);
});
test("no machine has two things on one key or button, nor one that every bar has for itself; and every lever can be reached with the keys", async () => {
  for (const [id, { load }] of Object.entries(SIMULATIONS)) { const { controls = [], settings } = (await load()).simulation; if (!controls.length) continue; const all = [...controls.map((c) => c.by.flat()), ...settings.map((s) => [...new Set(s.options.flatMap((o) => o.by ?? []))])].flat();
    expect([id, all.filter((k, i) => all.indexOf(k) < i || FIXED.includes(k))]).toEqual([id, []]); expect([id, controls.filter((c) => !c.by[1].some((k) => /^(Key|Arrow|Digit|Space)/.test(k))).map((c) => c.signal)]).toEqual([id, []]); }
});
