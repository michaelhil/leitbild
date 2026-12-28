// Follows apps/world/src/views/3d/visual.ts at 70f214500.
// What a visual of the sort "3d" may say, and what this page makes of it. A component's definition says how a view shows it, by the sort of view; no
// name of an engine or of a definition stands here. The words are those of the model's own 3D view (apps/world/src/views/3d/visual.ts):
//
//   of what is on the ground:
//   "3d": {"size": [4.5, 1.8, 1.5], "colour": "#1f6f8b", "steps": 0.1, "action": "steer", "shows": {"length": "length", "label": "label", "speed": "speed"}}
//     size    how long, wide and high it is, in metres; `length` under `shows` takes the place of the first
//     steps   its engine moves it in whole steps of so many seconds of the session's time: a place told at 12.37 is that of 12.3. Left out: of the time told
//     action  its own action that hands request, from a role inside it, held open: it takes `wheel`, 1 all the way to the left to -1, and `go`, 1 ahead
//             to -1, which brakes and then backs
//     shows   which variable or parameter each part of the picture follows
//
// Words this page will read, proposed and not read yet (they are this sort of view's own, as `size` is):
//     body    a body of the component library, in place of a box of `size`; `size` stays for a view that has no such body
//     hands   which of the view's hands the action takes, and under which name; left out: `wheel` and `go`
//     under shows:  on, along   the road or track it is on and the metres along it: the page reads its height there, on a bridge and in a tunnel
//                   lamps       which of its lamps are lit
//                   sight       of what runs on told tracks: where it is on them, in place of `at`; with `track`, the action that tells the tracks ahead
//   a car:    "3d": {"body": "road/patrol-car", "size": [4.5, 1.8, 1.5], "steps": 0.1, "action": "steer", "hands": {"wheel": "wheel", "go": "go"},
//                    "shows": {"label": "label", "speed": "speed", "on": "road", "along": "along", "lamps": "lamps"}}
//   a train:  "3d": {"body": "railway/electric-regional-train", "size": [105, 3.2, 4.3], "action": "set handle", "hands": {"go": "lever"}, "track": "track ahead",
//                    "shows": {"label": "label", "speed": "speed", "sight": "sight"}}
import type { Data, Held, Visuals } from "./line.ts";
import { placeOf, type Place } from "./place.ts";

/** A component as the page draws it at a moment: where it is, how fast it goes (m/s, under nought backing), and how long it is. */
export interface Shown { name: string; place: Place; speed: number; length: number; label?: string }
const number = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
/** Data of a component by the name of a variable or a parameter; `at` is where it is now, or else where it is put. */
export const dataOf = (held: Held, name: string): Data | undefined => held.variables?.[name] ?? held.parameters?.[name] ?? (name === "at" ? held.at : undefined);
/** Where a component that says a place of its own is: as its engine says it on the earth, or else counted by the look, as of one put so many metres into another. */
export const spotIn = (held: Held): Place | undefined => { const at = dataOf(held, "at"); return at === undefined ? undefined : placeOf(at) ?? placeOf(held.where); };

/** What a component's "3d" visual lets the page draw of it now; nothing where it says no body or the component is nowhere: such a one is not drawn. */
export function shownOf(held: Held, visuals: Visuals | undefined): Shown | undefined {
  const v = visuals?.["3d"], size = v?.size; if (!v || !Array.isArray(size) || !number(size[0]) || !(size[0] > 0)) return undefined;
  const place = spotIn(held); if (!place) return undefined;
  const shows = (typeof v.shows === "object" && v.shows !== null ? v.shows : {}) as { readonly [name: string]: Data }, of = (name: string) => typeof shows[name] === "string" ? dataOf(held, shows[name]) : undefined;
  const length = of("length"), speed = of("speed"), label = of("label");
  return { name: held.name, place, speed: number(speed) ? speed : 0, length: number(length) && length > 0 ? length : size[0], ...(typeof label === "string" ? { label } : {}) };
}
/** The action that hands request of it, if its visual names one. */
export const actionOf = (visuals: Visuals | undefined): string | undefined => { const a = visuals?.["3d"]?.action; return typeof a === "string" ? a : undefined; };
/** The moment a place told at `time` is of: its engine's last whole step. */
export const momentOf = (visuals: Visuals | undefined, time: number): number => { const s = visuals?.["3d"]?.steps; return number(s) && s > 0 ? Math.floor(time / s + 1e-6) * s : time; };
