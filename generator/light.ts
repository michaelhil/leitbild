// A lighter version of an asset for far away, from the same parameters, spec and generators: never a second model. The spec's [light] names the parts it
// leaves out, the materials it puts in place of others and its limit of triangles; params/light.toml gives other numbers for records that say only how
// finely something is drawn (`fine = true` on the record), each written alone, in the record's own unit. What it changes nothing about, sizes and places,
// tools/check.ts holds against the full model part by part.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Spec } from "./assemble.ts";
import { withValue, type ParamTable, type ParamValue } from "./params.ts";

export const LIGHT_FILE = "light.toml";

/** The parts left out, with everything that hangs on them. */
export function leftOut(spec: Spec): Set<string> {
  const out = new Set(spec.light?.left_out ?? []);
  for (let more = true; more; ) { more = false; for (const [id, n] of Object.entries(spec.nodes)) if (n.parent && out.has(n.parent) && !out.has(id)) { out.add(id); more = true; } }
  return out;
}

/** The spec of the light version: the parts that stay, and the joints of those; nothing that is only measured on the full model. A joint
 *  that follows one left out loses that and is set by itself; one that follows a joint that stays keeps it. */
export function lightSpec(spec: Spec): Spec {
  const out = leftOut(spec), nodes = Object.fromEntries(Object.entries(spec.nodes).filter(([id]) => !out.has(id) && !id.startsWith("D_"))), kept = new Set(Object.values(nodes).flatMap((n) => n.joints ?? []));
  const { loops: _l, whole: _w, ways: _y, openings: _o, work: _k, light: _t, ...rest } = spec;
  return { ...rest, nodes, joints: Object.fromEntries(Object.entries(spec.joints).filter(([id]) => kept.has(id)).map(([id, { follows, ...j }]) => [id, follows && kept.has(follows.joint) ? { ...j, follows } : j])), motion: {} };
}

/** The parameters of the light version. Throws one error with everything that light.toml may not say. */
export function lightParams(params: ParamTable, paramsDir: string): ParamTable {
  const path = join(paramsDir, LIGHT_FILE), errors: string[] = [], given = new Map<string, ParamValue>();
  if (!existsSync(path)) throw new Error(`${LIGHT_FILE}: the spec has a [light], but the file is not in ${paramsDir}`);
  const walk = (node: object, prefix: string) => { for (const [k, v] of Object.entries(node)) { const key = prefix + k; if (v && typeof v === "object" && !Array.isArray(v)) walk(v, key + "."); else given.set(key, v as ParamValue); } };
  walk(Bun.TOML.parse(readFileSync(path, "utf8")), "");
  const out = params.copy();
  for (const [key, value] of given) {
    const r = params.records.get(key);
    if (!r) errors.push(`'${key}' is not a parameter of this asset`);
    else if (!r.fine) errors.push(`'${key}' is a size or a place (its record in ${r.source} has no \`fine = true\`); the light version may change only how finely something is drawn`);
    else if (Array.isArray(value) !== Array.isArray(r.given)) errors.push(`'${key}' is ${Array.isArray(r.given) ? "a list" : "one number"} in ${r.source}`);
    else out.records.set(key, withValue(r, value, LIGHT_FILE));
  }
  if (errors.length) throw new Error(`${LIGHT_FILE} invalid (${errors.length}):\n  ` + errors.join("\n  "));
  return out;
}
