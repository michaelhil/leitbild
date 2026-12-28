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
// Words this page will read, agreed with the keeper of the model and not read yet (they are this sort of view's own, as `size` is):
//     body    a body of the component library, in place of a box of `size`; `size` stays for a view that has no such body
//     hands   which of the view's hands the action takes: the view's name first, the name that is sent second. A hand goes over the limits of what
//             is sent, nought at nought; left out: `wheel` and `go`
//     track   of a component of its own in a train: its action that only tells the tracks ahead
//     under shows:  on, along   the road or track it is on, called as in the file the engine and the view both read, and the metres along it. The
//                               page reads its height there, on a bridge and in a tunnel, and only when it draws the edition the engine reads
//                   lamps       which of its lamps are lit
//                   sight       what is seen beside it: the trains near, the lamps and the barriers. Its own place is `at`, as for all else
//   a car:    "3d": {"body": "road/patrol-car", "size": [4.5, 1.8, 1.5], "steps": 0.1, "action": "steer", "hands": {"wheel": "wheel", "go": "go"},
//                    "shows": {"label": "label", "speed": "speed", "on": "road", "along": "along", "lamps": "lamps"}}
//   a train:  "3d": {"body": "railway/electric-regional-train", "size": [105.5, 3.2, 4.3],
//                    "shows": {"label": "label", "speed": "speed", "on": "on", "along": "along", "sight": "sight"}}
//             no action and no hands: the panel of its cab holds the handle, and the picture only draws
//   and the component in it that tells the tracks ahead, which who only rides may request too:  "3d": {"track": "tell"}
import type { Data, Held, Visuals } from "./line.ts";
import { placeOf, type Place } from "./place.ts";

/** A component as the page draws it at a moment: where it is, how fast it goes (m/s, under nought backing), and how long it is. */
export interface Shown { name: string; place: Place; speed: number; length: number; /** m: how long, wide and high it is. */ size: readonly [number, number, number]; /** Its paint, where its visual says one. */ colour?: string;
  /** The body its visual names, as this page's library calls it: the last part of the shared component's name ("railway/electric-regional-train" is the library's "electric-regional-train"). */ body?: string;
  label?: string; /** The road it is on, as the edition of the map the engine reads calls it, and the metres along it. */ on?: On }
/** A road by the number of its way, a colon, and where on the way the stretch begins; and the metres along it from its first point. */
export interface On { road: string; along: number }
const number = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
/** m: as wide and as high as a car, where a visual's size says only how long. */ const WIDE = 1.8, HIGH = 1.5;
/** The name of a body as the page's library has it: what the component says where the visual follows a parameter or variable of it (`said`), or else
 *  what the visual names for good; nothing where neither does, or what is said is no such name. */
export const bodyOf = (visuals: Visuals | undefined, said?: Data): string | undefined => { const b = typeof said === "string" ? said : visuals?.["3d"]?.body; return typeof b === "string" && /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/.test(b) ? b.split("/").at(-1) : undefined; };
/** Data of a component by the name of a variable or a parameter; `at` is where it is now, or else where it is put. */
export const dataOf = (held: Held, name: string): Data | undefined => held.variables?.[name] ?? held.parameters?.[name] ?? (name === "at" ? held.at : undefined);
/** Where a component that says a place of its own is: as its engine says it on the earth, or else counted by the look, as of one put so many metres into another. */
export const spotIn = (held: Held): Place | undefined => { const at = dataOf(held, "at"); return at === undefined ? undefined : placeOf(at) ?? placeOf(held.where); };

/** What a component's "3d" visual lets the page draw of it now; nothing where it says no body or the component is nowhere: such a one is not drawn. */
export function shownOf(held: Held, visuals: Visuals | undefined): Shown | undefined {
  const v = visuals?.["3d"], size = v?.size; if (!v || !Array.isArray(size) || !number(size[0]) || !(size[0] > 0)) return undefined;
  const place = spotIn(held); if (!place) return undefined;
  const shows = (typeof v.shows === "object" && v.shows !== null ? v.shows : {}) as { readonly [name: string]: Data }, of = (name: string) => typeof shows[name] === "string" ? dataOf(held, shows[name]) : undefined;
  const length = of("length"), speed = of("speed"), label = of("label"), road = of("on"), along = of("along");
  const long = number(length) && length > 0 ? length : size[0], wide = number(size[1]) && size[1] > 0 ? size[1] : WIDE, high = number(size[2]) && size[2] > 0 ? size[2] : HIGH, body = bodyOf(visuals, of("body"));
  return { name: held.name, place, speed: number(speed) ? speed : 0, length: long, size: [long, wide, high], ...(typeof v.colour === "string" && /^#[0-9a-f]{6}$/i.test(v.colour) ? { colour: v.colour } : {}), ...(body === undefined ? {} : { body }), ...(typeof label === "string" ? { label } : {}), ...(typeof road === "string" && /^\d+:\d+$/.test(road) && number(along) ? { on: { road, along } } : {}) };
}
/** The variable a "3d" visual follows for what can be seen from a component that runs on a line (`"shows": {"sight": …}`): a train. */
export const sightOf = (visuals: Visuals | undefined): string | undefined => followedOf(visuals, "sight");
/** The parameter or variable a "3d" visual follows for one thing of the picture (`"shows": {…}`), by that thing's name. */
export const followedOf = (visuals: Visuals | undefined, what: string): string | undefined => { const s = (visuals?.["3d"]?.shows as { readonly [name: string]: Data } | undefined)?.[what]; return typeof s === "string" ? s : undefined; };
/** The action by which a component tells how its line lies (`"track": …`), a stretch at a time. */
export const trackOf = (visuals: Visuals | undefined): string | undefined => { const t = visuals?.["3d"]?.track; return typeof t === "string" ? t : undefined; };
/** m: longer than this, a component that names no body is no car. */ export const CAR = 7;
/** Whether it is drawn as a body of its own (./shapes.ts), and not as one of the page's plain cars: it names a body, or is no car by its size. */
export const isBody = (s: Shown) => s.body !== undefined || s.size[0] > CAR;
/** The edition of the map an engine reads its roads from, where a visual says it: the checksum of the edition's list, without the word before it. */
export const roadsOf = (visuals: Visuals | undefined): string | undefined => { const r = visuals?.["3d"]?.roads, c = typeof r === "object" && r !== null && !Array.isArray(r) ? (r as { readonly checksum?: Data }).checksum : undefined; return typeof c === "string" && c.startsWith("sha256:") ? c.slice(7) : undefined; };
/** The action that hands request of it, if its visual names one. */
export const actionOf = (visuals: Visuals | undefined): string | undefined => { const a = visuals?.["3d"]?.action; return typeof a === "string" ? a : undefined; };
/** The moment a place told at `time` is of: its engine's last whole step. */
export const momentOf = (visuals: Visuals | undefined, time: number): number => { const s = visuals?.["3d"]?.steps; return number(s) && s > 0 ? Math.floor(time / s + 1e-6) * s : time; };
