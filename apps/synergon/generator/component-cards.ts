// The component page's data: one card for each component of the library, from the library's own answers (packages/components) and,
// where a component has a 3-D model, from its description file. Generic: a component is known by its data only, and a part of the
// library is the model's node of the same name (seal-package is C_seal_package).
import { assembly, body, COMMON, declOf, lineage, read, resolve, typeOf, type Comp, type Library } from "@shared/components";
import type { CardList, CardPart, CardPort, ComponentCard, Fact } from "../shared/component-card.ts";
import type { Box, Manifest } from "../shared/manifest.ts";
import { ROOT } from "../tools/timeline.ts";
import { PICTURES } from "./gallery-shape.ts";
import { readJobs, strangeJoints } from "./jobs.ts";
import apps from "../server/live-apps.json" with { type: "json" };
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** An edition as built: its asset, the catalogue's release id, its lifted view (generator/lift.ts) and its description file. */
export interface BuiltEdition { asset: string; release: string; lifted: string; manifest: Manifest }

/** "coastdownTimeConstantS", "base.arm_root_radius": the words of a code name, for a value nobody gave a label. */
export const worded = (name: string) => {
  const s = name.split(".").at(-1)!.replace(/^[JCDS]_/, "").replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase().trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
/** A part's name and what its maker wrote after it: "Headrest (leans with the back)", "Gas lift: the upper sleeve". Cut only where both come out whole: after a colon what
 *  follows holds whole brackets or none, and a bracket is the one that ends the label. "Base (aluminium) with its hub" has no such place and stays the name. */
const named = (label: string) => { const m = /^([^(:]{3,}?)\s*(?::\s*((?:[^()]|\([^()]*\))+)|\(([^()]+)\))$/s.exec(label) ?? (label.length > 40 ? /^([^,()]{8,40}),\s*([^()]+)$/s.exec(label) : null), about = m?.[2] ?? m?.[3]; return about ? { label: m![1]!, about: about.charAt(0).toUpperCase() + about.slice(1) + "." } : { label }; };
/** What it does, as the library states it, is the sentence under the name and no row of the list. */
const told = (facts: Fact[]): { about?: string; facts: Fact[] } => { const f = facts.find((x) => x.name === "function"); return { ...(typeof f?.value === "string" ? { about: f.value } : {}), facts: facts.filter((x) => x !== f) }; };
/** Several alike: the mass is stated for one, what they weigh together is worked out here. */
const together = (facts: Fact[]): Fact[] => {
  const mass = facts.find((f) => f.name === "mass"), count = facts.find((f) => f.name === "count"); if (typeof mass?.value !== "number" || typeof count?.value !== "number" || count.value === 1) return facts;
  const all: Fact = { name: "mass-together", label: "Mass of all together", value: Number((mass.value * count.value).toPrecision(12)), ...(mass.unit ? { unit: mass.unit } : {}), known: "computed", evidence: `${count.value} times the mass of one.` };
  return facts.flatMap((f) => f === mass ? [{ ...f, label: "Mass of one" }] : f === count ? [f, all] : [f]);
};
const SIMULATED = "Plant simulation";
const nodeOf = (prefix: string, name: string) => prefix + name.replaceAll("-", "_");

export function facts(lib: Library, c: Comp, skip: (name: string) => boolean = () => false): Fact[] {
  const names = [...new Set(lineage(lib, c).reverse().flatMap((x) => Object.keys(x.props)))].filter((n) => !skip(n));
  return names.map((name) => {
    const d = declOf(lib, c, name)!, a = resolve(lib, c, name), s = a.stmt;
    const ok = a.status === "value", unit = a.unit ?? d.unit;
    return {
      name, label: d.label ?? worded(name), ...(d.label ? {} : { coded: true as const }),
      ...(a.status === "unset" ? {} : { value: a.value }), ...(unit && unit !== "1" ? { unit } : {}),
      ...(a.range !== undefined ? { range: a.range } : {}), ...(d.allowed ? { allowed: d.allowed } : {}),
      ...(s ? { known: s.class ?? "unsourced", ...(typeof s.evidence === "string" ? { evidence: s.evidence } : {}), file: s.file } : {}),
      ...(ok || a.status === "unset" ? {} : { fault: a.trail.at(-1) ?? a.status }),
    };
  });
}

/** The parts the library names, at any depth, in the order it states them. A base's parts count as the component's own. */
function libraryParts(lib: Library, c: Comp, path: string[] = [], out: CardPart[] = []): CardPart[] {
  for (const x of lineage(lib, c)) for (const [name, p] of Object.entries(assembly(lib, x).parts)) {
    const t = typeOf(lib, x, p), id = [...path, name].join("/");
    if (path.length > 6 || out.some((q) => q.id === id)) continue;
    const whole = t && [...lib.comps.values()].includes(t) ? t : t && lineage(lib, t).slice(1).find((b) => lib.comps.get(b.id) === b && assembly(lib, b).parts && Object.keys(assembly(lib, b).parts).length > 0);
    out.push({ id, ...(path.length ? { parent: path.join("/") } : {}), label: p.label ?? t?.label ?? worded(name), ...(whole ? { type: whole.id } : {}), ...told(t ? together(facts(lib, t).filter((f) => f.value !== undefined || f.fault)) : []) });
    if (t) libraryParts(lib, t, [...path, name], out);
  }
  return out;
}

/** `from`: the heading it stands under in the list. Without one it is a shared component, which says its own: [carried.synergon] group = "...". */
export function card(lib: Library, id: string, from?: string, edition?: BuiltEdition): ComponentCard {
  const c = lib.comps.get(id)!, m = edition?.manifest, joints = new Set(m?.joints.map((j) => j.id));
  const parts = libraryParts(lib, c), b = body(lib, c);
  // a value of the model belongs to the parts that were built from it; the rest are the whole's
  const uses = new Map<string, string[]>(), used = new Set<string>();
  if (m) {
    const nodes = new Set(m.components.map((x) => x.id)), root = m.components.find((x) => !x.parent || !nodes.has(x.parent))?.id;
    // a part of a part that is there more than once (four sections of a pipe, each with its shaft) is the node of its whole path
    for (const p of parts) {
      const whole = nodeOf("C_", p.id.replaceAll("/", "_")), n = nodes.has(whole) ? whole : nodeOf("C_", p.id.split("/").at(-1)!), twin = parts.find((q) => q.node === n); if (!nodes.has(n)) continue;
      if (twin) throw new Error(`${id}: the parts "${twin.id}" and "${p.id}" would both be shown as ${n} of the model; give one of them another name`);
      p.node = n;
    }
    for (const x of [...m.components, ...m.surfaces]) {
      if (x.id === root) continue;
      let p = parts.find((q) => q.node === x.id);
      if (!p) { const above = parts.find((q) => q.node === x.parent), short = x.id.replace(/^[CS]_/, ""); parts.push(p = { id: parts.some((q) => q.id === short) ? x.id : short, ...(above ? { parent: above.id } : {}), node: x.id, label: x.label, facts: [] }); }
      if ("from" in x && x.from) p.from = x.from; uses.set(p.id, x.params); for (const k of x.params) used.add(k);
    }
  }
  // what it leaves open and a machine states for it as its part (what must be off before it there) is no gap in its own facts: it stands on that machine's card, under this part
  const built = [...lib.comps.values()].flatMap((x) => [x, ...Object.values(x.types)]).flatMap((x) => Object.values(assembly(lib, x).parts).flatMap((p) => typeOf(lib, x, p) ?? [])).filter((t) => lineage(lib, t).includes(c));
  const theirs = (n: string) => resolve(lib, c, n).status === "unset" && built.some((t) => resolve(lib, t, n).status !== "unset");
  const paths = new Set(m?.ways?.map((w) => w.param)), all = facts(lib, c, (n) => joints.has(n.split(".")[0]!) || paths.has(n) || theirs(n)), by = new Map(all.map((f) => [f.name, f]));
  for (const p of parts) for (const k of uses.get(p.id) ?? []) { const f = by.get(k); if (f) p.facts.push(f); }
  const datums = new Map(m?.datums.map((d) => [d.id, d]));
  const ports: CardPort[] = Object.entries(b.ports).map(([name, p]) => {
    const node = [p.frame, name, nodeOf("D_", name)].find((n) => n && datums.has(n));
    return { id: name, label: (node && datums.get(node)!.label) || worded(name), kind: p.kind, dir: p.dir, ...(p.count ? { count: p.count } : {}), ...(node ? { node } : {}), facts: Object.values(p.values) };
  });
  // where it runs, as an app's own section of the library says it: [carried.<app>] demo = "<key>", label = "..."
  const runs = b.carried.flatMap(({ owner, data }) => { const app = apps.apps.find((a) => a.id === owner), d = data as { demo?: unknown; label?: unknown }; return app && typeof d.demo === "string" ? [{ label: String(d.label ?? app.label), href: `${app.origin}/?demos=${encodeURIComponent(d.demo)}` }] : []; });
  // what it is in Leitbild's plants: the reference plant says it at the top of [carried.leitbild], any other in a table of its own
  type InPlant = { title?: string; name?: string; note?: string; values?: Record<string, { plant: number; why?: string }> };
  const inPlant = ({ title, name, note, values = {} }: InPlant) => name || note ? [{ ...(title ? { title } : {}), ...(name ? { name } : {}), ...(note ? { note } : {}), values: Object.entries(values).map(([fact, v]) => ({ fact, plant: v.plant, ...(v.why ? { why: v.why } : {}) })) }] : [];
  const said = b.carried.find((x) => x.owner === "leitbild")?.data ?? {}, others = Object.entries(said).filter(([key, x]) => key !== "values" && !!x && typeof x === "object" && !Array.isArray(x)).map(([, x]) => x);
  const plants = [said, ...others].flatMap((x) => inPlant(x as InPlant));
  const group = b.carried.find((x) => x.owner === "synergon" && x.data.group)?.data.group, load = b.carried.find((x) => x.owner === "synergon" && x.data.carries)?.data.carries as string | undefined;
  if (load && !lib.comps.has(load)) throw new Error(`${id} carries ${load}, which the library does not have`);
  const box = m && sizeOf(m), drawn = (f: Fact) => Number(!!m?.parameters[f.name]), own = told(all.filter((f) => !used.has(f.name) && !m?.parameters[f.name]?.fact).sort((p, q) => drawn(p) - drawn(q)));      // a size that repeats a fact stands in the list once, as the fact; what only the drawing states (what a camera sees) comes last
  // two parts of one short name keep their whole ones
  for (const p of parts) { const short = named(p.label); if (!p.about && short.about && parts.filter((q) => named(q.label).label === short.label).length === 1) Object.assign(p, short); }
  return {
    id, label: c.label ?? worded(id), ...own, ...(from === undefined ? { from: String(group ?? "Power plant"), shared: true as const } : { from }), ...(edition ? { release: edition.release } : {}),
    ...(box ? { size: [0, 1, 2].map((i) => Math.round((box.max[i]! - box.min[i]!) * 1000) / 1000) as [number, number, number] } : {}),
    parts, ports, ...(load ? { carries: { id: load, facts: facts(lib, lib.comps.get(load)!) } } : {}), ...(m?.ways ? { ways: m.ways } : {}), ...(m?.whole ? { whole: m.whole } : {}), ...(m?.work ? { work: m.work } : {}), ...(runs.length ? { runs } : {}), ...(plants.length ? { plants } : {}),
  };
}

/** How big a thing is drawn: what it is drawn standing on, a node tagged "surroundings" and what hangs under it, is no part of its size. */
export function sizeOf(m: Pick<Manifest, "components" | "surfaces" | "totals">): Box {
  const nodes = [...m.components, ...m.surfaces], by = new Map(nodes.map((x) => [x.id, x]));
  const around = (id: string | null): boolean => !!id && (!!by.get(id)?.tags.includes("surroundings") || around(by.get(id)?.parent ?? null));
  const kept = nodes.filter((x) => x.bbox && !around(x.id)).map((x) => x.bbox!);
  return kept.length === nodes.filter((x) => x.bbox).length || !kept.length ? m.totals.bbox : { min: [0, 1, 2].map((k) => Math.min(...kept.map((b) => b.min[k]!))), max: [0, 1, 2].map((k) => Math.max(...kept.map((b) => b.max[k]!))) };
}

/** The units the plant simulation writes at the end of a value's name ("liquidDensityKgPerM3"), as a person reads them. */
const ENDS: Record<string, string> = { KgS: "(kg/s)", MSv: "mSv", MPa: "MPa", Rpm: "rpm", Vdc: "V", Ppm: "ppm", Pcm: "pcm", Cps: "counts/s", Amps: "A", Percent: "%", Second: "s", Efold: "e-fold", Kg: "kg", Pa: "Pa", Hz: "Hz", Mw: "MW", Mj: "MJ", M3: "m³", M2: "m²", C: "°C", K: "K", S: "s", H: "h", M: "m" };
const END = new RegExp(`^([a-z].*?)((?:${Object.keys(ENDS).join("|")})(?:Per(?!cent)(?:Sqrt)?(?:${Object.keys(ENDS).join("|")}))*)$`);
/** A value's name taken apart: "flowTimeConstantS" is "Flow time constant", in s. A fraction of a whole is read in per cent. */
export function taken(name: string): { label: string; unit?: string; by?: number } {
  const share = /^(.+)Fraction$/.exec(name), m = END.exec(name), of = (s: string) => worded(s === "ua" ? "heatTransfer" : s).replace(/\b(cv|[a-z]\d+)\b/g, (x) => x.charAt(0).toUpperCase() + x.slice(1));
  if (share) return { label: of(share[1]!), unit: "%", by: 100 }; if (!m) return { label: of(name) };
  const unit = m[2]!.split(/Per(?!cent)/).map((u) => u.startsWith("Sqrt") ? "√" + ENDS[u.slice(4)] : ENDS[u]).join("/"); return m[1]!.endsWith("Per") ? { label: of(m[1]!.slice(0, -3)), unit: "1/" + unit } : { label: of(m[1]!), unit };
}
/** A component type of the plant simulation: no shape, the values it falls back on, and the quantities each plant states. Absent for a
 *  type that only ties a plant's screens to another simulator's readings. */
function simulated(lib: Library, id: string): ComponentCard | undefined {
  const c = card(lib, id, SIMULATED); if (c.facts.some((f) => f.name === "readings")) return undefined;
  const facts = c.facts.map((f): Fact => { const { coded: _, evidence: _e, file: _f, ...x } = f, { label, unit, by } = taken(f.name); return { ...x, label, ...(unit ? { unit } : {}), ...(f.value === undefined ? { each: true as const } : by && typeof f.value === "number" ? { value: Math.round(f.value * by * 1e6) / 1e6 } : {}) }; });
  return { ...c, label: c.label.replace(/ [A-Z](?=[a-z])/g, (s) => s.toLowerCase()), about: "A building block of the plant simulation.", facts: facts.filter((f) => !f.each || f.unit) };
}

/** The plant simulation's component types: Leitbild's World keeps them, and the house holds both apps, so they are read where they are, at
 *  build time. Only the types the solver knows by their kind; a whole plant is none. */
const PLANT = join(ROOT, "..", "world", "src", "plugins", "process-plant", "library");
const plantKinds = () => new Set(readdirSync(PLANT).filter((id) => { const f = join(PLANT, id, "component.toml"); return existsSync(f) && /process-plant = \{ kind = "/.test(readFileSync(f, "utf8")); }));
/** Every component the library can show: each asset's last edition, the shared components that no asset shows, then the types of the plant simulation.
 *  `only`: the editions are those of these assets, so the jobs of the others have no model here to be held against, and are left out. */
export function componentCards(editions: readonly BuiltEdition[], only?: readonly string[]): ComponentCard[] {
  const common = read([COMMON]), last = new Map(editions.map((e) => [e.asset, e])), cards: ComponentCard[] = [];
  for (const e of last.values()) cards.push(card(read([join(ROOT, "assets"), e.lifted, COMMON]), e.asset, common.comps.has(e.asset) ? undefined : "Workplace", e));
  for (const [id, c] of common.comps) {
    // a type that only says what others must state has nothing to show
    if (last.has(id) || (![...Object.values(c.props)].some((p) => p.stmts.length) && !Object.keys(assembly(common, c).parts).length)) continue;
    cards.push(card(common, id));
  }
  const plant = read([PLANT]), kinds = plantKinds();
  for (const id of plant.comps.keys()) { if (!kinds.has(id)) continue; const x = simulated(plant, id); if (!x || !x.facts.length) continue; if (cards.some((y) => y.id === id)) throw new Error(`two components are called ${id}`); cards.push(x); }
  for (const x of cards) {
    const within = cards.flatMap((y) => y.parts.filter((p) => p.type === x.id).map((p) => ({ id: y.id, label: y.label, part: p.id })));
    if (within.length) x.within = within;
  }
  // a component without a model of its own is shown as the part it is of one that has one
  for (const x of cards) for (const w of x.release ? [] : x.within ?? []) {
    const host = cards.find((y) => y.id === w.id)!, at = host.parts.find((p) => p.id === w.part);
    if (!host.release || host.root || !at?.node) continue;
    x.release = host.release; x.root = at.node;
    for (const p of x.parts) { const node = host.parts.find((q) => q.id === w.part + "/" + p.id)?.node; if (node) p.node = node; }
    // what only the model tells apart (the two halves of a guard) comes with the part it belongs to
    for (const q of host.parts) { const above = x.parts.find((p) => p.node && p.node === host.parts.find((o) => o.id === q.parent)?.node); if (above && !x.parts.some((p) => p.node === q.node)) x.parts.push({ ...q, parent: above.id }); }
    const inside = host.ways?.filter((y) => x.parts.some((p) => p.node === y.node)); if (inside?.length) x.ways = inside;
    break;
  }
  for (const [id, jobs] of readJobs(join(ROOT, "jobs"))) { if (only && !only.includes(id)) continue; const x = cards.find((c) => c.id === id); if (!x) throw new Error(`jobs/${id}: there is no component of that name`); if (!jobs.length) continue;
    const joints = x.root ? [] : editions.find((e) => e.release === x.release)?.manifest.joints ?? [], wrong = jobs.flatMap((j) => strangeJoints(j, joints).map((w) => `${j.id}, ${w}`)); if (wrong.length) throw new Error(`jobs/${id} does not fit the model:\n  ${wrong.join("\n  ")}`); x.jobs = jobs;
  }
  return cards.sort((a, b) => a.label.localeCompare(b.label));
}
/** The gallery's pictures (tools/component-pictures.ts). What each one shows lies beside it (generator/gallery-shape.ts). */
export const pictures = (): string[] => existsSync(PICTURES) ? readdirSync(PICTURES).filter((f) => f.endsWith(".webp")).sort() : [];
export function cardList(cards: readonly ComponentCard[]): CardList {
  const made = new Map(pictures().map((f) => [f.split(".")[0]!, f]));
  return cards.map(({ id, label, from, release, parts, root, within }) => ({ id, label, from, model: release !== undefined, parts: parts.length, ...(release && made.has(id) ? { picture: made.get(id)! } : {}), ...(root ? { in: within![0]!.label } : {}) }));
}
/** The files the page reads, as the local server and the release serve them under /components/. */
export const cardFiles = (cards: readonly ComponentCard[]): [string, string][] => cards.length ? [["index.json", JSON.stringify(cardList(cards))], ...cards.map((c) => [c.id + ".json", JSON.stringify(c)] as [string, string])] : [];
