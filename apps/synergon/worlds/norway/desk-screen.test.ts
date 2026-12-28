import { expect, test } from "bun:test"; import { deskIn, ROW, topOf } from "./desk-screen.ts";

const speed = { says: "Speed", is: "132 km/h", more: "Power 3" }, signal = { says: "Main signal Ski S2", is: "Proceed", lamps: { colours: ["green", "red", "green"], lit: "ldb" } }, said = (desk: unknown) => deskIn({ eye: { desk } });
test("the page takes what is said of the two screens as it is, and nothing in another form", () => {
  expect(said([[speed], [signal]])).toEqual([[speed], [signal]] as never); expect(said([[], []])).toEqual([[], []]); expect(deskIn({ eye: {} })).toBeUndefined();
  // a row may flash, and its side text may warn; neither as anything but true
  const loud = { ...speed, more: "Vigilance warns", warns: true, flashes: true }; expect(said([[loud], []])).toEqual([[loud], []] as never); expect(said([[{ ...speed, warns: "yes" }], []])).toBeUndefined(); expect(said([[{ ...speed, flashes: 1 }], []])).toBeUndefined();
  for (const bad of [[[speed]], [[speed], "x"], [[speed, speed, speed, speed, speed], []], [[{ says: "Speed" }], []], [[{ ...speed, is: "x".repeat(61) }], []], [[{ ...signal, lamps: { colours: ["blue"], lit: "l" } }], []], [[{ ...signal, lamps: { colours: ["red"], lit: "ll" } }], []], [[{ ...signal, lamps: { colours: ["red"], lit: "x" } }], []], [[null], []]]) expect(said(bad)).toBeUndefined();
});
test("the train of the library has the two screens the page paints, turned towards the driver", async () => {
  const text = await Bun.file(new URL("../../assets/electric-regional-train/spec/rig.toml", import.meta.url)).text(), { nodes } = Bun.TOML.parse(text) as { nodes: Record<string, { parent: string; rpy: string[] }> };
  for (const [side, turn] of [["left", "panel.turn"], ["right", "-panel.turn"]] as const) { const s = nodes[`S_cab_front_screen_${side}`]!; expect(s.parent).toBe("C_cab_front"); expect(s.rpy[2]).toBe(turn); }
});
test("no row lies on another or over the edge, and of three the last stands at the bottom, clear of the levers' heads", () => {
  for (let n = 1; n < 5; n++) for (let i = 0; i < n; i++) { const top = topOf(i, n); expect(top + ROW).toBeLessThanOrEqual(1); if (i) expect(top).toBeGreaterThanOrEqual(topOf(i - 1, n) + ROW); }
  expect([0, 1, 2].map((i) => topOf(i, 3))).toEqual([0, .25, .75]);
});
