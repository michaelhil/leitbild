// The sea file of a country: what open sources say about its water, in one form, made by one script and read by this reader.
// NOT FOR NAVIGATION. It is made once from data of a stated day and never updated; no notice to mariners reaches it.
//
// An edition is a folder of three files:
//   edition.json   plain JSON: when it was made, `trial`, `form`, the notice, the sources with their licences and credit lines, and the
//                  bytes and SHA-256 of the two files below. The only file with a time in it.
//   sea.rows       one JSON, squeezed (deflate-raw): what is few or long and is read whole (Rows below), and where each cell lies in sea.cells.
//   sea.cells      the cells one after another, each a JSON squeezed by itself: what is many and is read where a vessel is (Cell below).
// The same sources give the same bytes of sea.rows and sea.cells.
//
// Positions are longitude and latitude (ETRS89, which is WGS 84 to within a metre) in whole steps of a ten-millionth of a degree: `At`.
// They are the sources' own points, rounded once; none is dropped and none added. An edge is straight in longitude and latitude.
// Depths are metres below chart zero (sjøkartnull), heights of lights metres as the source gives them, ranges nautical miles, bearings
// degrees true, clockwise from north.
//
// A cell is 0.1° by 0.1° (CELL steps), `i` counted east from 180° W and `j` north from 90° S, so neither is ever negative; a point on a
// side belongs to the cell east and north of it. Its areas are lists of rings, read even-odd: a point is in the area when it lies inside
// an odd number of them. A ring that reaches past its cell was cut there: every edge that touches the cell kept both its true ends, the
// rest is led along the cell's sides. So whatever is asked inside a cell is answered as from the whole area; whoever draws outlines
// leaves out edges that lie on a cell's side.
//
// What the kinds mean, and what they do not:
//   land        the chart's land, inside its coast line (as a rule mean high water). It answers "may a vessel float here" and nothing
//               else: it is no second shore for a land map.
//   dries       the chart's drying area: from the coast line down to 0.5 m below chart zero. It dries, or has under 0.5 m at chart zero.
//   depth       the chart's depth areas by band [least, most]. `least` is a floor for the whole area, not the depth at a point: bands are
//               as wide as 0.5 to 100 m. The soundings are not in the file.
//   unsurveyed  the chart's own word; never deep.
//   danger      a danger area (foul ground, obstruction) without a depth.
//   fairway     inside the area the fairway regulation covers. The numbered fairways are the lines in Rows.
//   quality     the survey's zone of confidence (the chart's CATZOC: A1, A2, B, C, D, U). Positions in the depth data are good to
//               5 m at best and 500 m at worst; the step of the lattice says nothing about that.
//   shoals      the chart's "grunne": rocks awash, rocks that cover and uncover, underwater rocks and shoal depths in one class, with the
//               depth the source gives. Many are deep and no danger to anything.
//   islets      the chart's "skjær": land too small to draw as an area. Never water.
export const FORM = 1;
/** Steps a degree. */ export const UNIT = 1e7;
/** Steps a cell's side: 0.1°. */ export const CELL = 1e6;
/** Longitude and latitude in steps. */ export type At = readonly [lon: number, lat: number];
/** A line or a ring: lon, lat, lon, lat, … in steps. A ring is not closed: its last point joins its first. */ export type Run = number[];

export interface Source { name: string; publisher: string; /** The catalogue page. */ page: string; licence: string; licenceLink: string; /** The line to show wherever anything of it is shown. */ credit: string; /** The day the data is of, or the day it was fetched where the source is a live service. */ day: string; /** What the making changed. */ changed: string; /** SHA-256 of the download's record. */ record: string }
export interface Edition { made: string; /** Not yet passed its checks: never uploaded. */ trial: boolean; form: number; /** To be shown, always in view, on every picture made of this file. */ notice: { no: string; en: string }; licence: string; sources: Source[]; files: Record<string, { bytes: number; sha256: string }> }

/** Three shapes of row. `words` are fields of the source kept as it writes them. */
export interface Row { name?: string; words?: Record<string, string | number> }
export interface Point extends Row { at: At }
export interface Line extends Row { lines: Run[] }
export interface Area extends Row { rings: Run[] }

export type Colour = "white" | "red" | "green" | "yellow" | "black" | "orange" | "blue";
/** A light as the list of lights gives it. `says`: its character ("Iso WRG 6s"). `height`: metres, as the source gives it. `range`: nautical
 * miles by colour. `sectors`: [colour, from, to] in the light list's way: bearings OF THE LIGHT AS SEEN FROM THE SHIP, degrees true, the
 * sector running clockwise from `from` to `to`. Where no sector covers a bearing the light is dark there; a light without sectors shows
 * `colour` all round. */
export interface Light { says: string; type?: string; colour?: Colour; height?: number; range?: Partial<Record<"white" | "red" | "green" | "yellow", number>>; /** A directional light's bearing. */ direction?: number; sectors?: [colour: "white" | "red" | "green", from: number, to: number][] }
/** A mark or a light. `set`: which of the register's four lists it stands in; a floating one swings round its anchor. `kind`: the
 * publisher's own class where it gives one (LA lantern, FL light, FS lighthouse, LB light buoy, HIB and IB floodlit marks,
 * SG perch, VA cairn, BK beacon, ST spar or buoy). `role`: what it tells a vessel; the direction of buoyage that port and starboard
 * hang on is in no source. `pointer`: where a perch's arm points, degrees true. */
export interface Mark extends Point { nr?: string; place?: string; set: "light" | "floodlit" | "fixed" | "floating"; kind?: string; role?: "port" | "starboard" | "north" | "east" | "south" | "west" | "isolated danger" | "special" | "safe water" | "other"; shape?: string; colours?: Colour[]; top?: string; pointer?: number; reflector?: Colour; radar?: true; light?: Light }
export interface Fairway extends Line { nr: number; kind: "main" | "side" }
/** A lane of a traffic separation scheme. `flow` is DERIVED, not the source's: the lane's border with the separation zone (or with the
 * opposite lane), directed the way traffic runs, which keeps the separation to port. Absent where the lane touches neither. */
export interface Lane extends Area { scheme: string; flow?: Run[] }
export interface Scheme extends Area { scheme: string }
export interface Ruled extends Area { /** The section of the regulation the source names. */ rule?: string }
/** A reference route of the coastal administration: valid between two days, laid for a ship of a stated size. No call reads it. */
export interface Route extends Line { nr: string; from?: string; to?: string; limits?: string }
export interface Quay extends Point { id: number; state?: string; ramps?: number; /** The stop register's id: the key to a timetable, which is not in the file. */ stop?: string; rings?: Run[] }
export interface Ramp extends Point { id: number; quay: number; state?: string; stop?: string; /** The quay its ferry sails to, as the source words it. */ to?: string }
export interface Link extends Line { id: number; nr?: number; kind?: string; season?: string; quays: number[] }

/** A grid of levels over chart zero in centimetres, as the mapping authority publishes it: a value at every `dLon` east of `west` and
 * every `dLat` south of `north` (steps), where it has one. `rows`: [down, across of the first value, value, value, …]. */
export interface Levels { west: number; north: number; dLon: number; dLat: number; rows: number[][] }
/** What the file counts of itself: rows in, stored and left out per source table; values the making could not read; what no source says. */
export interface Says { in: Record<string, number>; stored: Record<string, number>; leftOut: Record<string, number | string>; notRead: [field: string, value: string, times: number][]; notes: Record<string, number | string> }

export interface Rows {
  says: Says;
  marks: Mark[]; racons: Point[]; leading: Line[]; pilot: Point[];
  fairways: Fairway[]; recommended: Line[]; routes: Route[];
  lanes: Lane[]; separations: Scheme[]; precaution: Area[]; service: Ruled[]; twoWay: Ruled[]; anchorages: Area[];
  quays: Quay[]; ramps: Ramp[]; links: Link[];
  /** The land's zero (NN2000) over chart zero, and mean sea level (1996 to 2014) over chart zero. */ nn2000: Levels; mean: Levels;
}
export interface Cell {
  key: number;
  land: Run[]; dries: Run[]; depth: { least: number; most: number; rings: Run[] }[]; unsurveyed: Run[]; danger: Run[]; fairway: Run[]; quality: { zone: string; rings: Run[] }[];
  shoals: { at: At; depth: number }[]; islets: { at: At }[];
}
export const AREAS = ["land", "dries", "unsurveyed", "danger", "fairway"] as const;
export const LISTS = ["marks", "racons", "leading", "pilot", "fairways", "recommended", "routes", "lanes", "separations", "precaution", "service", "twoWay", "anchorages", "quays", "ramps", "links"] as const;

/** A cell's number from its column and row, and back. */
export const keyOf = (i: number, j: number) => j * 3600 + i;
export const cellAt = (at: At) => keyOf(Math.floor(at[0] / CELL) + 1800, Math.floor(at[1] / CELL) + 900);
/** The south-west corner of a cell, in steps. */
export const cornerOf = (key: number): At => [(key % 3600 - 1800) * CELL, (Math.floor(key / 3600) - 900) * CELL];
/** The cells a box reaches (west, south, east, north in steps), from the south-west. */
export function cellsOf(w: number, s: number, e: number, n: number): number[] { const l: number[] = []; for (let j = Math.floor(s / CELL); j <= Math.floor(n / CELL); j++) for (let i = Math.floor(w / CELL); i <= Math.floor(e / CELL); i++) l.push(keyOf(i + 1800, j + 900)); return l; }
/** An empty cell: where the file says nothing. */
export const noCell = (key: number): Cell => ({ key, land: [], dries: [], depth: [], unsurveyed: [], danger: [], fairway: [], quality: [], shoals: [], islets: [] });
