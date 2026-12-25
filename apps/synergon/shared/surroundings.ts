// What a model draws round a thing for its own page only. Not in manifest.ts: every model is built from that file, and a change of it makes all of
// them new editions for visitors (tools/live-models.ts).
import type { Box, Manifest } from "./manifest.ts";

/** What a thing is drawn standing in or on, for its own page: a node tagged "surroundings" and what hangs under it. No part of the thing. */
export function surroundings(m: Pick<Manifest, "components" | "surfaces">): Set<string> {
  const by = new Map([...m.components, ...m.surfaces].map((x) => [x.id, x]));
  const around = (id: string | null): boolean => !!id && (!!by.get(id)?.tags?.includes("surroundings") || around(by.get(id)?.parent ?? null));
  return new Set([...by.keys()].filter(around));
}
/** What of a model a scene leaves out: its surroundings, without the parts its component says a scene shows (`shows`: "in-a-scene" of its
 *  [carried.synergon] table): what fills it, or is built round it wherever it stands. Said there and not by a tag, which would make the model a new edition. */
export function leftOut(m: Pick<Manifest, "components" | "surfaces">, shows: readonly string[] = []): Set<string> {
  const out = surroundings(m), by = new Map(m.components.map((x) => [x.id, x]));
  for (const id of shows) for (let k: string | null = id; k && out.delete(k); k = by.get(k)?.parent ?? null);
  return out;
}
/** How big a thing is drawn, without its surroundings. */
export function sizeOf(m: Pick<Manifest, "components" | "surfaces" | "totals">): Box {
  const nodes = [...m.components, ...m.surfaces], not = surroundings(m), kept = nodes.filter((x) => x.bbox && !not.has(x.id)).map((x) => x.bbox!);
  return kept.length === nodes.filter((x) => x.bbox).length || !kept.length ? m.totals.bbox : { min: [0, 1, 2].map((k) => Math.min(...kept.map((b) => b.min[k]!))), max: [0, 1, 2].map((k) => Math.max(...kept.map((b) => b.max[k]!))) };
}
