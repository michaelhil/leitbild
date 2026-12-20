// Which house stands on an outline: the region (county, height, salt water), the age band of the building register, the setting and the
// footprint draw a type from houses.toml. One rule for the whole country; no place names; every chance comes from a position.
import KIT from "./houses.toml"; /** 0..1 from a position in national metres, to the decimetre, and a salt (the house table's own chance). */ export const hash = (e: number, n: number, k = 0) => { let h = Math.imul(Math.round(e * 10) | 0, 73856093) ^ Math.imul(Math.round(n * 10) | 0, 19349663) ^ Math.imul(k + 1, 83492791); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
export type Weights = Record<string, number>; export type Colours = [string, number][];
export interface HouseType { floors: number; knee: number; pitch: [number, number]; flat?: number; hip: number; half: number; out: [number, number]; boards: Weights; window: [number, number]; gap: number; panes: "plain" | "two" | "cross" | "six"; casing: number; plinth: [number, number]; stone: number; ark: number; kvist?: number; balcony?: number; porch: Weights; chimneys: number; small: number; rafters?: number; roof: Weights; paint: "region" | Colours; old?: number; trim: "white" | "dark" | "contrast" | "mixed" | Colours }
/** The region of the place being built; set once the place is known. */
export const HERE = { region: "east" };
export const TYPES = KIT.types as unknown as Record<string, HouseType>, REGIONS = KIT.regions as unknown as Record<string, { walls: Colours; old: Colours; cover: Weights; tiles: Colours; silo?: number }>, COVERS = KIT.covers as unknown as Record<string, Colours>;
/** A region's own row of a table, or that of the region it is like. */
export const rowOf = <T>(t: Record<string, T>, region: string): T => (t[region] ?? t[(KIT.like as any)[region]] ?? t.any ?? t.east)!;
const pickBy = (w: Weights, r: number) => { const l = Object.entries(w).filter((e) => e[1] > 0); let t = r * l.reduce((s, e) => s + e[1], 0); for (const [k, v] of l) if ((t -= v) <= 0) return k; return l.at(-1)?.[0]; };
/** The region of a spot: its municipality and its own height above the sea. Nothing is read at a distance, so two squares that see a house agree on it. `e`, `n`: national metres. */
export function regionOf(municipality: number, height = 0, e = 0, n = 0): string {
  const m = String(municipality).padStart(4, "0"), base = ((KIT.towns as any)[m] ?? (KIT.counties as any)[m.slice(0, 2)] ?? "east") as string, edge = (KIT.inland as any)[base] as number | undefined; if (!edge) return base;
  const at = estate(e, n); return height + (hash(at[0], at[1], 207) - .5) * 2 * KIT.inland.line > edge ? "inland" : base;
}
const off = (v: number, [a, b]: [number, number]) => v < a ? (a - v) / a : v > b ? (v - b) / b : 0;
/** The estate a spot belongs to: the nearest of scattered points, one a cell; houses of one estate were built together. */
export function estate(e: number, n: number): [number, number] { const s = KIT.estate.size, i = Math.floor(e / s), j = Math.floor(n / s); let best = 1e9, at: [number, number] = [0, 0]; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p: [number, number] = [(i + a + hash((i + a) * 10, (j + b) * 10, 201)) * s, (j + b + hash((i + a) * 10, (j + b) * 10, 202)) * s], d = Math.hypot(p[0] - e, p[1] - n); if (d < best) { best = d; at = p; } } return at; }
export interface Told { region: string; band?: number; kind: string; area: number; long: number; /** storeys and roof form, where the map tells them */ levels?: number; flat?: boolean; e: number; n: number }
export function houseType(o: Told): string {
  const P = KIT.pick as any, band = o.band ?? 1, table: Weights = { ...(o.kind === "block" ? P.block[band >= 2 ? "late" : o.region] ?? P.block.any : rowOf(band === 0 ? P.old : band === 2 ? P.late : band === 3 ? P.new : o.kind === "farmhouse" ? P.farm : P.mid, o.region)) };
  for (const k of Object.keys(table)) { const T = TYPES[k]!; if (o.levels === 1 && T.floors > 1 || (o.levels ?? 0) >= 2 && T.floors < 2 && !T.knee) table[k]! *= .1; if (o.flat !== undefined && (T.flat ?? 0) > 0 !== o.flat) table[k]! *= .1; if (o.kind === "block") continue; const f = (KIT.fit as any)[k]; if (f) table[k]! *= Math.exp(-3 * off(o.area, f.area) - 3 * off(o.long, f.long)); }
  const at = estate(o.e, o.n), own = hash(o.e, o.n, 203) > KIT.estate.share; return pickBy(table, own ? hash(o.e, o.n, 204) : hash(at[0], at[1], 205 + band)) ?? "postwar";
}
/** Wall height over the ground, pitch and whether the roof is flat: what the place build stamps into the heights. */
export function bodyOf(type: string, e: number, n: number) { const T = TYPES[type]!, r = (k: number) => hash(e, n, k), plinth = T.plinth[0] + (T.plinth[1] - T.plinth[0]) * r(210); return { eave: plinth + T.floors * 2.7 + (T.knee ? T.knee + .05 : .15), pitch: T.pitch[0] + (T.pitch[1] - T.pitch[0]) * r(211), flat: r(212) < (T.flat ?? 0), plinth }; }
