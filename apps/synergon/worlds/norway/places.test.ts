// The special places (./register.ts): every entry of the register and every file it names, against what the library has today; and the rules a place is written in,
// on a small place of its own. What needs the map (is there a building at that point, is there water under that part) the page says when somebody looks.
import { expect, test } from "bun:test"; import { existsSync, readdirSync, readFileSync } from "node:fs"; import { join } from "node:path"; import { read, type Scene } from "@shared/components"; import { behind, faults, things, type Answers, type Settings } from "@shared/components/scene";
import { quays } from "./quay.ts"; import { at, HALF, S, sheet, toLine } from "./region.ts"; import type { House, P } from "./data.ts"; import { building, newWorld } from "./town.ts"; import { anchorAt, toGrid } from "../../packages/ground/anchor.ts"; import { lonLat, mercator, national } from "../../packages/ground/frame.ts"; import { fits, laid, picked, type Block, type Box } from "./blocks.ts"; import { BUILDINGS, ENDS_A, ENDS_B, nothing, SIDE, type HouseFact, type RoadFact } from "./facts.ts"; import { rule } from "./house.ts"; import { parcelOf, Streets } from "./streets.ts"; import { wayOf } from "./ways.ts"; import { changer, cleared, named, PLACES, SETS, setsIn, show, shows, type Entry, type Register, type SetName } from "./register.ts"; import { partsOf, standingNow } from "./standing.ts";
const HERE = join(import.meta.dir, "places"), ASSETS = join(import.meta.dir, "../../assets"), COLOUR = /^#[0-9a-f]{6}$/;
const words = (t: object, known: readonly string[], where: string) => Object.keys(t).filter((k) => !known.includes(k)).map((k) => `${where}: "${k}" is not a word here (${known.join(", ")})`);
const norway = (p: unknown) => Array.isArray(p) && p.length === 2 && p[0] > 4 && p[0] < 32 && p[1] > 57 && p[1] < 72;

/** What is wrong with an entry by itself. */
function entryFaults(id: string, p: Entry): string[] {
  const out = [...words(p, ["name", "outline", "reach", "clears", "houses", "ground", "sets", "awaits", "works"], id), ...words(p.sets, SETS, `${id}: sets`)], no = (is: boolean, text: string) => { if (is) out.push(`${id}: ${text}`); }, { outline } = p;
  no(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id), "a place's id is small letters, digits and hyphens"); no(!p.name, "it has no name"); no(outline.length < 3 || !outline.every(norway), "its outline is a ring of [lon, lat] in Norway"); no(String(outline[0]) === String(outline.at(-1)), "its outline is not repeated at the end");
  no(!(p.reach > 0 && p.reach <= 4000), "its reach is from 0 to 4000 m"); no(p.clears.some((c) => c !== "growth"), "clears knows one word: growth"); no(!p.sets.base, "it has no base");
  for (const [set, name] of Object.entries(p.sets)) no(name !== (set === "base" ? `${id}.json` : `${id}-${set}.json`), `${set} is not called ${name}`);
  if (p.works) { const w = p.works; out.push(...words(w, ["ground", "heights", "called", "others", "town", "note", "arrives", "gate", "above", "machines"], `${id}: works`)); no(w.ground !== `${id}-ground.json` || w.heights !== `${id}-heights.json`, "its ground and heights are called after it"); no(!Object.keys(w.machines).length, "nobody can sit in anything there"); no(!w.called || !w.town || !w.note, "works says what it is called, its town and a note"); }
  p.ground?.forEach((g, k) => { out.push(...words(g, g.is === "quay" ? ["is", "ring", "up"] : ["is", "ring"], `${id}: ground ${k + 1}`)); no(g.is !== "quay" && g.is !== "water", `ground ${k + 1}: it is quay or water`); no(g.is === "quay" && !(typeof g.up === "number" ? [g.up, g.up] : g.up?.length === 2 ? g.up : [0]).every((v) => v >= .6 && v < 20), `ground ${k + 1}: up is how many m its deck lies above the sea, .6 to 20: one number, or two, at its first corner and its second`); no(!(g.ring?.length > 2 && g.ring.every(norway)) || String(g.ring[0]) === String(g.ring.at(-1)), `ground ${k + 1}: its ring is [lon, lat] in Norway, not closed`); });
  p.houses.forEach((h, k) => { const at = `houses ${k + 1}`; out.push(...words(h, ["at", "gone", "height", "roof", "kind", "colour"], `${id}: ${at}`)); no(!norway(h.at), `${at}: at is [lon, lat]`); no(Object.keys(h).length < 2 || !!h.gone && Object.keys(h).length > 2, `${at}: it is gone, or something of it is changed`); no(h.height !== undefined && !(h.height > 1 && h.height < 200), `${at}: its height is in metres`); no(h.roof !== undefined && !["flat", "gabled", "hipped", "skillion"].includes(h.roof), `${at}: roof ${h.roof}`); no(h.kind !== undefined && !BUILDINGS.includes(h.kind), `${at}: kind ${h.kind}`); no(h.colour !== undefined && !COLOUR.test(h.colour), `${at}: a colour is #rrggbb`); });
  return out;
}
const whole = (n: unknown) => Number.isInteger(n), more = (n: unknown) => typeof n === "number" && n > 0;
/** What is wrong with the page's own words of a part. */
function ownFaults(set: Settings, lamps: readonly string[]): string | undefined {
  const b = set.block as unknown as Block | undefined, colours = set.colours as string[] | undefined, lit = set.lit as string[] | undefined;
  if (b && (words(b, ["long", "wide", "tiers", "fill", "seed", "gap"], "").length || !more(b.long) || !more(b.wide) || !whole(b.tiers) || b.tiers < 1 || !(b.fill >= 0 && b.fill <= 1) || !whole(b.seed) || b.gap && !(b.gap.length === 2 && b.gap.every((g) => g >= 0)))) return "a block is { long, wide, tiers, fill from 0 to 1, seed, gap: [along, across] }";
  if (colours && !(colours.length && colours.every((c) => COLOUR.test(c)))) return "colours are #rrggbb"; const dark = lit?.find((l) => !lamps.includes(l)); return dark === undefined ? undefined : `it has no lamp "${dark}"`;
}
type Node = { parent?: string; joints?: string[]; lamp?: string }; interface Rig { nodes?: Record<string, Node>; joints?: Record<string, { locked?: boolean; evidence?: string }> }
/** The library as it is written, no model built: a component's frames, joints and lamps from its rig. */
function libraryAnswers(): Answers & { has(is: string): boolean } {
  const lib = read([ASSETS]), rigs = new Map<string, Rig>(), rig = (is: string) => { let r = rigs.get(is); if (!r) { const f = join(ASSETS, is, "spec/rig.toml"); rigs.set(is, r = existsSync(f) ? Bun.TOML.parse(readFileSync(f, "utf8")) as Rig : {}); } return r; }, has = (is: string) => lib.comps.has(is) && existsSync(join(ASSETS, is, "component.toml"));
  const moves = (nodes: Record<string, Node>, n: string | undefined): boolean => { for (let k = 0; n && k < 50; n = nodes[n]?.parent, k++) if (nodes[n]?.joints?.length) return true; return false; };
  return { has, offer: (is) => { if (!has(is)) return undefined; const { nodes = {} } = rig(is); return { frames: Object.fromEntries(Object.keys(nodes).filter((n) => n.startsWith("D_")).map((n) => [n, { moves: moves(nodes, n) }])), ports: {} }; },
    settings: (is) => has(is) ? { ...Object.fromEntries(Object.entries(rig(is).joints ?? {}).filter(([, j]) => !j.locked || j.evidence === "assumed").map(([n]) => [n, { holds: "number" as const }])), block: { holds: "table" }, colours: { holds: "text", list: true }, lit: { holds: "text", list: true } } : undefined,
    whole: (is, set) => has(is) ? ownFaults(set, Object.values(rig(is).nodes ?? {}).flatMap((n) => n.lamp ? [n.lamp] : [])) : undefined };
}
/** What is wrong with a file of a place, and the components it names. */
function fileFaults(name: string, scene: Scene, app: ReturnType<typeof libraryAnswers>): { faults: string[]; names: string[] } {
  const absent = [...things(scene).parts.values()].map((p) => behind(scene, { is: p.is! }).is).filter((n) => !app.has(n)), out = faults(scene, app).filter((f) => f.level === "error" && !absent.some((n) => f.text.includes(`"${n}" is neither`))).map((f) => `${name}: ${f.text}`), parts = things(scene).parts; out.push(...words(scene, ["format", "id", "label", "about", "place", "conditions", "types", "parts"], name));
  if (scene.id !== name.replace(/\.json$/, "")) out.push(`${name}: its id is ${scene.id}`); if (scene.place) out.push(...words(scene.place, ["lon", "lat"], `${name}: place`)); if (Object.keys(scene.conditions).length) out.push(`${name}: a place has no conditions`);
  for (const [id, p] of parts) { if (!p.pose) out.push(`${name}: ${id} stands nowhere`); if (p.ground === undefined && !scene.place) out.push(`${name}: ${id} is placed by metres, and the file says no place`); if (behind(scene, { is: p.is!, set: p.part.set as Settings }).set.block && p.at?.frame) out.push(`${name}: ${id} is a block, whose middle is its place: it takes no frame`); }
  return { faults: out, names: [...new Set([...parts.values()].map((p) => behind(scene, { is: p.is! }).is))] };
}
/** Everything wrong with a register whose files are read by `file`. */
function registerFaults(places: Register, file: (name: string) => Scene | undefined, app = libraryAnswers()): string[] {
  return Object.entries(places).flatMap(([id, p]) => { const out = entryFaults(id, p), names = new Set<string>(); for (const name of Object.values(p.sets)) { const scene = file(name); if (!scene) { out.push(`${id}: there is no file ${name}`); continue; } if (p.works) continue; const f = fileFaults(name, scene, app); out.push(...f.faults); for (const n of f.names) names.add(n); }
    for (const n of names) if (!app.has(n) && !p.awaits?.includes(n)) out.push(`${id}: the library has no component ${n}, and the entry does not await it`); for (const n of p.awaits ?? []) if (app.has(n)) out.push(`${id}: ${n} has arrived: take it out of awaits`); else if (!names.has(n)) out.push(`${id}: it awaits ${n}, which none of its files names`); return out; });
}
test("every place in the register is well said, with all its files, and the library has what they name or the entry awaits it", () => {
  expect(registerFaults(PLACES, (name) => existsSync(join(HERE, name)) ? JSON.parse(readFileSync(join(HERE, name), "utf8")) as Scene : undefined)).toEqual([]);
  const used = new Set(Object.values(PLACES).flatMap((p) => [...Object.values(p.sets), ...(p.works ? [p.works.ground, p.works.heights] : [])])); expect(readdirSync(HERE).filter((f) => f !== "register.json" && !used.has(f))).toEqual([]); expect([...used].filter((f) => !existsSync(join(HERE, f)))).toEqual([]);
});
test("no program names a place: neither its id nor its name", () => {
  const said = Object.entries(PLACES).flatMap(([id, p]) => [id, p.name, ...(p.works?.others ?? [])]), root = join(import.meta.dir, "../.."), out: string[] = []; expect(said.length).toBeGreaterThan(0);
  for (const dir of ["worlds", "packages", "server", "shared"]) for (const f of new Bun.Glob("**/*.{ts,html,css}").scanSync(join(root, dir))) { if (/\.test\.ts$|(^|\/)node_modules\//.test(f)) continue; const text = readFileSync(join(root, dir, f), "utf8").toLowerCase(); for (const s of said) if (text.includes(s.toLowerCase())) out.push(`${dir}/${f} names ${s}`); }
  expect(out).toEqual([]);
});

// A small place at Moss with what the library has today.
const SAMPLE: Register = { "sample-quay": { name: "Sample quay", outline: [[10.6569, 59.4277], [10.6585, 59.4277], [10.6585, 59.4263], [10.6568, 59.4263]], reach: 3000, clears: ["growth"], houses: [{ at: [10.65476, 59.42799], height: 30, roof: "flat", colour: "#b9bdbf" }], sets: { base: "sample-quay.json", incident: "sample-quay-incident.json" } } };
const BASE: Scene = { format: "scene/1", id: "sample-quay", label: "Sample quay", place: { lon: 10.65716, lat: 59.427 }, conditions: {}, types: { line: { is: "tipper-truck", set: { colours: ["#7d3b2e", "#2b527c"] } } }, parts: {
  loader: { is: "wheel-loader", label: "Wheel loader", at: { pos: [30, 10, 0], turn: 200 }, parts: { on: { is: "tipper-truck", at: { pos: [2, 0, 3], turn: 90 } } } }, truck: { is: "tipper-truck", at: { lon: 10.6578, lat: 59.427, turn: 81.5 }, set: { J_tip: .5 } },
  row: { is: "line", at: { pos: [55, -40, 0], turn: 81.5 }, set: { block: { long: 60, wide: 12, tiers: 1, fill: .7, seed: 3, gap: [2, 1.5] } } } } };
const INCIDENT: Scene = { format: "scene/1", id: "sample-quay-incident", label: "Sample quay, incident", conditions: {}, parts: { across: { is: "wheel-loader", at: { lon: 10.6575, lat: 59.4272, turn: 10 } } } };
const files = (base: unknown = BASE) => (name: string) => ({ "sample-quay.json": base, "sample-quay-incident.json": INCIDENT })[name] as Scene | undefined, changed = (e: Partial<Entry>): Register => ({ "sample-quay": { ...SAMPLE["sample-quay"]!, ...e } }), part = (p: object): unknown => ({ ...BASE, parts: { one: p } });

test("the sample place has no fault; and each mistake is told", () => {
  const app = libraryAnswers(), told = (r: Register, base?: unknown) => registerFaults(r, files(base), app).join("\n"), at = { pos: [0, 0, 0] }; expect(told(SAMPLE)).toBe("");
  expect(told(changed({ reach: 9000 }))).toContain("reach"); expect(told(changed({ sets: {} }))).toContain("no base"); expect(told(changed({ houses: [{ at: [59.4, 10.6], gone: true }] }))).toContain("[lon, lat]"); expect(told(changed({ houses: [{ at: [10.6, 59.4] }] }))).toContain("gone, or");
  expect(told(changed({ awaits: ["wheel-loader"] }))).toContain("has arrived"); expect(told(changed({ awaits: ["no-such-crane"] }))).toContain("none of its files"); expect(told(SAMPLE, part({ is: "no-such-crane", at }))).toContain("no component no-such-crane"); expect(told(changed({ awaits: ["no-such-crane"] }), part({ is: "no-such-crane", at }))).toBe("");
  expect(told(SAMPLE, part({ is: "wheel-loader" }))).toContain("stands nowhere"); expect(told(SAMPLE, part({ is: "wheel-loader", at: { ...at, frame: "D_none" } }))).toContain("no frame"); expect(told(SAMPLE, part({ is: "tipper-truck", at, set: { J_none: 1 } }))).toContain("J_none"); expect(told(SAMPLE, part({ is: "tipper-truck", at, set: { lit: ["none"] } }))).toContain("no lamp");
  expect(told(SAMPLE, part({ is: "tipper-truck", at, set: { block: { long: 9, wide: 9, tiers: 1, fill: 2, seed: 1 } } }))).toContain("a block is"); expect(told(SAMPLE, { ...BASE, place: undefined })).toContain("says no place");
});
test("a set is shown where it is asked for: of every place, or of one", () => {
  const two: Register = { ...SAMPLE, other: { ...SAMPLE["sample-quay"]!, sets: { base: "other.json", afloat: "other-afloat.json" } } }, un: string[] = [], n = (...l: string[]) => named(l, two, (w) => un.push(w));
  expect(n("incident", "other/afloat")).toEqual(["sample-quay/incident", "other/afloat"]); expect(un).toEqual([]); expect(n("other/incident", "base", "sample-quay/toString")).toEqual([]); expect(un).toEqual(["other/incident", "base", "sample-quay/toString"]);
  show(["sample-quay/incident"]); expect([shows("sample-quay", "base"), shows("sample-quay", "incident"), shows("other", "afloat")]).toEqual([true, true, false]); show([]); expect(shows("sample-quay", "incident")).toBe(false);
  expect(setsIn({ type: "places", sets: ["a/b"] })).toEqual(["a/b"]); for (const no of [null, "places", { type: "set", sets: [] }, { type: "places" }, { type: "places", sets: [1] }]) expect(setsIn(no)).toBeUndefined();
});
test("nothing grows inside an outline that clears it, and everything beside it", () => {
  const none = cleared(SAMPLE)!; expect(none(...national(10.6577, 59.427))).toBe(true); expect(none(...national(10.66, 59.427))).toBe(false); expect(cleared(changed({ clears: [] }))).toBeUndefined(); expect(cleared({})).toBeUndefined();
});
test("a building is changed or gone by a point inside it, in every square that knows it, and a point in none is told", () => {
  const [e, n] = national(10.65476, 59.42799), i = Math.floor(e / SIDE), j = Math.floor(n / SIDE), ring = (i: number, j: number, x = 0) => [[-10, -8], [10, -8], [10, 8], [-10, 8]].flatMap(([a, b]) => [Math.round((e - i * SIDE + a! + x) * 100), Math.round((n - j * SIDE + b!) * 100)]);
  const house = (r: number[]): HouseFact => ({ kind: "industrial", register: 211, age: 0, levels: 2, height: 0, roof: "", worship: false, ring: r }), of = (i: number, j: number) => ({ ...nothing(i, j), houses: [house(ring(i, j)), house(ring(i, j, 60))] }), missed: string[] = [], change = (p: Register) => changer(p, (id) => missed.push(id));
  for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1]] as const) { const [is, not] = change(SAMPLE)(of(a, b)).houses; expect(is).toMatchObject({ kind: "industrial", height: 30, levels: 0, roof: "flat", told: { height: true, colour: "#b9bdbf" } }); expect(not).toEqual(of(a, b).houses[1]!); } expect(missed).toEqual([]);
  expect(change(changed({ houses: [{ at: [10.65476, 59.42799], gone: true }] }))(of(i, j)).houses.length).toBe(1); const far = nothing(i + 40, j); expect(change(SAMPLE)(far)).toBe(far); change(SAMPLE)(nothing(i, j)); expect(missed).toEqual(["sample-quay"]);
  for (const kind of ["industrial", "silo", "house", "apartments"] as const) for (const [area, deep] of [[45, 6], [600, 20]] as const) { const h = { ...house(ring(i, j)), kind, register: 0, levels: 0, height: 30, roof: "flat" as const, told: { height: true } }; expect(rule(h, area, deep, "industry" as never, e * 100, n * 100)).toMatchObject({ eave: 30, flat: true }); }
});
test("a quay and the sea are areas of the map from then on, and a road ends where the sea is dug out", () => {
  const [e, n] = national(10.6577, 59.427), i = Math.floor(e / SIDE), j = Math.floor(n / SIDE), box = (a: number, b: number) => [[e - a, n - b], [e + a, n - b], [e + a, n + b], [e - a, n + b]].map((p) => lonLat(...mercator(p[0]!, p[1]!))), of = (x: number, y: number) => [Math.round((e + x - i * SIDE) * 100), Math.round((n + y - j * SIDE) * 100)];
  const road = (line: number[], more = {}) => ({ id: 7, kind: "trunk", from: 1000, long: 9000, surface: "", service: "", width: 0, lanes: 0, speed: 0, oneway: 0, layer: 0, bridge: false, tunnel: false, lit: false, round: false, closed: false, line, ...more }) as RoadFact, told = changed({ houses: [], ground: [{ is: "quay", ring: box(40, 40), up: 2.1 }, { is: "quay", ring: box(20, 5), up: [2.1, .9] }, { is: "water", ring: box(10, 10) }] });
  const through = road([...of(-30, 0), ...of(-20, 0), ...of(30, 0)]), beside = road([...of(-30, 20), ...of(30, 20)]), over = road([...of(-30, 0), ...of(30, 0)], { bridge: true }), f = { ...nothing(i, j), roads: [through, beside, over] }, out = changer(told)(f);
  expect(out.areas.map((a) => [a.kind, a.told])).toEqual([["industrial", { up: [2.1, 2.1] }], ["industrial", { up: [2.1, .9] }], ["water", "water"]]); expect(out.areas[2]!.rings[0]!.length).toBe(8); expect(out.roads.slice(2)).toEqual([beside, over]); const [a, b] = out.roads as [RoadFact, RoadFact], near = (l: ArrayLike<number>, m: number[]) => { expect(l.length).toBe(m.length); m.forEach((v, k) => expect(Math.abs(l[k]! - v)).toBeLessThan(3)); };
  near(a.line, [...of(-30, 0), ...of(-20, 0), ...of(-10, 0)]); near(b.line, [...of(10, 0), ...of(30, 0)]); expect([a.from, a.street, b.street]).toEqual([1000, ENDS_B, ENDS_A]); expect(Math.abs(b.from - 5000)).toBeLessThan(3); const off = nothing(i + 40, j); expect(changer(told)(off)).toBe(off);
  // the same stretch as the square 2 km west holds it, whole: cut there too, at the same spots
  const west = { ...nothing(i - 2, j), roads: [{ ...through, line: Array.from(through.line, (v, k) => k % 2 ? v : v + 2 * SIDE * 100) }] }; expect(changer(told)(west).roads).toEqual([a, b].map((r) => ({ ...r, line: Array.from(r.line, (v, k) => k % 2 ? v : v + 2 * SIDE * 100) })));
});
test("the street engine reads a road as the builders do: cut at a pit, in a square that is read for its roads alone too", async () => {
  const [e, n] = national(10.6577, 59.427), i = Math.floor(e / SIDE), j = Math.floor(n / SIDE), ring = [[-10, -10], [10, -10], [10, 10], [-10, 10]].map(([a, b]) => lonLat(...mercator(e + a!, n + b!))), of = (x: number) => [Math.round((e + x - i * SIDE) * 100), Math.round((n - j * SIDE) * 100)];
  const road = { id: 7, kind: "service", from: 0, long: 6000, surface: "", service: "", width: 0, lanes: 0, speed: 0, oneway: 0, layer: 0, bridge: false, tunnel: false, lit: false, round: false, closed: false, line: [...of(-30), ...of(30)] } as RoadFact, f = { ...nothing(i, j), roads: [road] }, change = changer(changed({ houses: [], ground: [{ is: "water", ring }] }));
  const s = new Streets(); Object.assign(s as object, { packs: { facts: async () => f }, change }); await s.roads(i, j); const drawn = parcelOf(i, j, change(f).roads.map((r) => wayOf(r, i, j)));
  expect(s.parcels.get(i + "/" + j)).toEqual(drawn); expect(drawn.roads.length).toBe(2);
});
test("a shed that a place says is flat is a block with a flat top; one of the map keeps its pitched roof", () => {
  const drawn = (more: object) => { const w = newWorld(), h = { ring: [[-8, -8], [8, -8], [8, 8], [-8, 8]], kind: "shed", ground: 2, eave: 15.4, ridge: 15.4, mid: 15.4, pitch: 0, sure: 0, ...more } as House; building(w, h, undefined, () => 2, 2); const y = w.solid.pos.filter((_, k) => k % 3 === 1); return Math.max(...y) - 2; };
  expect(drawn({ whole: 1 })).toBeGreaterThan(15); expect(drawn({ whole: 1 })).toBeLessThan(15.8); expect(drawn({})).toBeGreaterThan(16.5);
});
test("a quay is one deck with a straight wall where water lies against it, and round a pit in it", () => {
  // land north of z = 0 in the square's own metres, the sea south of it; the quay's face runs aslant over that shore, 2 m out at one end and 1 m in at the other
  const raw = new Float32Array(S * S), wet = sheet(); for (let c = 0; c < S * S; c++) { const z = Math.floor(c / S) - HALF; raw[c] = z < 0 ? 1.2 : 0; wet[c] = z < 0 ? 0 : 1; }
  const ring: P[] = [[-30, 2], [30, -1], [30, -20], [-30, -20]], pit: P[] = [[-5, 10], [5, 10], [5, -8], [-5, -8]], { deck, dug, walls } = quays([{ told: { up: [2, .9] }, rings: [ring] }, { told: "water", rings: [pit] }], raw, wet), on = (x: number, z: number) => deck[at(x, z)];
  expect([on(-20, 0), on(-20, -19), on(20, 1), on(0, -5), on(0, -12), on(0, -25)]).toEqual([1, 1, 0, 0, 1, 0]); expect(raw[at(-29.5, 0)]).toBeCloseTo(2, 1); expect(raw[at(0, -12)]).toBeCloseTo(1.45, 1); expect(raw[at(29.5, -19)]).toBeCloseTo(.9, 1); expect(wet[at(0, -5)]).toBe(1); expect(dug.has(at(0, -5))).toBe(true); expect(dug.has(at(20, 1))).toBe(true);
  // the wall's face, 1.05 m out from the middle of the coping, lies on the ring but for the 15 cm it stands out: along the front, along three sides of the pit, and round the corner that stands out over the sea; none on the land's side
  const off = (p: P, a: P, b: P) => toLine(p, a, b).d, sides: [P, P][] = [[ring[0]!, ring[1]!], [pit[1]!, pit[2]!], [pit[2]!, pit[3]!], [pit[3]!, pit[0]!], [ring[3]!, ring[0]!]], long = [0, 0, 0, 0, 0]; expect(walls.length).toBeGreaterThan(10);
  for (const w of walls) { const mid: P = [(w.line[0]![0] + w.line[1]![0]) / 2, (w.line[0]![1] + w.line[1]![1]) / 2], k = sides.findIndex(([a, b]) => Math.abs(off(mid, a, b) - 1.05) < .02); expect(k).toBeGreaterThan(-1); long[k]! += Math.hypot(w.line[1]![0] - w.line[0]![0], w.line[1]![1] - w.line[0]![1]); for (const [y, [x]] of [[w.y0, w.line[0]!], [w.y1, w.line[1]!]] as const) expect(Math.abs(y - (2 - 1.1 * (x + 30) / 60))).toBeLessThan(.03); }
  expect(long[0]).toBeGreaterThan(48); expect(long[0]).toBeLessThan(56); expect(long[2]).toBeGreaterThan(9); expect(long[2]).toBeLessThan(15); expect(long[4]).toBeLessThan(5); for (const k of [1, 3]) { expect(long[k]).toBeGreaterThan(7); expect(long[k]).toBeLessThan(14); }
});
test("a block is as full as it says, stands inside its footprint, and is the same every time", () => {
  const box: Box = { min: [-6, -1.2], max: [6.2, 1.3], high: 2.6 }, block: Block = { long: 80, wide: 13, tiers: 3, fill: .8, seed: 11 }, all = laid(box, block), [n, m] = fits(box, block), ground = all.filter((u) => u.z === 0); expect([n, m]).toEqual([6, 5]);
  expect(ground.length).toBe(24); expect(laid(box, block)).toEqual(all); expect(laid(box, { ...block, seed: 12 })).not.toEqual(all); expect(new Set(all.map((u) => `${u.x}/${u.y}/${u.z}`)).size).toBe(all.length); expect(new Set(all.map((u) => u.k)).size).toBe(all.length);
  for (const u of all) { expect(Math.max(-(u.x - 6), u.x + 6.2)).toBeLessThanOrEqual(40.02); expect(Math.max(-(u.y - 1.2), u.y + 1.3)).toBeLessThanOrEqual(6.52); expect(u.z).toBeLessThanOrEqual(5.21); }
  const high = ground.map((g) => all.filter((u) => u.x === g.x && u.y === g.y).length); expect(new Set(high)).toEqual(new Set([1, 2, 3])); expect(laid(box, { ...block, tiers: 1, fill: 1 }).length).toBe(30); expect(laid(box, { ...block, long: 24.4, wide: 2.5, tiers: 1, fill: 1 }).length).toBe(2); expect(laid(box, { ...block, long: 25, wide: 2.5, tiers: 1, fill: 1, gap: [2, 0] }).length).toBe(1);
  expect(new Set(all.map((u) => picked(["a", "b", "c"], 11, u.k)))).toEqual(new Set(["a", "b", "c"]));
});
test("a part stands where its file says, by metres or on the earth, turned as true north has it; what belongs to it stands over the same ground", () => {
  const all = Object.fromEntries(partsOf(BASE).map((p) => [p.id, p])), at = anchorAt(10.65716, 59.427), near = (a: readonly number[], b: readonly number[]) => a.forEach((v, k) => expect(v).toBeCloseTo(b[k]!, 3)), { loader, on, truck, row } = all as Record<string, NonNullable<typeof all[string]>>;
  near([loader!.e, loader!.n], toGrid(at, 30, 10)); near([truck!.e, truck!.n], national(10.6578, 59.427)); expect(Math.hypot(truck!.e - national(10.65716, 59.427)[0], truck!.n - national(10.65716, 59.427)[1])).toBeCloseTo(36.3, 0);
  // west of the grid's middle line true north lies clockwise of the grid's, by (15 - 10.657) x sin 59.4, about 3.7 degrees
  expect((loader!.yaw * 180 / Math.PI + 360) % 360).toBeCloseTo(200 - 3.74, 1); expect(on).toMatchObject({ by: "loader", foot: [loader!.e, loader!.n], up: 3 }); expect(Math.hypot(on!.e - loader!.e, on!.n - loader!.n)).toBeCloseTo(2, 2);   // a metre here is 1.0003 m of the national grid
 
  expect(row).toMatchObject({ is: "tipper-truck", by: "row", up: 0, sea: false }); expect(row!.set).toMatchObject({ colours: ["#7d3b2e", "#2b527c"] }); const [sea] = partsOf({ ...BASE, parts: { a: { is: "wheel-loader", at: { lon: 10.6, lat: 59.4, up: 0 } } } }); expect(sea).toMatchObject({ sea: true, up: 0 });
});
test("a part of a set that is shown stands in place of the one of the same name in base, with all that belongs to it", () => {
  const s = (id: string, by = id) => ({ id, part: { by } }), base = [s("crane"), s("spreader", "crane"), s("mast")], who = (m: Parameters<typeof standingNow<typeof base[number]>>[0]) => standingNow(m).filter(([, stands]) => stands).map(([p]) => p); const down = s("crane"), hit = s("crane");
  expect(who(new Map([["base", base]]))).toEqual(base); expect(who(new Map([["base", base], ["afloat", "coming"]] as [SetName, typeof base | "coming"][]))).toEqual(base); expect(who(new Map([["base", base], ["afloat", [down, s("ship")]]])).map((p) => p.id).sort()).toEqual(["crane", "mast", "ship"]);
  expect(who(new Map([["afloat", [down]], ["base", base], ["incident", [hit]]])).filter((p) => p.id === "crane")).toEqual([hit]);
});
