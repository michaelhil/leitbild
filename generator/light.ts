// A lighter version of an asset for far away, from the same parameters, spec and generators: never a second model. The spec's [light] names the groups it
// builds (the others' parts stay as empty frames, with their joints), the materials it puts in place of others and its limit of triangles; params/light.toml gives other numbers for records that say only how
// finely something is drawn (`fine = true` on the record), each written alone, in the record's own unit. What it changes nothing about, sizes and places,
// tools/check.ts holds against the full model part by part.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Spec } from "./assemble.ts";
import { withValue, type ParamTable, type ParamValue } from "./params.ts";

export const LIGHT_FILE = "light.toml";

/** The parts left out: those of the groups the light version does not build. */
export function leftOut(spec: Spec): Set<string> {
  const builds = new Set(spec.light?.groups ?? spec.groups), groupOf = (id: string) => spec.nodes[id]!.group ?? (id.startsWith("S_") ? spec.nodes[spec.nodes[id]!.parent!]?.group : undefined);
  return new Set(Object.keys(spec.nodes).filter((id) => { const g = groupOf(id); return g !== undefined && !builds.has(g); }));
}

/** The spec of the light version, built with assemble's `only` = [light] groups: every frame and joint as in the full model, so that it moves by the same
 *  signals and what follows a joint whose part is left out still follows it; no reference frames, and nothing that is only measured on the full model. */
export function lightSpec(spec: Spec): Spec {
  const { whole: _w, ways: _y, openings: _o, work: _k, light: _t, ...rest } = spec;
  return { ...rest, nodes: Object.fromEntries(Object.entries(spec.nodes).filter(([id]) => !id.startsWith("D_"))) };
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
