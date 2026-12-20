// bun test generator — ports and views on D_ datums (spec `port`, `view`), the spec's `layer` and a spec material's `screen`: validation at load, resolution in the build.
import { test, expect, afterAll } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { viewsOf } from "../shared/manifest.ts";
import { loadSpec, assemble, portProblems, paletteOf, viewProblems } from "./assemble.ts";
import { loadParams } from "./params.ts";

const root = mkdtempSync(join(tmpdir(), "synergon-ports-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
let n = 0;
/** A spec folder with one assembly root, a floor anchor and the given extra nodes (TOML), plus a params folder. */
function asset(nodes: string, params = "", top = "") {
  const dir = join(root, String(n++)), spec = join(dir, "spec"), par = join(dir, "params");
  mkdirSync(spec, { recursive: true }); mkdirSync(par, { recursive: true });
  writeFileSync(join(spec, "rig.toml"), `asset = "t"\ntitle = "T"\ngroups = []\n${top}\n[nodes.C_root]\nlabel = "Root"\nassembly = true\n\n[nodes.D_floor]\nparent = "C_root"\n\n${nodes}`);
  writeFileSync(join(par, "devices.toml"), params);
  return { spec, par };
}
const W = `[ports]\nload = { value = 600, unit = "W", class = "assumed", basis = "standard_default", tier = "layout", evidence = "typical" }\n` +
  `rating = { value = 16, unit = "A", class = "assumed", basis = "standard_default", tier = "layout", evidence = "typical" }\n` +
  `metres = { value = 1, unit = "m", class = "invented", tier = "layout", evidence = "x" }\n`;

test("a valid port is resolved into the datum, with defaults, load and rating through the parameters", async () => {
  const a = asset(`[nodes.D_port_power]\nparent = "C_root"\nlabel = "Power"\nport = { class = "power.c14", dir = "in", load = "ports.load" }\n\n` +
    `[nodes.D_port_way]\nparent = "C_root"\nport = { class = "power.terminal", dir = "out", wiring = "fixed", count = 12, rating = "ports.rating" }\n`, W, `layer = "cabling"`);
  const spec = loadSpec(a.spec), params = loadParams(a.par, spec.groups);
  expect(spec.layer).toBe("cabling");
  const asm = await assemble(spec, params, { srcDir: join(root, "none") });
  expect(asm.errors).toEqual([]);
  expect(asm.datums.find((d) => d.id === "D_port_power")!.port).toEqual({ class: "power.c14", dir: "in", wiring: "cord", count: 1, load: 600 });
  expect(asm.datums.find((d) => d.id === "D_port_way")!.port).toEqual({ class: "power.terminal", dir: "out", wiring: "fixed", count: 12, rating: 16 });
  expect(asm.datums.find((d) => d.id === "D_floor")!.port).toBeUndefined();
  expect([...params.usage.get("D_port_power")!]).toEqual(["ports.load"]);
});

test("a load in the wrong unit, or naming no parameter, stops the build", async () => {
  for (const [key, want] of [["ports.metres", "one non-negative number in W"], ["ports.nothing", "unknown parameter"]]) {
    const a = asset(`[nodes.D_port_power]\nparent = "C_root"\nport = { class = "power.c14", dir = "in", load = "${key}" }\n`, W);
    const asm = await assemble(loadSpec(a.spec), loadParams(a.par, []), { srcDir: join(root, "none") });
    expect(asm.errors.join("\n")).toContain(want);
  }
});

test("invalid port tables and layers are refused at load", () => {
  expect(portProblems({ class: "power.c14", dir: "in" })).toEqual([]);
  const bad: [unknown, string][] = [
    [{ class: "Power.C14", dir: "in" }, "class"], [{ class: "power", dir: "in" }, "class"], [{ class: "power.c14", dir: "up" }, "dir"],
    [{ class: "power.c14", dir: "in", wiring: "wireless" }, "wiring"], [{ class: "power.c14", dir: "in", count: 0 }, "count"],
    [{ class: "power.c14", dir: "in", count: 2.5 }, "count"], [{ class: "power.c14", dir: "in", count: "4" }, "count"],
    [{ class: "power.c14", dir: "in", load: 600 }, "load"], [{ class: "power.c14", dir: "in", colour: "red" }, "unknown field"], ["power.c14", "table"],
  ];
  for (const [port, word] of bad) expect(portProblems(port).join(" ")).toContain(word);
  const onComponent = asset(`[nodes.C_part]\nparent = "C_root"\nassembly = true\nport = { class = "power.c14", dir = "in" }\n`);
  expect(() => loadSpec(onComponent.spec)).toThrow("a port belongs on a D_ node");
  const badDir = asset(`[nodes.D_port]\nparent = "C_root"\nport = { class = "power.c14", dir = "sideways" }\n`);
  expect(() => loadSpec(badDir.spec)).toThrow("port dir 'sideways'");
  expect(() => loadSpec(asset("", "", `layer = "Cabling Layer"`).spec)).toThrow("layer");
});

const SEES = `[camera]\nwide = { value = 82, unit = "deg", class = "document", tier = "layout", evidence = "x" }\nhigh = { value = [40, 60], unit = "deg", class = "invented", tier = "layout", evidence = "x" }\n`;
test("views stand on their datums, their angles through the parameters; the list has the head's first, then the one from outside, then the others as they are written", async () => {
  const of = async (nodes: string) => { const a = asset(nodes, SEES); return assemble(loadSpec(a.spec), loadParams(a.par, []), { srcDir: join(root, "none") }); }, node = (id: string, view: string) => `[nodes.${id}]\nparent = "C_root"\nview = { ${view} }\n`;
  const asm = await of(node("D_lens", 'label = "Long lens", across = "camera.wide", zoom = "zoom"') + node("D_back", 'label = "Back", high = "camera.wide", mirror = true') + node("D_eye", 'label = "Seat", across = "camera.wide", high = ["camera.high[0]", "camera.high[1]"], head = true'));
  expect(asm.errors).toEqual([]); const all = viewsOf(asm.datums), deg = (x?: number) => Math.round(x! * 1800 / Math.PI) / 10; expect(all.map((v) => [v.id, v.node])).toEqual([["seat", "D_eye"], ["outside", undefined], ["long-lens", "D_lens"], ["back", "D_back"]]);
  expect([all[0]!.across, ...all[0]!.high!, all[2]!.across, ...all[3]!.high!].map(deg)).toEqual([82, 40, 60, 82, 82, 82]); expect([all[2]!.zoom, all[2]!.high, all[3]!.mirror, all[3]!.across]).toEqual(["zoom", undefined, true, undefined]);
  expect(viewsOf([]).map((v) => v.id)).toEqual(["outside"]); expect((await of(node("D_lens", 'label = "Lens", across = "2 * camera.wide + 1"'))).errors.join()).toContain("between 0 and 180 degrees");
  expect(viewProblems({ label: "Lens", across: "camera.wide" })).toEqual([]);
  for (const [view, word] of [[{ label: "Lens" }, "across or high"], [{ across: 1 }, "label"], [{ label: "Outside", across: 1 }, "every model has"], [{ label: "Lens", high: [1, 2, 3] }, "least and the most"], [{ label: "Lens", high: 1, zoom: 2 }, "reading"], [{ label: "Lens", high: 1, mirror: "yes" }, "mirror is true"], [{ label: "Lens", high: 1, tilt: 2 }, "unknown field"], ["lens", "table"]] as const) expect(viewProblems(view).join(" ")).toContain(word);
  expect(() => loadSpec(asset(node("D_a", 'label = "Lens", high = 1') + node("D_b", 'label = "lens", high = 1')).spec)).toThrow("has the name of that of 'D_a'");
  expect(() => loadSpec(asset(node("C_part", 'label = "Lens", high = 1').replace("\nview", "\nassembly = true\nview")).spec)).toThrow("a view belongs on a D_ node");
});

test("a spec's own material may name a built-in screen picture; a name the generator does not have stops the build", () => {
  const own = (screen: string) => paletteOf(loadSpec(asset("", "", `[materials]\nscreen_own = { color = "#000000", screen = "${screen}" }\nplain = { color = "#202020" }\n`).spec));
  const palette = own("screen_overview");
  expect(palette.screen_own.emissiveTexture).toBe("screen_overview");
  expect(palette.plain.emissiveTexture).toBeUndefined();
  expect(() => own("screen_nowhere")).toThrow("screen 'screen_nowhere' is not a built-in picture");
});
