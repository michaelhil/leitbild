// Reads an edition of the sea file (./form.ts). Pure functions over plain data: whoever reads keeps what it has read, and lets go of it.
// NOT FOR NAVIGATION: `sea.edition.notice` is to be shown, always in view, on every picture made of this data, with the sources' credit lines.
import { CELL, FORM, UNIT, cellAt, noCell, type Area, type At, type Cell, type Edition, type Lane, type Levels, type Mark, type Rows, type Ruled, type Scheme } from "./form.ts";
import { along, bearing, boxOf, inArc, inside } from "./measure.ts";
import { rowsOf, unpackCell, unsqueeze } from "./pack.ts";

/** Hands out a file of the edition, or the bytes `from` up to `to` of it: exactly those, or it throws. Retrying is the caller's. */
export type Read = (file: string, from?: number, to?: number) => Promise<Uint8Array>;
export interface Sea extends Rows { edition: Edition; /** Where each cell lies in sea.cells. */ cells: Map<number, [from: number, to: number]>; /** The boxes of the national areas, for a quick no. */ boxes: Map<Area, [number, number, number, number]> }

const EDITION = ["made", "trial", "form", "notice", "licence", "sources", "files"], SOURCE = ["name", "publisher", "page", "licence", "licenceLink", "credit", "day", "changed", "record"];
const hex = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b as unknown as ArrayBuffer))].map((v) => v.toString(16).padStart(2, "0")).join("");
/** Opens an edition: reads edition.json and sea.rows whole, and refuses what is not this form, is short, or is not the file the edition names. */
export async function openSea(read: Read): Promise<Sea> {
  const edition = JSON.parse(new TextDecoder().decode(await read("edition.json"))) as Edition;
  if (!edition || typeof edition !== "object") throw new Error("sea file: edition.json is no object"); if (edition.form !== FORM) throw new Error(`sea file: an edition of form ${String(edition.form)}, this reader reads ${FORM}`);
  for (const k of Object.keys(edition)) if (!EDITION.includes(k)) throw new Error(`sea file: edition.json has "${k}", which this reader does not know`); for (const k of EDITION) if (!(k in edition)) throw new Error(`sea file: edition.json lacks "${k}"`);
  if (typeof edition.notice?.no !== "string" || typeof edition.notice.en !== "string" || !edition.notice.en) throw new Error("sea file: the edition has no notice to show");
  if (!Array.isArray(edition.sources) || !edition.sources.length) throw new Error("sea file: the edition names no sources"); for (const s of edition.sources) for (const k of SOURCE) if (typeof (s as unknown as Record<string, unknown>)[k] !== "string") throw new Error(`sea file: a source lacks "${k}"`);
  const named = edition.files?.["sea.rows"], other = edition.files?.["sea.cells"]; if (!named || !other) throw new Error("sea file: the edition does not name sea.rows and sea.cells");
  const packed = await read("sea.rows"); if (packed.length !== named.bytes) throw new Error(`sea file: sea.rows has ${packed.length} bytes, the edition says ${named.bytes}`); if (await hex(packed) !== named.sha256) throw new Error("sea file: sea.rows is not the file the edition names");
  const { rows, cells, bytes } = rowsOf(await unsqueeze(packed)); if (bytes !== other.bytes) throw new Error(`sea file: the cells take ${bytes} bytes, the edition says sea.cells has ${other.bytes}`);
  const sea: Sea = { ...rows, edition, cells, boxes: new Map() }, have = new Set(sea.quays.map((q) => q.id));
  for (const name of ["lanes", "separations", "precaution", "service", "twoWay", "anchorages"] as const) for (const a of sea[name]) sea.boxes.set(a, boxOf(a.rings));
  for (const r of sea.ramps) if (!have.has(r.quay)) throw new Error(`sea file: ramp ${r.id} names quay ${r.quay}, which is not there`); for (const l of sea.links) for (const q of l.quays) if (!have.has(q)) throw new Error(`sea file: link ${l.id} names quay ${q}, which is not there`);
  return sea;
}
/** A cell by its number (cellAt, cellsOf). Where the file has none (open sea beyond the chart, another country, deep inland), an empty
 * one: the file says nothing there. */
export async function loadCell(read: Read, sea: Sea, key: number): Promise<Cell> {
  const at = sea.cells.get(key); if (!at) return noCell(key); const b = await read("sea.cells", at[0], at[1]); if (b.length !== at[1] - at[0]) throw new Error(`sea file: cell ${key} came as ${b.length} bytes of ${at[1] - at[0]}`); return unpackCell(b, key);
}

/** What the file says at a position. `is`: land; dries (or under 0.5 m at chart zero); water, with the chart's depth band; unsurveyed;
 * or unknown, where the file says nothing: never to be taken for water. `depth.least` is a floor for a whole area, not the depth here.
 * An islet (`cell.islets`) is land too small for an area: ask `near` for those. */
export interface Under { is: "land" | "dries" | "water" | "unsurveyed" | "unknown"; depth?: { least: number; most: number }; /** In a danger area (foul ground, an obstruction). */ danger?: true; /** Inside the area the fairway regulation covers. */ fairway?: true; /** The survey's zone of confidence here. */ quality?: string;
  lanes: Lane[]; separations: Scheme[]; precaution: Area[]; service: Ruled[]; twoWay: Ruled[]; anchorages: Area[] }
export function under(sea: Sea, cell: Cell, at: At): Under {
  if (!Number.isInteger(at[0]) || !Number.isInteger(at[1])) throw new Error("sea file: a position is in whole steps"); if (cellAt(at) !== cell.key) throw new Error(`sea file: the position lies in cell ${cellAt(at)}, asked of cell ${cell.key}`);
  const within = <T extends Area>(l: T[]) => l.filter((a) => { const b = sea.boxes.get(a)!; return at[0] >= b[0] && at[0] <= b[2] && at[1] >= b[1] && at[1] <= b[3] && inside(a.rings, at); });
  const u: Under = { is: "unknown", lanes: within(sea.lanes), separations: within(sea.separations), precaution: within(sea.precaution), service: within(sea.service), twoWay: within(sea.twoWay), anchorages: within(sea.anchorages) };
  if (inside(cell.land, at)) u.is = "land"; else if (inside(cell.dries, at)) u.is = "dries"; else { const d = cell.depth.find((d) => inside(d.rings, at)); if (d) { u.is = "water"; u.depth = { least: d.least, most: d.most }; } else if (inside(cell.unsurveyed, at)) u.is = "unsurveyed"; }
  if (inside(cell.danger, at)) u.danger = true; if (inside(cell.fairway, at)) u.fairway = true; const q = cell.quality.find((q) => inside(q.rings, at)); if (q) u.quality = q.zone; return u;
}

const levelAt = (g: Levels, at: At): number | undefined => { const down = Math.round((g.north - at[1]) / g.dLat), across = Math.round((at[0] - g.west) / g.dLon); let lo = 0, hi = g.rows.length - 1;
  while (lo <= hi) { const mid = (lo + hi) >> 1, r = g.rows[mid]!, d = r[0]! - down || (across < r[1]! ? 1 : across >= r[1]! + r.length - 2 ? -1 : 0); if (d === 0) return r[2 + across - r[1]!]! / 100; if (d > 0) hi = mid - 1; else lo = mid + 1; } return undefined; };
/** The levels at a position, metres over chart zero, from the grid's nearest value: `nn2000`, the land map's zero, and `mean`, mean sea
 * level. Each absent where the grid has nothing. A depth `d` by the chart lies at the height −nn2000 − d on the land map; mean sea level
 * lies at mean − nn2000. */
export const levels = (sea: Sea, at: At): { nn2000?: number; mean?: number } => { const nn2000 = levelAt(sea.nn2000, at), mean = levelAt(sea.mean, at); return { ...(nn2000 === undefined ? {} : { nn2000 }), ...(mean === undefined ? {} : { mean }) }; };

/** What a light shows towards a position: the colour of the sector the position lies in, "dark" where it has sectors and none covers the
 * bearing, its own colour all round where it has no sectors, and undefined where the source gives it neither. Not whether it is in
 * sight: range, height and what stands between are the caller's. */
export function seen(mark: Mark, from: At): "white" | "red" | "green" | "yellow" | "black" | "orange" | "blue" | "dark" | undefined {
  const l = mark.light; if (!l) throw new Error("sea file: a mark without a light shows nothing"); if (!l.sectors?.length) return l.colour;
  const b = bearing(from, mark.at); return l.sectors.find((s) => inArc(b, s[1], s[2]))?.[0] ?? "dark";
}
/** The way traffic runs in a lane at a position: degrees true, from the lane's `flow` (derived by the making, see the form). Undefined
 * where the lane has none. */
export const flowAt = (lane: Lane, at: At): number | undefined => lane.flow ? along(lane.flow, at)?.bearing : undefined;

/** Degrees to steps, for whoever has a position as longitude and latitude. */
export const stepsOf = (lon: number, lat: number): At => [Math.round(lon * UNIT), Math.round(lat * UNIT)];
export { CELL };
