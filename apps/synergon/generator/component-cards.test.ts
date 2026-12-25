// The component page's cards (generator/component-cards.ts), made from the library as it is built here, and the 3-D models held
// against the facts the library states. No component is named: what holds, holds for all of them. `some`: how many at least the whole library
// has of a thing; a part check builds one asset, which may have none of it.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRoomLibrary, PART } from "../server/room-library.ts";
import { COMMON, read } from "@shared/components";
import { comesOut, type CardPart, type ComponentCard } from "../shared/component-card.ts";
import type { Manifest } from "../shared/manifest.ts";
import { BODIES } from "../shared/reach.ts";
import { SIMULATIONS } from "../simulations/index.ts";
import { hrefOf, readAt, type At } from "../viewer/src/component-address.ts";
import { card, cardFiles, cardList, taken } from "./component-cards.ts";
import { changes, drawn, pictureOf, PICTURES, shapeOf } from "./gallery-shape.ts";

const tmp = mkdtempSync(join(tmpdir(), "synergon-cards-")); let cards: ComponentCard[], library: Awaited<ReturnType<typeof loadRoomLibrary>>;
beforeAll(async () => { library = await loadRoomLibrary(join(tmp, "build")); cards = library.cards; }, 400_000);   // builds the whole library: a safety net, not a speed limit
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const some = (n: number, least = 1) => { if (!PART) expect(n).toBeGreaterThanOrEqual(least); };
const every = () => cards.flatMap((c) => [...c.facts.map((f) => [c.id, f] as const), ...c.parts.flatMap((p) => p.facts.map((f) => [c.id + "/" + p.id, f] as const))]);

test("every asset has one card, each id is there once, and the list and the files are the cards", () => {
  expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
  for (const r of library.catalog.releases) expect(cards.map((c) => c.id)).toContain(r.asset);
  expect(cardList(cards).map((x) => x.id)).toEqual(cards.map((c) => c.id));
  expect(cardFiles(cards).map(([name]) => name)).toEqual(["index.json", ...cards.map((c) => c.id + ".json")]);
});

// The model as this computer builds it, held against the shape its picture was drawn of (gallery-shape.ts): another computer's last digit is no other model.
test("every component with a model has its picture in the gallery, of this model and no earlier one", () => {
  const missing: string[] = [], earlier: string[] = [], want = new Set<string>(), there = readdirSync(PICTURES).filter((f) => /\.(webp|json)$/.test(f)), shown = cards.filter((c) => c.release); some(shown.length);
  for (const c of shown) {
    const was = drawn(c.id), file = was && pictureOf(c.id, was); if (!file || !there.includes(file)) { missing.push(c.id); continue; }
    want.add(file).add(c.id + ".shape.json"); const other = changes(was, shapeOf(library.files.get(library.catalog.releases.find((r) => r.id === c.release)!.modelUrl)!, c.root)); if (other.length) earlier.push(`${c.id}: ${other.slice(0, 4).join(", ")}${other.length > 4 ? ` and ${other.length - 4} more` : ""}`);
  }
  expect({ "missing, made by bun tools/component-pictures.ts": missing, "of an earlier model": earlier, "of nothing there is": PART ? [] : there.filter((f) => !want.has(f) && !missing.includes(f.split(".")[0]!)) }).toEqual({ "missing, made by bun tools/component-pictures.ts": [], "of an earlier model": [], "of nothing there is": [] });
});

test("no card shows a value that cannot be used, and every value says how it is known", () => {
  expect(every().filter(([, f]) => f.fault).map(([at, f]) => `${at} ${f.name}: ${f.fault}`)).toEqual([]);
  expect(every().filter(([, f]) => f.value !== undefined && !f.known).map(([at, f]) => `${at} ${f.name}`)).toEqual([]);
});

test("the shared components are marked as such, and each says the heading it stands under", () => {
  const dir = join(tmp, "headings"); for (const [id, text] of [["kettle", `[carried.synergon]\ngroup = "Kitchen"\n`], ["valve", `[carried.leitbild]\ngroup = "Another app's"\n`]] as const) { mkdirSync(join(dir, id), { recursive: true }); writeFileSync(join(dir, id, "component.toml"), text); }
  const lib = read([dir]), common = read([COMMON]), said = (id: string, from?: string) => { const c = card(lib, id, from); return [c.from, c.shared]; };
  expect([said("kettle"), said("valve"), said("kettle", "Workplace")]).toEqual([["Kitchen", true], ["Power plant", true], ["Workplace", undefined]]);
  expect(cards.filter((c) => c.shared).length).toBeGreaterThan(0); expect(cards.filter((c) => !c.shared !== !common.comps.has(c.id)).map((c) => c.id)).toEqual([]);
});

test("a component says what it is in each of Leitbild's plants, the reference plant first", () => {
  const dir = join(tmp, "plants"), top = `[carried.leitbild]\nplant = ["boilerA"]\nname = "Boiler A"\n[carried.leitbild.values]\npower = { plant = 2, key = "powerKw", why = "Older." }\n`;
  const table = `[carried.leitbild.second]\ntitle = "SECOND"\nplant = ["B1"]\nname = "Boiler 1"\nnote = "Small."\n[carried.leitbild.second.values]\npower = { plant = 3, key = "powerKw" }\n`;
  for (const [id, text] of [["one", top], ["other", table], ["both", table + top], ["none", `[carried.leitbild]\ndemo = "world:none"\n`]] as const) { mkdirSync(join(dir, id), { recursive: true }); writeFileSync(join(dir, id, "component.toml"), text); }
  const lib = read([dir]), first = { name: "Boiler A", values: [{ fact: "power", plant: 2, why: "Older." }] }, second = { title: "SECOND", name: "Boiler 1", note: "Small.", values: [{ fact: "power", plant: 3 }] };
  expect(["one", "other", "both", "none"].map((id) => card(lib, id).plants)).toEqual([[first], [second], [first, second], undefined]);
});

test("a shared component's values all have a written label", () => {
  const shared = new Set(cards.filter((c) => c.shared).map((c) => c.id));
  const bare = cards.filter((c) => shared.has(c.id)).flatMap((c) => c.facts.filter((f) => f.coded && f.file && !f.file.startsWith("assets/") && !f.file.includes("/lifted/")).map((f) => `${c.id} ${f.name}`));
  expect(bare).toEqual([]);
});

test("a type of the plant simulation shows what it falls back on and what a plant has to state, in units a person reads", () => {
  expect(["liquidDensityKgPerM3", "flowTimeConstantS", "tubeLeakFlowCoefficientKgPerSPerSqrtMPa", "initialHumidityFraction", "exhaustTemperatureAtNoLoadC", "kineticsPcmPerEfoldPerSecond", "recirculationRatio", "blockValveStrokeTimeS", "speedReading", "nominalVoltageVdc", "overtemperatureK2PerC", "nominalLevelPercent", "voidFeedbackPcmPerPercent"].map(taken)).toEqual([
    { label: "Liquid density", unit: "kg/m³" }, { label: "Flow time constant", unit: "s" }, { label: "Tube leak flow coefficient", unit: "kg/s/√MPa" }, { label: "Initial humidity", unit: "%", by: 100 }, { label: "Exhaust temperature at no load", unit: "°C" },
    { label: "Kinetics", unit: "pcm/e-fold/s" }, { label: "Recirculation ratio" }, { label: "Block valve stroke time", unit: "s" }, { label: "Speed reading" }, { label: "Nominal voltage", unit: "V" }, { label: "Overtemperature K2", unit: "1/°C" }, { label: "Nominal level", unit: "%" }, { label: "Void feedback", unit: "pcm/%" }]);
  const types = cards.filter((c) => c.from.includes("simulation")); expect(types.length).toBeGreaterThan(20);
  for (const c of types) { expect(c.release).toBeUndefined(); expect(c.facts.length).toBeGreaterThan(0); for (const f of c.facts) { expect(f.coded).toBeUndefined(); expect(f.each ? f.value : f.known).toBe(f.each ? undefined : "unsourced"); } }
  expect(new Set(types.map((c) => c.label)).size).toBe(types.length);
});

test("a component that runs in another app's plant links to it there", () => {
  const runs = cards.flatMap((c) => c.runs ?? []); expect(runs.length).toBeGreaterThan(0); for (const r of runs) expect(r.href).toMatch(/^https:\/\/[a-z.]+\/\?demos=world%3A[a-z-]+$/);
});

test("a card's model is in the catalogue, and its parts are nodes of it", () => {
  for (const c of cards) {
    if (!c.release) { expect(c.parts.filter((p) => p.node)).toEqual([]); continue; }
    const manifest = JSON.parse(library.files.get(library.catalog.releases.find((r) => r.id === c.release)!.manifestUrl)!.toString()), nodes = new Set([...manifest.components, ...manifest.surfaces].map((x: { id: string }) => x.id));
    for (const p of c.parts) { if (p.node) expect(nodes).toContain(p.node); if (p.parent) expect(c.parts.map((q) => q.id)).toContain(p.parent); }
    if (c.root) expect(nodes).toContain(c.root);
    // a component of the library that is drawn at all is drawn whole: a named part without a shape is a gap in the model
    if (c.shared) expect(c.parts.filter((p) => !p.node).map((p) => `${c.id}/${p.id}`)).toEqual([]);
  }
});

test("two parts that would be one node of the model are refused, and told apart by name they are not", () => {
  const made = (other: string) => {
    const dir = join(tmp, other); for (const [id, text] of [["train", `[parts.pump]\nis = "pump"\n[parts.motor]\nis = "motor"\n`], ["pump", "[parts.seal]\n"], ["motor", `[parts.${other}]\n`]] as const) { mkdirSync(join(dir, id), { recursive: true }); writeFileSync(join(dir, id, "component.toml"), text); }
    const components = ["C_train", "C_pump", "C_motor", "C_seal", "C_shaft_seal"].map((id, i) => ({ id, label: id, parent: i ? "C_train" : null, params: [], tags: [] })), box = { min: [0, 0, 0], max: [1, 1, 1] };
    return () => card(read([dir]), "train", "Workplace", { asset: "train", release: "train@1", lifted: "", manifest: { components, surfaces: [], joints: [], datums: [], totals: { bbox: box }, glb: { sha256: "" } } as unknown as Manifest });
  };
  expect(made("seal")).toThrow('train: the parts "pump/seal" and "motor/seal" would both be shown as C_seal of the model; give one of them another name');
  expect(made("shaft-seal")().parts.map((p) => [p.id, p.node])).toEqual([["pump", "C_pump"], ["pump/seal", "C_seal"], ["motor", "C_motor"], ["motor/shaft-seal", "C_shaft_seal"]]);
});
test("a part of a part that is there more than once is the node named by its whole path", () => {
  const dir = join(tmp, "twice");
  for (const [id, text] of [["line", `[parts.section-1]\nis = "section"\n[parts.section-2]\nis = "section"\n`], ["section", "[parts.pipe]\n"]] as const) { mkdirSync(join(dir, id), { recursive: true }); writeFileSync(join(dir, id, "component.toml"), text); }
  const components = ["C_line", "C_section_1", "C_section_1_pipe", "C_section_2", "C_section_2_pipe"].map((id, i) => ({ id, label: id, parent: i ? "C_line" : null, params: [], tags: [] })), box = { min: [0, 0, 0], max: [1, 1, 1] };
  const c = card(read([dir]), "line", "Workplace", { asset: "line", release: "line@1", lifted: "", manifest: { components, surfaces: [], joints: [], datums: [], totals: { bbox: box }, glb: { sha256: "" } } as unknown as Manifest });
  expect(c.parts.map((p) => [p.id, p.node])).toEqual([["section-1", "C_section_1"], ["section-1/pipe", "C_section_1_pipe"], ["section-2", "C_section_2"], ["section-2/pipe", "C_section_2_pipe"]]);
});
test("a part's label is cut into a name and a sentence only where both come out whole", () => {
  const dir = join(tmp, "labels"); mkdirSync(join(dir, "thing"), { recursive: true }); writeFileSync(join(dir, "thing", "component.toml"), `label = "Thing"\n`);
  const cut: [label: string, name?: string, about?: string][] = [
    ["Headrest (leans with the back)", "Headrest", "Leans with the back."], ["Gas lift: the upper sleeve", "Gas lift", "The upper sleeve."], ["Mast"],
    // a colon inside the bracket, a whole bracket after the colon: the sentence keeps them
    ["Left leg (fixed: pale blade between dark edges)", "Left leg", "Fixed: pale blade between dark edges."], ["Touch panel: lit area (2.00 m x 0.56 m)", "Touch panel", "Lit area (2.00 m x 0.56 m)."],
    // a bracket that closes before the end, two brackets, one never closed, one inside another: no place to cut
    ["Five-star base (aluminium) with its hub"], ["Worktop (wood, two cable outlets): a gentle arc round the user"], ["Oil (brown) and gas (blue) in the cylinder (not a part)"], ["Rail (left"], ["Lamp: open (drawn beside the stem"], ["Tray (low (with the hinge rail))"],
    // a long label without either is cut at its first comma, and never through a bracket
    ["Front panel under the top, with the cable tray behind it", "Front panel under the top", "With the cable tray behind it."], ["Seat cushion (upholstered, waterfall front edge) on its moulded pan"]];
  const components = [{ id: "C_thing", label: "Thing", parent: null, params: [] }, ...cut.map(([label], i) => ({ id: "C_part_" + i, label, parent: "C_thing", params: [] }))], box = { min: [0, 0, 0], max: [1, 1, 1] };
  const c = card(read([dir]), "thing", "Workplace", { asset: "thing", release: "thing@1", lifted: "", manifest: { components, surfaces: [], joints: [], datums: [], totals: { bbox: box }, glb: { sha256: "" } } as unknown as Manifest });
  expect(c.parts.map((p) => [p.label, p.about])).toEqual(cut.map(([label, name, about]) => [name ?? label, about]));
  // and in the library as it is: no name and no sentence with half a bracket
  const whole = (s = "") => { let open = 0; for (const ch of s) if (ch === "(") open++; else if (ch === ")" && --open < 0) return false; return open === 0; };
  expect(cards.flatMap((x) => x.parts.filter((p) => !whole(p.label) || !whole(p.about)).map((p) => `${x.id}/${p.id}: ${p.label} | ${p.about}`))).toEqual([]);
});
test("what a machine states for a part it is built from is no gap on that part's own card", () => {
  const dir = join(tmp, "built-in"), motor = `[origin]\nmade = "agent"\n[properties]\nmass = { value = "3 kg", label = "Mass" }\noff-first = { label = "Must be off first" }\nbefore-lifting = { label = "Before it is lifted" }\nnoise = { label = "Noise" }\n`;
  const machine = `[origin]\nmade = "agent"\n[types.drive]\nis = "motor"\n[types.drive.properties]\noff-first = ["guard"]\n[parts]\ndrive = { is = "./drive" }\nguard = {}\n`;
  for (const [id, text] of [["motor", motor], ["spare", motor], ["machine", machine]] as const) { mkdirSync(join(dir, id), { recursive: true }); writeFileSync(join(dir, id, "component.toml"), text); }
  const lib = read([dir]), stated = (id: string) => card(lib, id).facts.map((f) => [f.name, f.value]);
  expect(lib.findings).toEqual([]); expect(card(lib, "machine").parts.find((p) => p.id === "drive")!.facts.map((f) => [f.name, f.value])).toEqual([["mass", 3], ["off-first", ["guard"]]]);
  // what the machine states is read there; what nobody states stays a gap, and so does all of it on a thing no machine is built from
  expect([stated("motor"), stated("spare")]).toEqual([[["mass", 3], ["before-lifting", undefined], ["noise", undefined]], [["mass", 3], ["off-first", undefined], ["before-lifting", undefined], ["noise", undefined]]]);
  // and in the library as it is: nothing a card calls not known stands, for that very part, on the card of what it is built into
  const twice = cards.flatMap((x) => (x.within ?? []).flatMap((w) => { const there = cards.find((y) => y.id === w.id)!.parts.find((p) => p.id === w.part)!.facts; return x.facts.filter((f) => f.value === undefined && !f.each && there.some((g) => g.name === f.name)).map((f) => `${x.id} ${f.name}`); }));
  some(cards.filter((x) => x.within).length); expect(twice).toEqual([]);
});

test("a component without a model of its own is shown in one that has it as a part", () => {
  const borrowed = cards.filter((c) => c.root); some(borrowed.length);
  for (const c of borrowed) expect(c.within!.some((w) => cards.find((x) => x.id === w.id)!.release === c.release)).toBe(true);
});

test("a model comes apart in an order its own facts allow, and what can be taken out has a way out", () => {
  const wrong: string[] = []; let checked = 0;
  for (const c of cards.filter((x) => x.ways)) for (const p of c.parts) {
    const fact = (name: string) => p.facts.find((f) => f.name === name)?.value, out = comesOut(c, p);
    if (fact("removable") === true && !out) wrong.push(`${c.id}/${p.id} can be taken out, but has no way`);
    if (fact("removable") === false && out) wrong.push(`${c.id}/${p.id} stays, but has a way out`);
    for (const name of out ? (fact("off-first") ?? []) as string[] : []) {
      const q = c.parts.find((x) => x.parent === p.parent && x.id.split("/").at(-1) === name), before = q && comesOut(c, q); checked++;
      if (!before || before.last >= out!.first) wrong.push(`${c.id}/${p.id} comes out before ${name}`);
    }
  }
  some(checked, 11); expect(wrong).toEqual([]);
});

test("whatever the page can show of a component reads back from its address, and no name in it needs a disguise", async () => {
  const lost: string[] = [], odd = new Set<string>(); let checked = 0;
  for (const c of cards) {
    const sim = c.simulation && (await SIMULATIONS[c.id]!.load()).simulation, joints = c.root ? [] : library.catalog.releases.find((r) => r.id === c.release)?.joints ?? [], id = c.id, facts = [...c.facts, ...c.parts.flatMap((p) => p.facts)];
    const shown: At[] = [{}, ...["parts", "connections", "jobs", "run"].map((tab) => ({ tab })), ...facts.map((f) => ({ fact: f.name })), ...(facts.length ? [{ fact: facts.map((f) => f.name).join(",") }] : []), ...c.parts.flatMap((p) => [{ part: p.id }, { part: p.id, rest: "hidden", hidden: p.id, cut: "-y,0.483", person: "no" }, { apart: p.id }]),
      ...(c.parts.length ? [{ hidden: c.parts.map((p) => p.id).join(","), apart: "all", view: "-40.7,12.5,0.5,0.481,0.5,1.04" }] : []), ...(c.jobs ?? []).flatMap((j) => [{ job: j.id }, ...j.steps.flatMap((s) => [{ job: j.id, step: s.id }, { job: j.id, step: s.id, briefing: "yes" }])]),
      ...(c.work ?? []).flatMap((w) => BODIES.map((b) => ({ reach: w.id, below: "1.36", who: b.label.toLowerCase().replace(/\W+/g, "-") }))), ...joints.map((j) => ({ ["set." + j.id]: "-0.1234" })), ...(sim ? [...sim.starts.map((s) => ({ start: s.id })), ...sim.settings.flatMap((s) => s.options.map((o) => ({ ["set." + s.id]: o.id })))] : [])];
    for (const at of shown) {
      const href = hrefOf({ id, ...at }), back = readAt(href); checked++;
      if (JSON.stringify(Object.entries(back).filter((x) => x[1]).sort()) !== JSON.stringify(Object.entries({ id, ...at }).sort()) || hrefOf(back) !== href) lost.push(`${href} reads as ${JSON.stringify(back)}`);
      // mail and chat programs cut an address at some signs and rewrite others; these they leave alone
      for (const x of [id, ...Object.entries(at).flat()].flatMap((s) => s!.split(","))) if (!/^[\w./-]+$/.test(x)) odd.add(`${id}: ${x}`);
    }
  }
  expect(checked).toBeGreaterThan(1000); expect(lost).toEqual([]); expect([...odd]).toEqual([]);
});

test("another site's plain link to a component still works, and a broken address is only an address of something else", () => {
  for (const c of cards) { expect(hrefOf({ id: c.id })).toBe("#" + c.id); expect(readAt("#" + c.id)).toEqual({ id: c.id, part: undefined }); }
  for (const text of ["", "#", "#?", "#/", "##", "#%", "#%E0%A4", "#a/%E0%A4?cut=%", "#a?%E0%A4=%E0%A4", "#a?=&&=b", "#a?b?c=d", "#a?tab", "#a?__proto__=b&constructor=c", "#\u0000\ud800", "#" + "a/".repeat(5000)]) {
    const at = readAt(text), href = hrefOf(at); expect(hrefOf(readAt(href))).toBe(href); expect([typeof at.id, typeof at.part].every((t) => t === "string" || t === "undefined")).toBe(true);
  }
});

test("a size the model is drawn with and the component states is one number", () => {
  const off: string[] = []; let checked = 0;
  for (const c of cards.filter((x) => x.release && !x.root)) {
    const manifest = JSON.parse(library.files.get(library.catalog.releases.find((r) => r.id === c.release)!.manifestUrl)!.toString()) as Manifest;
    for (const r of Object.values(manifest.parameters)) for (const [i, name] of [r.fact ?? []].flat().entries()) {
      if (!name) continue; const f = c.facts.find((x) => x.name === name), drawn = `${[r.given].flat()[i]} ${r.given_unit}`, stated = `${f?.value} ${f?.unit}`; checked++;
      if (drawn !== stated) off.push(`${c.id}: ${r.key} (${r.source}) is ${drawn}, ${name} is ${f ? stated : "not stated"}`);
    }
  }
  some(checked, 4); expect(off).toEqual([]);
});
// the shared components that have a model of their own
const machines = () => cards.filter((c) => c.release && !c.root && c.shared);
test("every connection of a shared component that has a model has its place in it", () => {
  some(machines().length);
  expect(machines().flatMap((c) => c.ports.filter((p) => !p.node).map((p) => `${c.id}: ${p.id} has no D_${p.id.replaceAll("-", "_")}`))).toEqual([]);
});
test("what can be taken out of a shared component has a mass: a hoist has to carry it", () => {
  const said = (p: CardPart, name: string) => p.facts.find((f) => f.name === name)?.value;
  const loose = cards.filter((c) => c.shared).flatMap((c) => c.parts.filter((p) => said(p, "removable") === true || (p.type && comesOut(c, p))).map((p) => ({ at: c.id + "/" + p.id, mass: said(p, "mass") })));
  expect(loose.length).toBeGreaterThan(20); expect(loose.filter((x) => typeof x.mass !== "number")).toEqual([]);
});

/** Cubic metres inside the closed surfaces of each node's own mesh, by node name (the plain GLB generator/glb.ts writes). */
function volumes(glb: Uint8Array): Map<string, number> {
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength), json = dv.getUint32(12, true), g = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + json)));
  const start = (a: { bufferView: number; byteOffset?: number }) => 28 + json + (g.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0);
  return new Map(g.nodes.filter((n: { mesh?: number }) => n.mesh !== undefined).map((n: { name: string; mesh: number }) => {
    let v = 0;
    for (const { attributes, indices } of g.meshes[n.mesh].primitives) {
      const p = g.accessors[attributes.POSITION], ix = g.accessors[indices], po = start(p), step = g.bufferViews[p.bufferView].byteStride ?? 12, io = start(ix), wide = ix.componentType === 5125;
      const at = (i: number) => { const k = po + step * (wide ? dv.getUint32(io + i * 4, true) : dv.getUint16(io + i * 2, true)); return [0, 4, 8].map((d) => dv.getFloat32(k + d, true)) as [number, number, number]; };
      for (let i = 0; i < ix.count; i += 3) { const [a, b, c] = [at(i), at(i + 1), at(i + 2)]; v += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; }
    }
    return [n.name, v] as const;
  }));
}

/** The parts inside a part, at any depth. */
const inside = (parts: readonly CardPart[], p: CardPart): CardPart[] => parts.filter((q) => q.parent === p.id).flatMap((q) => [q, ...inside(parts, q)]);
test("a part that states its mass is drawn with about as much metal, or as much of what it says it is made of", () => {
  const models = new Map<string, Map<string, number>>(), off: string[] = []; let checked = 0;
  for (const c of cards.filter((x) => x.release && !x.root)) for (const p of c.parts) {
    // the mass is that of one piece; pieces that state a mass of their own are weighed by themselves
    const said = (name: string) => p.facts.find((f) => f.name === name), mass = said("mass"), within = inside(c.parts, p), [density, count] = [said("density")?.value ?? 7850, said("count")?.value ?? 1] as [number, number];
    if (typeof mass?.value !== "number" || mass.range === undefined || !p.node || within.some((q) => q.facts.some((f) => f.name === "mass"))) continue;
    let of = models.get(c.release!); if (!of) models.set(c.release!, of = volumes(new Uint8Array(library.files.get(library.catalog.releases.find((r) => r.id === c.release)!.modelUrl)!)));
    // what hangs under a part in the model and is no part itself belongs to it: a contact in its sleeve, drawn apart so that a cut tells them from one another
    const { components } = JSON.parse(library.files.get(library.catalog.releases.find((r) => r.id === c.release)!.manifestUrl)!.toString()) as Manifest, parts = new Set(c.parts.map((q) => q.node));
    const nodes = (id: string): string[] => [id, ...components.filter((x) => x.parent === id && !parts.has(x.id)).flatMap((x) => nodes(x.id))];
    const drawn = [p, ...within].flatMap((q) => q.node ? nodes(q.node) : []).reduce((sum, id) => sum + (of.get(id) ?? 0), 0), kg = drawn * density / count * (mass.unit === "t" ? .001 : 1); checked++;
    if (Math.abs(kg - mass.value) > mass.range) off.push(`${c.id}/${p.id}: drawn ${kg.toFixed(0)}, stated ${mass.value} ± ${mass.range}`);
  }
  some(checked, 11); expect(off).toEqual([]);
});
