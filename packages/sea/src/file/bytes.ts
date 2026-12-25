// How the form of ./form.ts lies in bytes, both ways: the making script writes them, a reader takes them apart. A run is stored as steps: its first
// point from a corner, then every point from the one before; a cell's corner is its own south-west, the national rows' is 0, 0.
// Whatever is not as described is refused with a sentence: nothing is guessed, skipped or read "as well as it goes".
import { AREAS, LISTS, cornerOf, type At, type Cell, type Rows, type Run } from "./form.ts";

const through = (b: Uint8Array, how: CompressionStream | DecompressionStream) => new Response(new Blob([b as unknown as ArrayBuffer]).stream().pipeThrough(how as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer().then((a) => new Uint8Array(a));
export const squeeze = (text: string) => through(new TextEncoder().encode(text), new CompressionStream("deflate-raw"));
export const unsqueeze = async (b: Uint8Array) => new TextDecoder("utf-8", { fatal: true }).decode(await through(b, new DecompressionStream("deflate-raw")));

const whole = (v: unknown, what: string): number => { if (typeof v !== "number" || !Number.isInteger(v)) throw new Error(`sea file: ${what} is no whole number`); return v; };
const list = (v: unknown, what: string): unknown[] => { if (!Array.isArray(v)) throw new Error(`sea file: ${what} is no list`); return v; };
const keys = (o: unknown, want: readonly string[], what: string): Record<string, unknown> => { if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error(`sea file: ${what} is no object`); const have = Object.keys(o); for (const k of have) if (!want.includes(k)) throw new Error(`sea file: ${what} has "${k}", which this reader does not know`); for (const k of want) if (!have.includes(k)) throw new Error(`sea file: ${what} lacks "${k}"`); return o as Record<string, unknown>; };
/** A run as steps from a corner, and back. */
export const steps = (r: Run, from: At): number[] => { const out: number[] = []; let x = from[0], y = from[1]; for (let k = 0; k < r.length; k += 2) { out.push(r[k]! - x, r[k + 1]! - y); x = r[k]!; y = r[k + 1]!; } return out; };
export const run = (s: unknown, from: At, what: string): Run => { const l = list(s, what); if (l.length % 2 || l.length < 2) throw new Error(`sea file: ${what} is no run of points`); const out: Run = []; let x = from[0], y = from[1]; for (let k = 0; k < l.length; k += 2) { x += whole(l[k], what); y += whole(l[k + 1], what); out.push(x, y); } return out; };
const runs = (l: unknown, from: At, what: string) => list(l, what).map((r) => run(r, from, what));

const CELL_KEYS = ["key", ...AREAS, "depth", "quality", "shoals", "islets"];
export function cellBytes(c: Cell): Promise<Uint8Array> {
  const o = cornerOf(c.key), many = (l: Run[]) => l.map((r) => steps(r, o));
  return squeeze(JSON.stringify({ key: c.key, land: many(c.land), dries: many(c.dries), unsurveyed: many(c.unsurveyed), danger: many(c.danger), fairway: many(c.fairway), depth: c.depth.map((d) => [d.least, d.most, ...many(d.rings)]), quality: c.quality.map((q) => [q.zone, ...many(q.rings)]),
    shoals: c.shoals.flatMap((s) => [s.at[0] - o[0], s.at[1] - o[1], s.depth]), islets: c.islets.flatMap((s) => [s.at[0] - o[0], s.at[1] - o[1]]) }));
}
export async function cellOf(b: Uint8Array, key: number): Promise<Cell> {
  const what = `cell ${key}`, c = keys(JSON.parse(await unsqueeze(b)), CELL_KEYS, what); if (c.key !== key) throw new Error(`sea file: cell ${key} holds cell ${String(c.key)}`); const o = cornerOf(key);
  const shoals = list(c.shoals, what + " shoals"), islets = list(c.islets, what + " islets"); if (shoals.length % 3 || islets.length % 2) throw new Error(`sea file: ${what} has points cut short`);
  return { key, land: runs(c.land, o, what), dries: runs(c.dries, o, what), unsurveyed: runs(c.unsurveyed, o, what), danger: runs(c.danger, o, what), fairway: runs(c.fairway, o, what),
    depth: list(c.depth, what + " depth").map((d) => { const [least, most, ...r] = list(d, what + " depth"); if (typeof least !== "number" || typeof most !== "number") throw new Error(`sea file: ${what} has a depth area without its band`); return { least, most, rings: runs(r, o, what) }; }),
    quality: list(c.quality, what + " quality").map((q) => { const [zone, ...r] = list(q, what + " quality"); if (typeof zone !== "string") throw new Error(`sea file: ${what} has a quality zone without its name`); return { zone, rings: runs(r, o, what) }; }),
    shoals: Array.from({ length: shoals.length / 3 }, (_, k) => { const depth = shoals[k * 3 + 2]; if (typeof depth !== "number") throw new Error(`sea file: ${what} has a shoal without a depth`); return { at: [o[0] + whole(shoals[k * 3], what), o[1] + whole(shoals[k * 3 + 1], what)] as const, depth }; }),
    islets: Array.from({ length: islets.length / 2 }, (_, k) => ({ at: [o[0] + whole(islets[k * 2], what), o[1] + whole(islets[k * 2 + 1], what)] as const })) };
}

const RUNS = ["lines", "rings", "flow"], ZERO: At = [0, 0];
/** The national rows and the list of cells ([key, bytes] in the order they lie in sea.cells) as the text of sea.rows: a row a line, so
 * that two editions can be compared by eye. */
export function rowsText(rows: Rows, cells: readonly (readonly [key: number, bytes: number])[]): string {
  const row = (r: object) => JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, RUNS.includes(k) ? (v as Run[]).map((l) => steps(l, ZERO)) : v]))), lines = (l: readonly string[]) => l.length ? "[\n" + l.join(",\n") + "\n]" : "[]";
  return `{"says": ${JSON.stringify(rows.says)},\n${LISTS.map((name) => `"${name}": ${lines(rows[name].map(row))}`).join(",\n")},\n"nn2000": ${JSON.stringify(rows.nn2000)},\n"mean": ${JSON.stringify(rows.mean)},\n"cells": ${lines(cells.map((c) => `${c[0]},${c[1]}`)).replace(/\n\]$/, "\n]")}}\n`;
}
/** The other way. Every row is taken as the form says; a list the form does not name, or one it names that is missing, is refused. */
export function rowsOf(text: string): { rows: Rows; cells: Map<number, [from: number, to: number]>; bytes: number } {
  const o = keys(JSON.parse(text), ["says", ...LISTS, "nn2000", "mean", "cells"], "sea.rows"), out: Record<string, unknown> = { says: o.says, nn2000: o.nn2000, mean: o.mean };
  for (const name of LISTS) out[name] = list(o[name], name).map((r, k) => { if (!r || typeof r !== "object") throw new Error(`sea file: ${name}[${k}] is no row`); const row: Record<string, unknown> = { ...(r as object) }; for (const f of RUNS) if (f in row) row[f] = runs(row[f], ZERO, `${name}[${k}].${f}`); if ("at" in row) { const at = list(row.at, `${name}[${k}].at`); row.at = [whole(at[0], `${name}[${k}].at`), whole(at[1], `${name}[${k}].at`)]; } return row; });
  for (const g of ["nn2000", "mean"] as const) { const l = keys(o[g], ["west", "north", "dLon", "dLat", "rows"], g); for (const r of list(l.rows, g)) for (const v of list(r, g)) whole(v, g); }
  const flat = list(o.cells, "cells"), cells = new Map<number, [number, number]>(); if (flat.length % 2) throw new Error("sea file: the list of cells is cut short"); let at = 0;
  for (let k = 0; k < flat.length; k += 2) { const key = whole(flat[k], "a cell's number"), n = whole(flat[k + 1], "a cell's bytes"); if (n <= 0 || cells.has(key)) throw new Error(`sea file: cell ${key} is listed twice or empty`); cells.set(key, [at, at + n]); at += n; }
  return { rows: out as unknown as Rows, cells, bytes: at };
}
