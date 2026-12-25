// Assembler: declarative spec + resolved parameters + per-group component functions
//   -> node tree (components, joint frames, datums, surfaces) ready for the GLB writer, plus the
//      facts the manifest needs. The frame tree is built from the spec alone, so it exists even
//      when a group's source is absent or not requested.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { type Vec3, type Quat, type Mat4, identity, matMul, translation, matFromQuat, quatFromRpy, quatMul, rotationRpy, xformDir, xformPoint, norm } from "../shared/math.ts";
import { followed, jointTransform, trsFromPose, type Follows, type JointValue } from "../shared/pose.ts";
import { closeLoops, loopProblems, type LoopSpec } from "./loops.ts";
import { OUTSIDE, viewId, type ManifestComponent, type ManifestJoint, type ManifestDatum, type ManifestView, type ManifestWay, type ManifestWork, type Box, type ParamClass } from "../shared/manifest.ts";
import { kit, type Kit, type Lamp, type Part, type Mesh, assertMesh, mergeParts, triangleCount } from "./kit.ts";
import { evalExpr } from "./expr.ts";
import { ParamTable } from "./params.ts";
import { PALETTE, type Material } from "./materials.ts";
import { screenTextures } from "./textures.ts";
import type { OutNode } from "./glb.ts";

// The side marker _L / _R may sit before a trailing index or word (C_pod_button_L_1, J_joy_L_roll).
export const NAME_PATTERN = /^(C|J|D|S)_[a-z0-9]+(_([a-z0-9]+|[LR]))*$/;

/** `from`: where the component page looks at a part from at first, where that is not the front right: degrees round the model and up, as `view`
 *  in the page's address. */
export interface NodeSpec { from?: [number, number]; parent?: string; group?: string; label?: string; pos?: (string | number)[]; rpy?: (string | number)[]; joints?: string[]; assembly?: boolean; tags?: string[]; profile?: ProfileSpec; surface?: SurfaceSpec; port?: PortSpec; view?: ViewSpec; lit?: string; lamp?: string;
  /** The part is there only while this joint stands at `from` or beyond it and short of `to` (expressions; one of the two may be left out): shared/pose.ts Seen. */
  seen?: { joint: string; from?: string | number; to?: string | number } }
/** On a D_ node: a connection point of the product (layer data). `class` is <system>.<connector> (power.c14, data.rj45),
 *  `dir` in | out | both, `wiring` the cables it takes (cord, the default; fixed; both), `count` identical sockets on the datum
 *  (a positive integer, default 1). `load` (W) and `rating` (A) name parameter keys, so their values carry class and evidence. */
export interface PortSpec { class: string; dir: "in" | "out" | "both"; wiring?: "cord" | "fixed" | "both"; count?: number; load?: string; rating?: string }
export const PORT_CLASS = /^[a-z]+\.[a-z0-9-]+$/;
const PORT_FIELDS = ["class", "dir", "wiring", "count", "load", "rating"];
/** Every problem of a port table, as messages (empty when it is valid). */
export function portProblems(port: unknown): string[] {
  if (!port || typeof port !== "object" || Array.isArray(port)) return ["must be a table { class, dir, wiring?, count?, load?, rating? }"];
  const p = port as Record<string, unknown>, errs: string[] = [];
  const unknown = Object.keys(p).filter((k) => !PORT_FIELDS.includes(k));
  if (unknown.length) errs.push(`unknown field(s) ${unknown.join(", ")}`);
  if (typeof p.class !== "string" || !PORT_CLASS.test(p.class)) errs.push(`class '${p.class}' must match ${PORT_CLASS.source} (<system>.<connector>)`);
  if (!["in", "out", "both"].includes(p.dir as string)) errs.push(`dir '${p.dir}' is not one of in | out | both`);
  if (p.wiring !== undefined && !["cord", "fixed", "both"].includes(p.wiring as string)) errs.push(`wiring '${p.wiring}' is not one of cord | fixed | both`);
  if (p.count !== undefined && !(typeof p.count === "number" && Number.isInteger(p.count) && p.count > 0)) errs.push(`count '${p.count}' must be a positive integer`);
  for (const k of ["load", "rating"]) if (p[k] !== undefined && (typeof p[k] !== "string" || !p[k])) errs.push(`${k} must name a parameter key`);
  return errs;
}
/** On a D_ node: a place to look from while the machine is driven (shared/manifest.ts ManifestView says what each word does). The angles are expressions;
 *  `high` is one height, or the least and the most. `zoom` names a reading of the machine's run (generator/simulations.ts holds it against the run). */
export interface ViewSpec { label: string; across?: string | number; high?: string | number | (string | number)[]; zoom?: string; mirror?: true; head?: true; look?: true }
const VIEW_FIELDS = ["label", "across", "high", "zoom", "mirror", "head", "look"];
/** Every problem of a view table, as messages (empty when it is valid). */
export function viewProblems(view: unknown): string[] {
  if (!view || typeof view !== "object" || Array.isArray(view)) return [`must be a table { ${VIEW_FIELDS.join(", ")} }`];
  const v = view as Record<string, unknown>, errs: string[] = [], angle = (x: unknown) => typeof x === "string" || typeof x === "number";
  const unknown = Object.keys(v).filter((k) => !VIEW_FIELDS.includes(k));
  if (unknown.length) errs.push(`unknown field(s) ${unknown.join(", ")}`);
  if (typeof v.label !== "string" || !/[a-z0-9]/i.test(v.label)) errs.push("needs a label, the word on its button");
  else if (viewId(v.label) === OUTSIDE) errs.push(`'${v.label}' is the view from outside, which every model has`);
  if (v.across === undefined && v.high === undefined) errs.push("needs across or high, an angle");
  if (v.across !== undefined && !angle(v.across)) errs.push("across must be one angle");
  if (v.high !== undefined && !angle(v.high) && !(Array.isArray(v.high) && v.high.length === 2 && v.high.every(angle))) errs.push("high must be one angle, or the least and the most");
  if (v.zoom !== undefined && (typeof v.zoom !== "string" || !v.zoom)) errs.push("zoom must name a reading of the run");
  for (const k of ["mirror", "head", "look"]) if (v[k] !== undefined && v[k] !== true) errs.push(`${k} is true, or left out`);
  return errs;
}
/** On a D_ node: how far component `of` stands out along the datum's z (toward whatever the datum faces) at each x, every
 *  `step` metres along the datum's x over the component's whole length, counting only the part between the parameter list
 *  `band` [from, to] along the datum's y: a contact surface's profile [x, height, y from, y to], the y range being where the
 *  component stands within `edge` of that height. */
export interface SurfaceSpec { of: string; step: string; band: string; edge: string }
/** On a D_ node: the radius of component `of` about the datum's z axis, sampled along it (t from the datum's origin) over the
 *  parameter list `span` [from, to] every `step` metres; `hold` names a parameter list [from, to] copied beside it, `bins` a
 *  parameter with the number of directions round the axis in which the radius is written too (`section`). */
export interface ProfileSpec { of: string; span: string; step: string; hold?: string; bins?: string }
export interface JointSpec {
  type: "revolute" | "prismatic" | "ball"; axis?: number[]; pos?: (string | number)[]; rpy?: (string | number)[];
  /** A joint that a [loops] entry moves states them only where it has stops, and as neutral roughly where it stands. */
  lower: string | number; upper: string | number; neutral: string | number | (string | number)[];
  kind: "adjustment" | "control"; evidence: "seen" | "inferred" | "assumed"; locked: boolean; signal?: string;
  /** Another joint moves it: [that joint's value, its own] pairs, expressions, the first rising (shared/pose.ts Follows). */
  follows?: { joint: string; points: [string | number, string | number][] };
  /** What people call its two ends, the lower first: ["Shut", "Open"]. */
  says?: [string, string];
  /** Where the component's own page first shows it, and takes the component apart, when that is not where it is stored: a door stored
   *  shut, so that a scene that does not move it has it shut, shown open on the page. Not on a ball joint or one that follows. */
  shown?: string | number;
}
/** `layer`: the information layer the product belongs to ("cabling"), copied to the manifest. `materials`: materials of this asset only, added to the shared palette (colour as "#rrggbb"; `screen` names a built-in picture of generator/textures.ts and makes the material a lit screen). `stage`: the fixed frame of the
 *  orthographic views. `budget`: limits for this asset where they differ from the toolkit's defaults, and `equal_once` (generator/glb.ts). `clearance`: run the clearance sweep at the joint
 *  limits as part of the check, with this smallest gap (tools/clearance.ts). All are optional. */
/** `whole`: parts the page's cut goes round, left whole as a drawing leaves a shaft, so that one that leans out of the plane is still seen in it
 *  (shared/manifest.ts). */
/** `ways`: how the product is taken apart, one entry a part in the order they come off: `moves` names a parameter, a list of straight moves
 *  [x, y, z] in the model's frame; `with` the part that takes it along (shared/manifest.ts ManifestWay). tools/ways.ts checks that nothing is in the way. */
/** `openings`: openings of a part, evenly round the upright axis, the first toward +x; `work`: points that people see and reach `through` one of
 *  them, or in the open from where the front of the body is (`stand`, on a floor or deck: `on`), over a part in front (`over`), if any
 *  (shared/manifest.ts ManifestWork). The points are a list [x, y, z], or `count` on a circle about the upright axis. Every size is an expression; places and heights are the model's. */
export interface OpeningSpec { node: string; label: string; count: string; outer: string; inner: string; width: string; low: string; high: string }
type Place = (string | number)[];
export interface WorkSpec { node: string; label: string; things: string; through?: string; stand?: Place; on?: string; over?: string; points?: Place[]; count?: string; radius?: string; height?: string }
/** `light`: a lighter version for far away: the groups it builds, materials put in place of others, its limit of triangles (generator/light.ts). */
/** `loops`: linkages, pins that stay together while one or two joints lead (generator/loops.ts). */
export interface Spec { light?: { groups: string[]; materials?: Record<string, string>; triangles: number }; loops?: Record<string, LoopSpec>; whole?: string[]; ways?: Record<string, { moves: string; with?: string }>; openings?: Record<string, OpeningSpec>; work?: Record<string, WorkSpec>; asset: string; title: string; frame?: string; layer?: string; groups: string[]; nodes: Record<string, NodeSpec>; joints: Record<string, JointSpec>; motion: Record<string, string[]>; symmetry?: { single?: string[]; free?: string[] };
  materials?: Record<string, { color: string; metallic?: number; roughness?: number; note?: string; texture?: string; tile?: number; gain?: number; emissive?: string; screen?: string; opacity?: number }>; stage?: Box; budget?: { triangles?: number; primitives?: number; bytes?: number; equal_once?: boolean }; clearance?: { min: number; watch?: [string, string][] } }

/** The shared palette plus the spec's own materials (a spec may not redefine a shared one). */
export function paletteOf(spec: Spec): Record<string, Material> {
  const out: Record<string, Material> = { ...PALETTE };
  for (const [name, m] of Object.entries(spec.materials ?? {})) {
    if (PALETTE[name]) throw new Error(`spec material '${name}' has the name of a shared material`);
    if (!/^#[0-9a-fA-F]{6}$/.test(m.color ?? "")) throw new Error(`spec material '${name}': color must be "#rrggbb"`);
    if (m.emissive !== undefined && !/^#[0-9a-fA-F]{6}$/.test(m.emissive)) throw new Error(`spec material '${name}': emissive must be "#rrggbb"`);
    if (m.opacity !== undefined && !(m.opacity > 0 && m.opacity < 1)) throw new Error(`spec material '${name}': opacity must lie between 0 and 1; leave it out for what hides all behind it`);
    // `screen`: the material is a lit screen showing a built-in picture (as the shared screen_* materials do), for this asset only
    if (m.screen !== undefined && !Object.hasOwn(screenTextures(), m.screen)) throw new Error(`spec material '${name}': screen '${m.screen}' is not a built-in picture (generator/textures.ts has: ${Object.keys(screenTextures()).join(", ")})`);
    out[name] = { color: [1, 3, 5].map((i) => parseInt(m.color.slice(i, i + 2), 16) / 255) as [number, number, number],
      ...(m.emissive ? { emissive: [1, 3, 5].map((i) => parseInt(m.emissive!.slice(i, i + 2), 16) / 255) as [number, number, number] } : {}), metallic: m.metallic ?? 0, roughness: m.roughness ?? 0.6, note: m.note ?? "",
      ...(m.texture ? { texture: { file: m.texture, tile: m.tile ?? 0.25, gain: m.gain ?? 1 } } : {}), ...(m.screen ? { emissiveTexture: m.screen } : {}), ...(m.opacity !== undefined ? { opacity: m.opacity } : {}) };
  }
  return out;
}

/** What a component function receives. */
export interface Ctx {
  /** Component id, e.g. "C_pod_shell_L". */
  id: string;
  /** "L", "R" or null, from the id. */
  side: "L" | "R" | null;
  /** +1 for L (and unsided), -1 for R: multiply a left-side Y by this. */
  sy: number;
  /** A numeric parameter in SI units (metres, radians). */
  p: (key: string) => number;
  /** A list parameter (profile, outline, corner points) in SI units. */
  arr: (key: string) => any;
  kit: Kit;
}
export type ComponentFn = (c: Ctx) => Part | Lamp | (Part | Lamp)[];
export interface GroupModule { components: Record<string, ComponentFn>; omitted?: Record<string, string> }

export function loadSpec(dir: string): Spec {
  const spec = Bun.TOML.parse(readFileSync(join(dir, "rig.toml"), "utf8")) as unknown as Spec;
  const errs: string[] = [];
  spec.nodes ??= {}; spec.joints ??= {}; spec.motion ??= {};
  const roots = Object.entries(spec.nodes).filter(([, n]) => !n.parent).map(([id]) => id);
  if (roots.length !== 1) errs.push(`exactly one root node expected, found ${roots.length}: ${roots.join(", ")}`);
  const usedJoints = new Map<string, string>(), views = new Map<string, string>();
  for (const [id, n] of Object.entries(spec.nodes)) {
    if (!NAME_PATTERN.test(id) || id.startsWith("J_")) errs.push(`node '${id}': name must match ${NAME_PATTERN} and start with C_, D_ or S_`);
    if (n.parent && !spec.nodes[n.parent]) errs.push(`node '${id}': parent '${n.parent}' is not a node`);
    if (id.startsWith("C_") && n.parent && !spec.groups.includes(n.group ?? "")) errs.push(`node '${id}': group '${n.group}' is not one of ${spec.groups.join(", ")}`);
    for (const k of ["pos", "rpy"] as const) if (n[k] && n[k]!.length !== 3) errs.push(`node '${id}': ${k} needs 3 entries`);
    for (const j of n.joints ?? []) {
      if (!spec.joints[j]) errs.push(`node '${id}': joint '${j}' is not defined under [joints]`);
      if (usedJoints.has(j)) errs.push(`joint '${j}' is used by both '${usedJoints.get(j)}' and '${id}'`);
      usedJoints.set(j, id);
    }
    for (let p = n.parent, i = 0; p; p = spec.nodes[p]?.parent) if (++i > 100) { errs.push(`node '${id}': parent chain loops`); break; }
    if (n.profile && (!id.startsWith("D_") || !spec.nodes[n.profile.of]?.group || !n.profile.span || !n.profile.step)) errs.push(`node '${id}': a profile belongs on a D_ node and needs 'of' (a component), 'span' and 'step'`);
    if (n.port !== undefined) {
      if (!id.startsWith("D_")) errs.push(`node '${id}': a port belongs on a D_ node`);
      for (const m of portProblems(n.port)) errs.push(`node '${id}': port ${m}`);
    }
    if (n.view !== undefined) {
      if (!id.startsWith("D_")) errs.push(`node '${id}': a view belongs on a D_ node`);
      const wrong = viewProblems(n.view); for (const m of wrong) errs.push(`node '${id}': view ${m}`);
      if (!wrong.length) { const name = viewId(n.view.label); if (views.has(name)) errs.push(`node '${id}': its view has the name of that of '${views.get(name)}'`); views.set(name, id); }
    }
    if (n.seen !== undefined) {
      const s = n.seen as unknown as Record<string, unknown>, lead = spec.joints[String(s?.joint)], expr = (x: unknown) => typeof x === "string" || typeof x === "number";
      if (!id.startsWith("C_") || !n.parent) errs.push(`node '${id}': seen belongs on a part (a C_ node), not on the root`);
      if (!s || typeof s !== "object" || Object.keys(s).some((k) => !["joint", "from", "to"].includes(k)) || typeof s.joint !== "string" || (s.from === undefined && s.to === undefined) || [s.from, s.to].some((x) => x !== undefined && !expr(x))) errs.push(`node '${id}': seen is { joint, from, to }: the joint, and where on it the part is there: at from or beyond, short of to; one of the two may be left out`);
      else if (!lead || lead.type === "ball") errs.push(`node '${id}': seen names '${s.joint}', which is not a joint with one value`);
      else if (lead.follows || Object.values(spec.loops ?? {}).some((l) => l.moves?.includes(String(s.joint)))) errs.push(`node '${id}': seen names '${s.joint}', which another joint moves: name one that somebody sets`);
    }
    if (n.surface && (!id.startsWith("D_") || !spec.nodes[n.surface.of]?.group || !n.surface.step || !n.surface.band || !n.surface.edge)) errs.push(`node '${id}': a surface belongs on a D_ node and needs 'of' (a component), 'step', 'band' and 'edge'`);
  }
  if (spec.layer !== undefined && (typeof spec.layer !== "string" || !/^[a-z][a-z0-9-]*$/.test(spec.layer))) errs.push(`layer '${spec.layer}' must be a lower-case word`);
  for (const [id, j] of Object.entries(spec.joints)) {
    if (!NAME_PATTERN.test(id) || !id.startsWith("J_")) errs.push(`joint '${id}': name must start with J_ and match ${NAME_PATTERN}`);
    if (!usedJoints.has(id)) errs.push(`joint '${id}' is not used by any node`);
    if (!["revolute", "prismatic", "ball"].includes(j.type)) errs.push(`joint '${id}': type '${j.type}'`);
    if (j.type !== "ball" && (!Array.isArray(j.axis) || j.axis.length !== 3)) errs.push(`joint '${id}': axis needs 3 numbers`);
    if (!["adjustment", "control"].includes(j.kind)) errs.push(`joint '${id}': kind '${j.kind}'`);
    if (!["seen", "inferred", "assumed"].includes(j.evidence)) errs.push(`joint '${id}': evidence '${j.evidence}'`);
    if (typeof j.locked !== "boolean") errs.push(`joint '${id}': locked must be true or false`);
    if (j.follows) {
      const lead = spec.joints[j.follows.joint], say = (text: string) => errs.push(`joint '${id}': ${text}`);
      if (!lead) say(`it follows '${j.follows.joint}', which is not a joint`);
      if (j.type === "ball" || lead?.type === "ball") say("a ball joint has no one value to follow or to lead by");
      if (!j.locked) say("another joint moves it, so it is locked");
      if (!Array.isArray(j.follows.points) || j.follows.points.length < 2 || j.follows.points.some((p) => !Array.isArray(p) || p.length !== 2)) say("follows needs two or more [value of the other, own value] pairs");
    }
    if (j.says !== undefined && (j.type === "ball" || !Array.isArray(j.says) || j.says.length !== 2 || j.says.some((w) => typeof w !== "string" || !w.trim()))) errs.push(`joint '${id}': says is a word for its lower end and one for its upper end (a ball joint has none)`);
    if (j.kind === "control" && !j.signal) errs.push(`joint '${id}': control joints need a signal name`);
    if (!spec.motion[id]) errs.push(`joint '${id}': no entry in the [motion] table`);
  }
  errs.push(...loopProblems(spec));
  if (spec.whole !== undefined && !Array.isArray(spec.whole)) errs.push("whole: it must be a list of components");
  for (const id of Array.isArray(spec.whole) ? spec.whole : []) if (typeof id !== "string" || !id.startsWith("C_") || !spec.nodes[id]) errs.push(`whole: '${id}' is not a component`);
  for (const [id, w] of Object.entries(spec.ways ?? {})) {
    if (!id.startsWith("C_") || !spec.nodes[id]) errs.push(`[ways] '${id}' is not a component`);
    if (typeof w.moves !== "string") errs.push(`[ways] '${id}': moves must name a parameter`);
    if (w.with !== undefined && !spec.ways![w.with]) errs.push(`[ways] '${id}': '${w.with}' takes it along, but has no way of its own`);
    if (w.with !== undefined && spec.nodes[w.with]?.parent !== spec.nodes[id]?.parent) errs.push(`[ways] '${id}': '${w.with}' takes it along, but is not beside it in the tree`);
    for (let q = w.with, i = 0; q; q = spec.ways![q]?.with) if (++i > 100) { errs.push(`[ways] '${id}': the parts that take it along loop`); break; }
  }
  for (const [kind, all, sizes] of [["openings", spec.openings, ["count", "outer", "inner", "width", "low", "high"]], ["work", spec.work, []]] as const) for (const [id, x] of Object.entries(all ?? {})) {
    if (!x.node?.startsWith("C_") || !spec.nodes[x.node]) errs.push(`[${kind}.${id}]: '${x.node}' is not a component`); if (typeof x.label !== "string") errs.push(`[${kind}.${id}]: it needs a label`); if (kind === "work" && typeof (x as WorkSpec).things !== "string") errs.push(`[work.${id}]: it needs a word for its points (things)`);
    for (const k of sizes) if (typeof (x as unknown as Record<string, unknown>)[k] !== "string") errs.push(`[${kind}.${id}]: ${k} must be an expression`);
  }
  const isPlace = (p: unknown) => Array.isArray(p) && p.length === 3 && p.every((x) => typeof x === "string" || typeof x === "number");
  for (const [id, w] of Object.entries(spec.work ?? {})) {
    const say = (text: string) => errs.push(`[work.${id}]: ${text}`), circle = [w.count, w.radius, w.height].filter((x) => x !== undefined);
    if (w.points ? circle.length || !Array.isArray(w.points) || !w.points.every(isPlace) : circle.length < 3 || circle.some((x) => typeof x !== "string")) say("its points are a list of [x, y, z], or count, radius and height as expressions");
    if (w.through !== undefined && !spec.openings?.[w.through]) say(`there is no [openings.${w.through}]`);
    if ((w.through === undefined) === (w.stand === undefined)) say("it is done through an opening (through) or in the open (stand), one of the two");
    if (w.stand !== undefined && (!isPlace(w.stand) || typeof w.on !== "string")) say("stand is the place [x, y, z] under the front of the body, and on says in a word what that is (floor, deck)");
    if (w.stand === undefined && (w.on ?? w.over) !== undefined) say("on and over belong to a stand");
    if (w.over !== undefined && (!w.over.startsWith("C_") || !spec.nodes[w.over])) say(`'${w.over}' is not a component`);
  }
  if (spec.light) {
    if (!Array.isArray(spec.light.groups) || !spec.light.groups.length) errs.push("[light] needs groups, the ones it builds");
    else for (const g of spec.light.groups) if (!spec.groups.includes(g)) errs.push(`[light] builds '${g}', which is not a group (${spec.groups.join(", ")})`);
    if (!(spec.light.triangles > 0)) errs.push("[light] needs triangles, the most it may have");
  }
  for (const id of Object.keys(spec.motion)) if (!spec.joints[id]) errs.push(`[motion] lists '${id}', which is not a joint`);
  if (errs.length) throw new Error(`spec invalid (${errs.length}):\n  ` + errs.join("\n  "));
  return spec;
}

export type BuiltComponent = ManifestComponent;
export type BuiltJoint = ManifestJoint;
/** glTF is Y-up: the root node is turned once, by this. x_gltf = x, y_gltf = z, z_gltf = -y. */
export const GLTF_UP: Quat = [-Math.SQRT1_2, 0, 0, Math.SQRT1_2];

export interface Assembly {
  root: OutNode;
  components: BuiltComponent[];
  surfaces: BuiltComponent[];
  joints: BuiltJoint[];
  datums: ManifestDatum[];
  ways: ManifestWay[];
  work: Omit<ManifestWork, "sight">[];
  omitted: { id: string; reason: string }[];
  missing: string[];
  notBuilt: string[];
  errors: string[];
  bbox: Box;
}

const r6 = (v: number) => { const x = Math.round(v * 1e6) / 1e6; return x === 0 ? 0 : x; };
const r7 = (v: number) => { const x = Math.round(v * 1e7) / 1e7; return x === 0 ? 0 : x; };

export async function assemble(spec: Spec, params: ParamTable, opts: { srcDir: string; only?: string[]; palette?: Record<string, Material> }): Promise<Assembly> {
  const PALETTE = opts.palette ?? paletteOf(spec);
  const errors: string[] = [], omitted: Assembly["omitted"] = [], missing: string[] = [], notBuilt: string[] = [];
  const built = opts.only?.length ? spec.groups.filter((g) => opts.only!.includes(g)) : spec.groups;
  for (const g of opts.only ?? []) if (!spec.groups.includes(g)) throw new Error(`--only: '${g}' is not a group (${spec.groups.join(", ")})`);

  // group modules (only the requested ones are imported, so a half-edited file elsewhere cannot break this build)
  const modules: Record<string, GroupModule> = {};
  for (const g of built) {
    try {
      const mod = await import(pathToFileURL(join(opts.srcDir, g + ".ts")).href);
      if (!mod.components || typeof mod.components !== "object") throw new Error("the module must export `components`");
      modules[g] = mod as GroupModule;
    } catch (e: any) { errors.push(`${g}.ts: cannot load: ${e.message}`); }
  }

  const ev = (e: string | number | undefined, reader: string, what: string) => (e === undefined ? 0 : evalExpr(e, (k) => params.get(k, reader).value, `${reader} ${what}`));
  const ev3 = (e: (string | number)[] | undefined, reader: string, what: string): Vec3 => [ev(e?.[0], reader, what), ev(e?.[1], reader, what), ev(e?.[2], reader, what)];

  // a port's numbers through the parameters (so their use and class are recorded): load in W, rating in A
  const amount = (key: string, unit: string, reader: string, what: string) => {
    const r = params.get(key, reader);
    if (typeof r.value !== "number" || r.unit !== unit || !(r.value >= 0)) throw new Error(`port ${what}: parameter '${key}' must be one non-negative number in ${unit}`);
    return r.value;
  };
  const portOf = (p: PortSpec, reader: string): NonNullable<ManifestDatum["port"]> => ({
    class: p.class, dir: p.dir, wiring: p.wiring ?? "cord", count: p.count ?? 1,
    ...(p.load !== undefined ? { load: amount(p.load, "W", reader, "load") } : {}),
    ...(p.rating !== undefined ? { rating: amount(p.rating, "A", reader, "rating") } : {}),
  });
  const viewOf = ({ across, high, ...more }: ViewSpec, reader: string): ManifestView => {
    const angle = (e: string | number, what: string) => { const a = r6(ev(e, reader, `view ${what}`)); if (!(a > 0 && a < Math.PI)) throw new Error(`view: ${what} must be an angle between 0 and 180 degrees`); return a; };
    const [least, most = least] = [high ?? []].flat(), between = least === undefined ? undefined : [angle(least, "high"), angle(most!, "high")] as [number, number];
    if (between && between[0] > between[1]) throw new Error("view: high is the least and then the most");
    return { ...more, ...(across !== undefined ? { across: angle(across, "across") } : {}), ...(between ? { high: between } : {}) };
  };
  const out = new Map<string, OutNode>(), world = new Map<string, Mat4>();
  const components: BuiltComponent[] = [], surfaces: BuiltComponent[] = [], joints: BuiltJoint[] = [], datums: Assembly["datums"] = [];
  const total = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  const originOf = (m: Mat4) => [r6(m[3]), r6(m[7]), r6(m[11])];
  // the component that "owns" a node for parameter bookkeeping: a surface counts toward its parent component
  const ownerOf = (id: string) => (id.startsWith("S_") ? spec.nodes[id].parent! : id);

  // linkages first: where the joints stand that they move
  const linked = closeLoops(spec, (e) => ev(e, "", "loops")), neutralOf = (jid: string) => linked[jid]?.neutral ?? r6(ev(spec.joints[jid].neutral as string | number, "", `joint ${jid} neutral`));

  for (const [id, n] of Object.entries(spec.nodes)) {
    try {
      const reader = ownerOf(id);
      let parentOut = n.parent ? out.get(n.parent) : undefined, parentWorld = n.parent ? world.get(n.parent)! : identity();
      if (n.parent && !parentOut) throw new Error(`parent '${n.parent}' must be listed before '${id}' in the spec`);
      let chainParent = n.parent ?? "";
      for (const jid of n.joints ?? []) {
        const j = spec.joints[jid];
        const pos = ev3(j.pos, reader, `joint ${jid} pos`), rpy = ev3(j.rpy, reader, `joint ${jid} rpy`);
        const link = linked[jid], own = [ev(j.lower, reader, `joint ${jid} lower`), ev(j.upper, reader, `joint ${jid} upper`)], [lower, upper] = link ? [link.lower, link.upper] : own;
        const axis = j.type === "ball" ? null : norm(j.axis as Vec3);
        let neutral: JointValue;
        if (j.type === "ball") neutral = (Array.isArray(j.neutral) ? j.neutral : [0, 0, 0]).map((e) => r6(ev(e, reader, `joint ${jid} neutral`)));
        else {
          neutral = link?.neutral ?? r6(ev(j.neutral as string | number, reader, `joint ${jid} neutral`));
          if (neutral < lower - 1e-9 || neutral > upper + 1e-9) throw new Error(`joint ${jid}: neutral ${neutral} is outside [${lower}, ${upper}]`);
        }
        const shown = j.shown === undefined ? undefined : r6(ev(j.shown, reader, `joint ${jid} shown`));
        if (shown !== undefined && (j.type === "ball" || j.follows || shown < lower - 1e-9 || shown > upper + 1e-9)) throw new Error(`joint ${jid}: shown ${shown} must lie in [${lower}, ${upper}], on a joint that is neither a ball nor follows another`);
        // the one shared definition: node transform = mount · motion(value), stored at value = neutral
        const { t, q } = jointTransform(trsFromPose(pos, rpy), { type: j.type, axis }, neutral);
        if (!(lower <= upper)) throw new Error(`joint ${jid}: lower ${lower} > upper ${upper}`);
        let follows: Follows | undefined = link?.follows;
        if (j.follows) {
          const points = j.follows.points.map((p) => p.map((e) => r6(ev(e, reader, `joint ${jid} follows`))) as [number, number]), at = neutralOf(j.follows.joint);
          if (points.some((p, i) => i > 0 && !(p[0] > points[i - 1][0]))) throw new Error(`joint ${jid}: the values it follows must rise from pair to pair`);
          if (points.some((p) => p[1] < lower - 1e-6 || p[1] > upper + 1e-6)) throw new Error(`joint ${jid}: a pair is outside [${lower}, ${upper}]`);
          if (Math.abs(followed(points, at) - (neutral as number)) > 2e-6) throw new Error(`joint ${jid}: neutral ${neutral}, but where ${j.follows.joint} is neutral it stands at ${followed(points, at)}`);
          follows = { joint: j.follows.joint, points };
        }
        const node: OutNode = {
          name: jid, translation: t, rotation: q, children: [],
          extras: { id: jid, kind: "joint", joint: { type: j.type, axis: axis ? axis.map(r6) : null, lower: r6(lower), upper: r6(upper), neutral, unit: j.type === "prismatic" ? "m" : "rad", kind: j.kind, evidence: j.evidence, locked: j.locked, signal: j.signal ?? null, ...(follows ? { follows } : {}), ...(shown !== undefined ? { shown } : {}) } },
        };
        (parentOut ? parentOut.children : []).push(node);
        parentWorld = matMul(parentWorld, matMul(translation(t), matFromQuat(q)));
        joints.push({ id: jid, node: jid, parent: chainParent, child: id, type: j.type, axis: axis ? axis.map(r6) : null, lower: r6(lower), upper: r6(upper), neutral, unit: j.type === "prismatic" ? "m" : "rad", kind: j.kind, evidence: j.evidence, locked: j.locked, signal: j.signal ?? null, ...(follows ? { follows } : {}), ...(shown !== undefined ? { shown } : {}), ...(j.says ? { says: j.says } : {}), rest: { t: t.map(r6), q: q.map(r7) }, origin: originOf(parentWorld) });
        parentOut = node; chainParent = jid;
      }
      const pos = ev3(n.pos, reader, "pos"), rpy = ev3(n.rpy, reader, "rpy");
      const node: OutNode = { name: id, translation: pos, rotation: quatFromRpy(rpy), children: [], extras: {} };
      const W = matMul(parentWorld, matMul(translation(pos), rotationRpy(rpy)));
      out.set(id, node); world.set(id, W);
      if (parentOut) parentOut.children.push(node);

      if (id.startsWith("D_")) {
        node.extras = { id, kind: "datum", label: n.label ?? id };
        datums.push({ id, parent: n.parent ?? "", label: n.label ?? id, origin: originOf(W), x_axis: xformDir(W, [1, 0, 0]).map(r6), z_axis: xformDir(W, [0, 0, 1]).map(r6), ...(n.port ? { port: portOf(n.port, id) } : {}), ...(n.view ? { view: viewOf(n.view, id) } : {}) });
        continue;
      }
      const isSurface = id.startsWith("S_");
      if (n.lit !== undefined && (isSurface || !/^#[0-9a-f]{6}$/i.test(String(n.lit)))) throw new Error("lit is the colour a lamp glows in when it is switched on, '#rrggbb', on a part (not a surface)");
      if ((n.lit === undefined) !== (n.lamp === undefined) || (n.lamp !== undefined && !/^[a-z][a-z0-9-]*$/.test(String(n.lamp)))) throw new Error("a lamp needs both lit, its colour when on, and lamp, the word of the signal that switches it on (blue, brake, left …)");
      const group = n.group ?? (isSurface ? spec.nodes[n.parent!].group : undefined) ?? null;
      let parts: Part[] = [];
      if (!n.assembly && group) {
        if (!built.includes(group)) notBuilt.push(id);
        else if (modules[group]) {
          const fn = modules[group].components[id], why = modules[group].omitted?.[id];
          if (fn) {
            const side = /_L(_|$)/.test(id) ? "L" : /_R(_|$)/.test(id) ? "R" : null;
            const ctx: Ctx = { id, side, sy: side === "R" ? -1 : 1, p: (k) => params.num(k, reader), arr: (k) => params.arr(k, reader), kit };
            const res = fn(ctx), items = (Array.isArray(res) ? res : [res]).filter(Boolean) as (Part | Lamp)[];
            const lamps = items.filter((x): x is Lamp => "lamp" in x).map(({ lamp }) => JSON.parse(JSON.stringify(lamp, (_, v) => typeof v === "number" ? r6(v) : v)));
            if (lamps.length) node.lamps = lamps;
            parts = mergeParts(items.filter((x): x is Part => !("lamp" in x)));
            if (!parts.length) throw new Error("the component function returned no parts");
            for (const p of parts) {
              if (!PALETTE[p.material]) throw new Error(`unknown material '${p.material}'. Palette: ${Object.keys(PALETTE).join(", ")}`);
              assertMesh(p.mesh, `[${p.material}]`);
            }
            if (isSurface && parts.some((p) => !p.mesh.uvs)) throw new Error("surface meshes need 0–1 UVs (use kit.sheet or kit.arcSheet)");
            node.parts = parts;
          } else if (why) omitted.push({ id, reason: why });
          else missing.push(id);
        }
      }
      // bookkeeping
      let bbox: BuiltComponent["bbox"] = null, tris = 0;
      if (parts.length) {
        const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
        for (const p of parts) {
          tris += triangleCount(p.mesh);
          for (let i = 0; i < p.mesh.positions.length; i += 3) {
            const w = xformPoint(W, [p.mesh.positions[i], p.mesh.positions[i + 1], p.mesh.positions[i + 2]]);
            for (let k = 0; k < 3; k++) { if (w[k] < min[k]) min[k] = w[k]; if (w[k] > max[k]) max[k] = w[k]; }
          }
        }
        for (let k = 0; k < 3; k++) { total.min[k] = Math.min(total.min[k], min[k]); total.max[k] = Math.max(total.max[k], max[k]); }
        bbox = { min: min.map(r6), max: max.map(r6) };
      }
      const rec: BuiltComponent = {
        id, kind: isSurface ? "surface" : "component", group, parent: n.parent ?? null, label: n.label ?? id, tags: n.tags ?? [], assembly: !!n.assembly, ...(n.from ? { from: n.from } : {}), ...(n.lit ? { lit: n.lit.toLowerCase(), lamp: n.lamp } : {}),
        ...(n.seen ? { seen: { joint: n.seen.joint, ...(n.seen.from !== undefined ? { from: r6(ev(n.seen.from, reader, `${id} seen from`)) } : {}), ...(n.seen.to !== undefined ? { to: r6(ev(n.seen.to, reader, `${id} seen to`)) } : {}) } } : {}),
        class: null, class_counts: {}, params: [], triangles: tris, primitives: parts.length, materials: parts.map((p) => p.material), bbox, origin: originOf(W),
      };
      (isSurface ? surfaces : components).push(rec);
    } catch (e: any) { errors.push(`${id}: ${e.message}`); }
  }

  // radial profiles (after all nodes, so every component's mesh is there): the component's mesh in the datum's frame, cut by
  // planes across the datum's z axis; the profile is the largest distance from the axis on each cut, metres
  for (const [id, n] of Object.entries(spec.nodes)) {
    if (!n.profile && !n.surface) continue;
    try {
      const of = (n.profile ?? n.surface)!.of, rec = datums.find((d) => d.id === id)!, comp = out.get(of), Wd = world.get(id)!, Wc = world.get(of)!;
      if (!comp?.parts?.length) { if (built.includes(spec.nodes[of].group!)) throw new Error(`'${of}' has no mesh`); continue; }
      // datum frame <- component frame: rigid, so the inverse is the transpose of the rotation
      const R = [Wd[0], Wd[1], Wd[2], Wd[4], Wd[5], Wd[6], Wd[8], Wd[9], Wd[10]], T = [Wd[3], Wd[7], Wd[11]];
      const toD = (p: Vec3): Vec3 => { const w = xformPoint(Wc, p), d = [w[0] - T[0], w[1] - T[1], w[2] - T[2]]; return [R[0] * d[0] + R[3] * d[1] + R[6] * d[2], R[1] * d[0] + R[4] * d[1] + R[7] * d[2], R[2] * d[0] + R[5] * d[1] + R[8] * d[2]]; };
      const tris: Vec3[][] = [];
      for (const part of comp.parts) { const P = part.mesh.positions, I = part.mesh.indices; for (let i = 0; i < I.length; i += 3) tris.push([0, 1, 2].map((k) => toD([P[I[i + k] * 3], P[I[i + k] * 3 + 1], P[I[i + k] * 3 + 2]]))); }
      /** the points where the triangles' edges cross the plane coordinate[axis] = t, two per crossed triangle */
      const cut = (axis: number, t: number) => { const segs: Vec3[][] = [];
        for (const tr of tris) { const pts: Vec3[] = [];
          for (let e = 0; e < 3; e++) { const a = tr[e], b = tr[(e + 1) % 3]; if ((a[axis] - t) * (b[axis] - t) > 0 || a[axis] === b[axis]) continue; const f = (t - a[axis]) / (b[axis] - a[axis]); pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]); }
          if (pts.length >= 2) segs.push([pts[0], pts[1]]); }
        return segs; };
      if (n.profile) {
        const pr = n.profile, span = params.arr(pr.span, id) as number[], step = params.num(pr.step, id);
        if (!(span.length === 2 && span[0] < span[1] && step > 0)) throw new Error(`profile: ${pr.span} must be [from, to] with from < to and ${pr.step} > 0`);
        const profile: number[][] = [], section: number[][] = [], bins = pr.bins ? params.num(pr.bins, id) : 0;
        if (pr.bins && !(Number.isInteger(bins) && bins >= 8)) throw new Error(`profile: ${pr.bins} must be a whole number, at least 8`);
        for (let k = 0, t = span[0]; t <= span[1] + 1e-9; k++, t = span[0] + k * step) {
          const segs = cut(2, t); let r = 0; for (const sg of segs) for (const q of sg) r = Math.max(r, Math.hypot(q[0], q[1])); profile.push([r6(t), r6(r)]);
          // by direction: where the ray from the axis leaves the outline (0: the axis is outside the component at this height)
          section.push(Array.from({ length: bins }, (_, i) => { const a = 2 * Math.PI * i / bins, c = Math.cos(a), s = Math.sin(a); let out = 0;
            for (const [p, q] of segs) { const sp = c * p[1] - s * p[0], sq = c * q[1] - s * q[0]; if (sp * sq > 0 || sp === sq) continue; const f = sp / (sp - sq); out = Math.max(out, c * (p[0] + (q[0] - p[0]) * f) + s * (p[1] + (q[1] - p[1]) * f)); }
            return r6(out); }));
        }
        rec.profile = profile; if (bins) rec.section = section;
        if (pr.hold) rec.hold = (params.arr(pr.hold, id) as number[]).map(r6);
      }
      if (n.surface) {
        const sf = n.surface, band = params.arr(sf.band, id) as number[], step = params.num(sf.step, id), edge = params.num(sf.edge, id);
        if (!(band.length === 2 && band[0] < band[1] && step > 0)) throw new Error(`surface: ${sf.band} must be [from, to] with from < to and ${sf.step} > 0`);
        let x0 = Infinity, x1 = -Infinity; for (const tr of tris) for (const q of tr) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); }
        const surface: number[][] = [];
        for (let k = Math.ceil(x0 / step); k * step <= x1 + 1e-9; k++) {
          const t = k * step, pts: number[][] = [];
          for (const [a, b] of cut(0, t)) {                      // the cut segment clipped to the band along y (its ends, and points every edge between)
            const ys = [a[1], b[1]], lo = Math.max(band[0], Math.min(...ys)), hi = Math.min(band[1], Math.max(...ys)); if (lo > hi) continue;
            const zAt = (y: number) => (b[1] === a[1] ? Math.max(a[2], b[2]) : a[2] + (b[2] - a[2]) * (y - a[1]) / (b[1] - a[1]));
            const n = Math.max(1, Math.ceil((hi - lo) / edge)); for (let i = 0; i <= n; i++) { const y = lo + (hi - lo) * i / n; pts.push([y, zAt(y)]); }
          }
          if (!pts.length) continue;
          const h = Math.max(...pts.map((q) => q[1])), near = pts.filter((q) => q[1] >= h - edge).map((q) => q[0]);
          surface.push([r6(t), r6(h), r6(Math.min(...near)), r6(Math.max(...near))]);
        }
        rec.surface = surface; rec.band = band.map(r6); rec.edge = r6(edge);
      }
    } catch (e: any) { errors.push(`${id}: ${e.message}`); }
  }

  // the ways out are the whole's, not a part's: they are read for the root
  const ways: ManifestWay[] = [];
  for (const [id, w] of Object.entries(spec.ways ?? {})) {
    try {
      const moves = params.arr(w.moves, Object.keys(spec.nodes)[0]) as [number, number, number][];
      if (!moves.length || moves.some((m) => !Array.isArray(m) || m.length !== 3 || !m.some((v) => v))) throw new Error(`${w.moves} must be a list of moves [x, y, z], none of them nothing`);
      ways.push({ node: id, moves: moves.map((m) => m.map(r6) as [number, number, number]), param: w.moves, ...(w.with ? { with: w.with } : {}) });
    } catch (e: any) { errors.push(`way of ${id}: ${e.message}`); }
  }

  // what people see and reach, through openings or in the open, with what its sizes can be off together
  const work: Omit<ManifestWork, "sight">[] = [];
  for (const [id, w] of Object.entries(spec.work ?? {})) {
    try {
      const o = w.through === undefined ? undefined : spec.openings![w.through]!, reader = `work ${id}`, x = (e: string, what: string) => r6(ev(e, reader, what)), at = (p: Place, what: string) => ev3(p, reader, what).map(r6) as [number, number, number];
      const n = w.points ? w.points.length : x(w.count!, "count"), radius = w.points ? 0 : ev(w.radius, reader, "radius"), z = w.points ? 0 : x(w.height!, "height");
      const opening = o && { label: o.label, node: o.node, count: x(o.count, "count"), outer: x(o.outer, "outer"), inner: x(o.inner, "inner"), width: x(o.width, "width"), low: x(o.low, "low"), high: x(o.high, "high") };
      const stand = w.stand && { on: w.on!, at: at(w.stand, "stand"), ...(w.over ? { over: { node: w.over, label: spec.nodes[w.over]!.label ?? w.over } } : {}) };
      if (!Number.isInteger(n) || n < 1 || n > 31 || (opening && (!Number.isInteger(opening.count) || opening.count < 1))) throw new Error("it needs 1 to 31 points and a whole number of openings");
      const points = w.points ? w.points.map((p, i) => at(p, `point ${i + 1}`)) : Array.from({ length: n }, (_, i) => [r6(radius * Math.cos(i / n * 2 * Math.PI)), r6(radius * Math.sin(i / n * 2 * Math.PI)), z] as [number, number, number]);
      if (stand && Math.hypot(...[0, 1].map((i) => points.reduce((a, p) => a + p[i]!, 0) / n - stand.at[i]!)) < 0.05) throw new Error("the points are right above the place to stand; somebody has to stand before them");
      // each value as far off as it can be, and how far that moves the points against the opening; all of them together as independent errors
      const off = [...params.usage.get(reader)!].map((key) => { const by = params.records.get(key)!.range ?? 0, moved = [o?.outer, o?.low, w.radius, w.height, ...(w.points ?? []).flat(), ...(w.stand ?? [])].filter((e) => e !== undefined).map((e) => evalExpr(e, (k) => { const v = params.get(k).value; return k !== key ? v : Array.isArray(v) ? v.map((q) => typeof q === "number" ? q + by : q) : (v as number) + by; }, reader) - ev(e, reader, "range")); return Math.max(...moved.map(Math.abs)); });
      const range = Math.hypot(...off);
      work.push({ id: id.replaceAll("_", "-"), label: w.label, things: w.things, node: w.node, points, range: r6(range), ...(opening ? { opening } : { stand }) });
    } catch (e: any) { errors.push(`work ${id}: ${e.message}`); }
  }

  // a part that is there only in some states: its joint reaches a place where it is, or it would never be there
  for (const rec of components) if (rec.seen) {
    const j = joints.find((x) => x.id === rec.seen!.joint), { from = -Infinity, to = Infinity } = rec.seen;
    if (j && (from >= to || to <= j.lower + 1e-9 || from > j.upper + 1e-9)) errors.push(`${rec.id}: seen${rec.seen.from === undefined ? "" : ` from ${from}`}${rec.seen.to === undefined ? "" : ` to ${to}`} must be a range that ${j.id} reaches (${j.lower} to ${j.upper}); the part is not there at 'to' itself`);
  }

  // parameter provenance per component (after all nodes: surfaces add to their parent's readers)
  for (const rec of [...components, ...surfaces]) {
    const keys = [...(params.usage.get(ownerOf(rec.id)) ?? [])].sort();
    rec.params = keys; rec.class_counts = params.classCounts(keys); rec.class = params.weakestClass(keys) as ParamClass | null;
    const node = out.get(rec.id);
    if (node) node.extras = { id: rec.id, kind: rec.kind, group: rec.group, class: rec.class, label: rec.label, ...(rec.assembly ? { assembly: true } : {}), ...(rec.lit ? { lit: rec.lit, lamp: rec.lamp } : {}), ...(rec.seen ? { seen: rec.seen } : {}), ...(node.lamps ? { lamps: node.lamps } : {}) };
  }
  const rootId = Object.keys(spec.nodes).find((id) => !spec.nodes[id].parent)!;
  const root = out.get(rootId)!;
  root.rotation = quatMul(GLTF_UP, root.rotation);
  return { root, components, surfaces, joints, datums, ways, work, omitted, missing, notBuilt, errors, bbox: { min: total.min.map(r6), max: total.max.map(r6) } };
}

export type { Mesh, Part };
