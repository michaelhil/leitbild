// Which ways lead through a house: the street engine's rule (Leitbild's package, packages/street walls.ts), over a square's facts.
import { walled as walls } from "@leitbild/street/map"; import type { Facts } from "./facts.ts"; import { wayKey, type Way } from "./ways.ts";

export const walled = ({ roads, houses }: Pick<Facts, "roads" | "houses">): Map<string, number> => walls(roads, houses.map((h) => h.ring));
/** The way, told so. */
export const walledWay = (w: Way, by: ReadonlyMap<string, number>): Way => { const b = by.get(wayKey(w)); return b ? { ...w, walled: b } : w; };
