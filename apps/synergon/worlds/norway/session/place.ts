// Where a session says a component is, as this page places things. A look tells `at` in degrees on the earth and `turn` in degrees to the left of true
// north; the page lays everything on the national grid, in metres, and turns it from grid east. Nothing here decides where anything is.
import { national } from "../../../packages/ground/frame.ts";
import type { Data } from "./line.ts";

/** Metres on the national grid; `yaw` in radians from grid east, to the left. */
export interface Place { east: number; north: number; yaw: number }

/** Where one goes, with the words its mark says instead of the distance within so many metres of it, where its engine tells them. */
export interface Goes extends Place { within?: number; there?: string }
/** Letters on the mark at most. */ const LETTERS = 24;
export function goesIn(to: Data | undefined): Goes | undefined {
  const at = placeOf(to); if (!at) return undefined; const { within, there } = to as { within?: Data; there?: Data };
  return { ...at, ...(typeof within === "number" && within > 0 && typeof there === "string" && there ? { within, there: there.slice(0, LETTERS) } : {}) };
}
/** What the mark says to whoever is at `from`, instead of how far it is; nothing: the distance. */
export const saysAt = (from: Pick<Place, "east" | "north">, to: Goes | undefined): string | undefined => to?.within !== undefined && Math.hypot(to.east - from.east, to.north - from.north) <= to.within ? to.there : undefined;
/** A place as the page's mark takes it: where alone. */
export const flatOf = (p: Place | undefined): readonly [number, number] | undefined => p && [p.east, p.north];
/** Which way true north lies on the grid at a place, radians from grid east. */
export const northAt = (lon: number, lat: number): number => { const [e, n] = national(lon, lat), [e1, n1] = national(lon, lat + .001); return Math.atan2(n1 - n, e1 - e); };
/** `at` of a look as a place on the grid; nothing where it says no `lon` and `lat`: a component that is nowhere is not drawn. */
export function placeOf(at: Data | undefined): Place | undefined {
  if (typeof at !== "object" || at === null || Array.isArray(at)) return undefined; const { lon, lat, turn } = at as { lon?: Data; lat?: Data; turn?: Data };
  if (typeof lon !== "number" || typeof lat !== "number") return undefined; const [east, north] = national(lon, lat);
  return { east, north, yaw: northAt(lon, lat) + (typeof turn === "number" ? turn : 0) * Math.PI / 180 };
}
