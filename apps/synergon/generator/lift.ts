// The adapter: at every build, an asset's lifted view for the shared component library (packages/components).
// Generic for every asset; the build output is the source, nothing here is committed. Beside the GLB it writes
//   lifted/<asset>/<file>.toml  one per parameter file: every record as written, with value, unit, range, class and
//                               evidence; a record that replaces one of an earlier file says so (`replaces`, the load order);
//                               tier and basis, which the library does not read, travel in [carried.synergon]
//   lifted/<asset>/build.toml   from the build: every node as a frame (parent, position and turn as built), each joint's
//                               position as a property (neutral as value, limits as allowed; a ball joint's roll, pitch and yaw
//                               as three), the ports (their load and rating name parameter records), and the GLB's name and
//                               checksum
// `lifted` is a second library root beside assets/: read([assets, lifted]) gives the asset with its roles and its view;
// `bun ../../packages/components/cli.ts show <asset> --lib assets --lib <build folder>/lifted` prints it, every number with its limits and source.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { quatMul, type Quat } from "../shared/math.ts";
import type { Manifest } from "../shared/manifest.ts";
import { GLTF_UP, type Spec } from "./assemble.ts";
import { evalExpr } from "./expr.ts";
import type { OutNode } from "./glb.ts";
import { CLASSES, type ParamTable } from "./params.ts";
import { ROOT } from "../tools/timeline.ts";

/** TOML for generated files: keys quoted when they need it, tables inline. */
const key = (k: string) => (/^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k));
const toml = (x: unknown): string => Array.isArray(x) ? `[${x.map(toml).join(", ")}]`
  : x && typeof x === "object" ? `{ ${Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => `${key(k)} = ${toml(v)}`).join(", ")} }` : JSON.stringify(x);
const table = (name: string, fields: Record<string, unknown>) => [`[${name}]`, ...Object.entries(fields).filter(([, v]) => v !== undefined).map(([k, v]) => `${key(k)} = ${toml(v)}`)];
/** Nanometres and ten digits of a turn: well inside the micrometre the frames are checked to (the manifest rounds to 1e-6). */
const r9 = (v: number) => Math.round(v * 1e9) / 1e9 || 0, r10 = (v: number) => Math.round(v * 1e10) / 1e10 || 0;
/** A ball joint's position, [roll, pitch, yaw], as three properties. */
export const BALL = ["roll", "pitch", "yaw"];

export interface LiftInput { asset: string; outDir: string; paramsDir: string; specDir: string; srcDir: string; glbPath: string; spec: Spec; params: ParamTable; root: OutNode; manifest: Manifest }

/** Writes the lifted view. */
export function lift(x: LiftInput): void {
  const at = (p: string) => relative(ROOT, p).replaceAll("\\", "/"), rootDir = join(x.outDir, "lifted"), dir = join(rootDir, x.asset);
  const head = (from: string) => `# Lifted at build from ${from} by generator/lift.ts. Generated; do not edit.`;
  rmSync(rootDir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });

  // one file per parameter file, in load order; a key stated by an earlier file is replaced by the later one
  const files = [...new Set(x.params.statements.map((s) => s.source))];
  if (files.includes("build.toml")) throw new Error(`${x.asset}: a parameter file named build.toml would meet the lifted build.toml`);
  for (const file of files) {
    const props: string[] = [], tier: Record<string, unknown> = {}, basis: Record<string, unknown> = {};
    for (const { key: k, given: g, replaces } of x.params.statements.filter((s) => s.source === file)) {
      props.push(`${key(k)} = ${toml({ value: g.value, unit: g.unit, range: g.range, class: g.class, evidence: g.evidence, label: g.label, replaces })}`);
      tier[k] = g.tier;
      if (g.basis !== undefined) basis[k] = g.basis;
    }
    writeFileSync(join(dir, file), [head(at(join(x.paramsDir, file))), "",
      ...table("origin", { made: "generated", evidence: at(join(x.paramsDir, file)) }), "",
      "[properties]", ...props, "",
      ...table("carried.synergon", { tier, ...(Object.keys(basis).length ? { basis } : {}) }), ""].join("\n"));
  }

  // the build: frames from the node tree as built (the root without its glTF turn), joints and ports from the manifest
  const m = x.manifest, labels = new Map([...m.components, ...m.surfaces, ...m.datums].map((c) => [c.id, c.label]));
  const out = [head(`${basename(x.glbPath)} and its manifest`),
    "# Frames are stored as built, at every joint's neutral. A joint moved to a value v sets its frame to",
    "# stored * motion(neutral)^-1 * motion(v) (shared/pose.ts poseFromRest). Prismatic: a slide along axis by v; revolute: a turn",
    "# about axis by v; for these two that is motion(v - neutral). Ball: v = [roll, pitch, yaw], motion(v) = Rz(yaw) * Ry(pitch) *",
    "# Rx(roll), roll about x first, then pitch about y, then yaw about z, the fixed axes of the mount frame; not motion(v - neutral).",
    "# Each joint property's class is the weakest of the parameter records its neutral and limits read (assumed if none).", "",
    `label = ${toml(m.title)}`, "",
    ...table("origin", { made: "generated", evidence: `Built from ${at(x.specDir)} and the parameter records.` }), "", "[properties]"];
  for (const j of m.joints) {
    const s = x.spec.joints[j.id]!, read = new Set<string>();
    for (const e of [s.lower, s.upper, s.neutral].flat()) if (e !== undefined) evalExpr(e, (k) => (read.add(k), x.params.get(k).value));
    const worst = Math.max(-1, ...[...read].map((k) => CLASSES.indexOf(x.params.get(k).class))), cls = worst < 0 ? "assumed" : CLASSES[worst];
    const evidence = `${at(x.specDir)}/rig.toml [joints.${j.id}]: neutral and limits as built${read.size ? ` from ${[...read].join(", ")}` : ""}; the joint is ${j.evidence}${j.signal ? `; signal ${j.signal}` : ""}`;
    const n = [j.neutral].flat(), names = j.type === "ball" ? BALL.map((b) => `${j.id}.${b}`) : [j.id];
    names.forEach((p, i) => out.push(`${key(p)} = ${toml({ value: n[i], unit: j.unit, allowed: j.type === "ball" ? [r10(n[i]! + j.lower), r10(n[i]! + j.upper)] : [j.lower, j.upper], class: cls, evidence })}`));
  }
  const joints = new Map(m.joints.map((j) => [j.id, j])), unturn: Quat = [-GLTF_UP[0], -GLTF_UP[1], -GLTF_UP[2], GLTF_UP[3]];
  const walk = (n: OutNode, parent: string | undefined) => {
    const rot = parent ? n.rotation : quatMul(unturn, n.rotation), j = joints.get(n.name);
    out.push("", ...table(`frames.${key(n.name)}`, {
      parent, pos: n.translation.map(r9), rot: rot.every((v, i) => r10(v) === (i === 3 ? 1 : 0)) ? undefined : rot.map(r10), label: labels.get(n.name),
      // a joint whose range is only assumed says so: offered while locked, set on purpose (the package's offers.ts)
      joint: j && { type: j.type, axis: j.axis ?? undefined, use: j.kind, locked: j.locked, assumed: j.evidence === "assumed" ? true : undefined, position: j.type === "ball" ? BALL.map((b) => `${j.id}.${b}`) : j.id },
    }));
    for (const c of n.children) walk(c, n.name);
  };
  walk(x.root, undefined);
  for (const d of m.datums) {
    if (!d.port) continue;
    const { class: kind, dir: way, count, wiring } = d.port, spec = x.spec.nodes[d.id]?.port, values = { load: spec?.load, rating: spec?.rating };
    out.push("", ...table(`ports.${key(d.id)}`, { kind, dir: way, count, frame: d.id, values: Object.values(values).some((v) => v) ? values : undefined }));
    if (wiring !== undefined) out.push(`carried.synergon = ${toml({ wiring })}`);
  }
  out.push("", ...table("shape.model", {
    purpose: "display", how: "generated", file: basename(x.glbPath), checksum: `sha256:${m.glb.sha256}`,
    generator: { name: "synergon generator", recipe: [at(x.specDir), at(x.paramsDir), at(x.srcDir)] },
  }), "");
  writeFileSync(join(dir, "build.toml"), out.join("\n"));
}
