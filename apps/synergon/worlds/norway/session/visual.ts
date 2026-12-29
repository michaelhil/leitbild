// Follows apps/world/src/views/3d/visual.ts at 180d6c578.
// What a visual of the sort "3d" may say, and what this page makes of it. A component's definition says how a view shows it, by the sort of view; no
// name of an engine or of a definition stands here. The words are those of the model's own 3D view (apps/world/src/views/3d/visual.ts):
//
//   of what is on the ground:
//   "3d": {"size": [4.5, 1.8, 1.5], "colour": "#1f6f8b", "steps": 0.1, "action": "steer", "shows": {"length": "length", "label": "label", "speed": "speed"}}
//     body    the shared component whose body it is, by its name: the page draws the body its library has of that name, and a box of `size` where
//             it has none. `body` under `shows` takes its place where it is set
//     size    how long, wide and high it is, in metres; `length` under `shows` takes the place of the first
//     middle  how many metres ahead of its place the middle of `size` lies. Left out: 0
//     pitch, roll under `shows`: by how many degrees its nose points down and its left side is up. Where either is named the page follows them, and
//             its place's `up` is the metres it is above the ground there. Left out: the page lays it on its own ground
//     seat    {"ahead": 1.6, "right": 0.75, "up": 21.6}: where whoever sits or stands in it has their eyes, in metres from its place: ahead, to the right,
//             and over what it stands on or floats on. Left out: the page chooses a place for the eye (./along.ts)
//     astern  under `shows`: where that is true it goes stern first, and whoever is in its seat sits at the other end and looks the other way
//     steps   its engine moves it in whole steps of so many seconds of the session's time: a place told at 12.37 is that of 12.3. Left out: of the time told
//     action  its own action that hands request, from a role inside it, held open
//     hands   {"wheel": "turn", "go": "go"}: the page's name of each hand, 1 all the way to the left to -1 and 1 ahead to -1, and the name that is
//             sent for it. Left out: both are sent under their names here
//             "more": {"lift": ["Lower", "Raise"]} beside them: levers of its own that the action takes besides, each by the name that is sent for it,
//             with what it does at -1 and at 1. Each gets a pair of keys, in the order they are written (./way.ts), and stays at 0 while neither is held
//     shows   which variable or parameter each part of the picture follows
//
// What this page reads besides (they are this sort of view's own, as `size` is):
//     under shows:  a joint     the name by which the card of the shared component moves a joint of its body (`by` in its `simulation.joints`),
//                               and the number the component tells for it
//                   said        what a component says in a sentence, shown when it changes: of every component the role sees, under the label of
//                               the component of the scenario it is in, and without one inside the machine the page sits in (./sayings.ts)
//                   heights     a part of a ground: the depth of loose stone over the hard floor, m, row by row from the part's place (./ground.ts)
//                   opens       of a role: the point its view opens above, with `up`, the metres above the ground (./join.ts, ./along.ts). Where that
//                               place says a `turn` as well the eye is at the place itself, so far up, and looks that way: somebody who stands there.
//                               `down`: how many degrees it looks down on the point, 90 straight down, where houses hide what a slant would see. Left
//                               out: 45
//                   near        others that it sees near it, under "list", each with its `name`, `at`, `speed`, `on`, `along` and `lamps`: drawn as
//                               the page's plain cars, where the role is not told of them by themselves (./words.ts)
//                   goes to     where it goes, a place with "lon" and "lat": the page's tall mark stands there with how far it is, for whoever is in it
//                               or goes along with it (../goal.ts). With "within" (metres) and "there" (words) beside them the mark says those words
//                               instead of the distance to whoever is as near as that
//     file, checksum            where no body is named: a ground. The page asks its own site for the file of that checksum, a place as an engine
//                               reads it, and lays the ground out from it (./ground.ts)
//                   on, along   the road or track it is on, called as in the file the engine and the view both read, and the metres along it. The
//                               page reads its height there, on a bridge and in a tunnel, and only when it draws the edition the engine reads
//                   lamps       which of its lamps are lit, by their names (head, brake, reverse, left, right, blue): a body of the library whose parts
//                               carry those names lights them; the indicators and the blue lights blink, which is the page's doing
//                   sight       what is seen beside it: the trains near, the lamps and the barriers. Its own place is `at`, as for all else
//                   handle      where a hand that stays where it is put stands now (`hands`, below)
//                   allowed, next speed, main signal, distant signal, next station, train stop, vigilance
//                               of what runs on a line: what stands on the two screens before its driver, which the page lays out (./screens.ts)
//                   said        in a train also: what its devices say in a sentence, for as long as they say it (./in-hand.ts)
//     hands   {"handle": "notch"}: a hand that stays where it is put, and the name that is sent for it with `action`. It goes through the `one of`
//             of what the action takes under that name, a step for each press, each a request that ends (./in-hand.ts). An action whose
//             `hands` name neither `wheel` nor `go` is not driven with the two hands of ./way.ts
//     track   of a component of its own in a train: its action that only tells the tracks ahead
//   a car:    "3d": {"body": "road/patrol-car", "size": [4.5, 1.8, 1.5], "steps": 0.1, "action": "steer", "hands": {"wheel": "wheel", "go": "go"},
//                    "shows": {"label": "label", "speed": "speed", "on": "road", "along": "along", "lamps": "lamps"}}
//   a train:  "3d": {"body": "railway/electric-regional-train", "size": [105.5, 3.2, 4.3],
//                    "shows": {"label": "label", "speed": "speed", "on": "on", "along": "along", "sight": "sight"}}
//             no action and no hands: the panel of its cab holds the handle, and the picture only draws
//   and the component in it that tells the tracks ahead, which who only rides may request too:  "3d": {"track": "tell"}
//
// And one word of another sort of view, "sound": what is heard of a machine, in it and more faintly near it (./hearing.ts).
//   "sound": {"far": 150, "shows": {"beat": "beat", "effort": "effort", "rolls": "speed", "slips": "slip", "gravel": "stirs", "knock": "touches",
//             "horn": "horn", "back": "ahead"}}
//     far     metres at which it is not heard any more
//     shows   each voice of the machines' own pages (../../../shared/simulation.ts, `Voice`, which says their units) and the variable it follows. A voice
//             that is not named is silent. `back` sounds while its variable is under nought
//     One with `hertz` is a signal of another kind, a train's horn, and is not this page's to play.
//
// No word offers an action: of the components inside the one the hands are on, the page offers each action that the look says may be requested
// and that takes nothing and tells no more than a sentence, under its name, in the order its definition has them.
import type { Acts, Data, Held, Visuals } from "./line.ts";
import { goesIn, placeOf, type Goes, type Place } from "./place.ts"; import type { Voice } from "../../../shared/simulation.ts";

/** A component as the page draws it at a moment: where it is, how fast it goes (m/s, under nought backing), and how long it is. */
export interface Shown { name: string; place: Place; speed: number; length: number; /** m: how long, wide and high it is. */ size: readonly [number, number, number]; /** Its paint, where its visual says one. */ colour?: string;
  /** The body its visual names, as this page's library calls it: the last part of the shared component's name ("railway/electric-regional-train" is the library's "electric-regional-train"). */ body?: string;
  label?: string; /** The road it is on, as the edition of the map the engine reads calls it, and the metres along it. */ on?: On;
  /** Where it goes, where its visual shows that and its engine says it. */ to?: Goes; /** What is heard of it now, where its definition says a sound. */ sound?: Sounding;
  /** m ahead of its place: there the middle of its size lies. */ middle: number; /** m its place is above the ground there. */ up: number;
  /** m its keel lies under the water, where its visual shows its draught (`"shows": {"draught": …}`): it lies in the water, and on no ground. */ draught?: number;
  /** Where its visual says a seat: m ahead of its place, to its right, and over what it stands or floats on; `turned`: whoever sits there looks over the stern. */ seat?: { readonly ahead: number; readonly right: number; readonly up: number; readonly turned: boolean };
  /** How it is tilted, where its engine tells that: the page then lays it on no ground of its own. */ tilt?: Tilt; /** The lamps its engine says are lit, where its visual follows them. */ lamps?: readonly string[]; /** The numbers its visual follows, each by the picture's name: its joints go by these. */ says: Says }
/** m above the sea: the water's surface, where the page knows no other. */ export const WATER = 0;
/** One that lies in the water: m above the sea at which it is drawn. The library's body of a vessel has its floor at the waterline it was built for, so
 *  it lies at the water; a box has its floor at its keel, its draught under the water. Nothing: it lies on the ground. */
export const lyingIn = (s: Pick<Shown, "draught">, body: boolean): number | undefined => s.draught === undefined ? undefined : WATER - (body ? 0 : s.draught);
/** rad its nose is up and its left side is up. */
export interface Tilt { pitch: number; roll: number }
export type Says = Readonly<Record<string, number>>;
/** What is heard of a machine: how far, m, and what each of its voices follows now. */
export interface Sounding { far: number; says: Readonly<Partial<Record<Voice, number>>> }
/** m: so far a machine is heard whose definition does not say it. */ const HEARD = 150;
export const VOICES = ["beat", "effort", "rolls", "slips", "gravel", "knock", "horn", "back"] as const satisfies readonly Voice[];
/** A road by the number of its way, a colon, and where on the way the stretch begins; and the metres along it from its first point. */
export interface On { road: string; along: number }
const number = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
/** m: as wide and as high as a car, where a visual's size says only how long. */ const WIDE = 1.8, HIGH = 1.5, RAD = Math.PI / 180;
/** The name of a body as the page's library has it: what the component says where the visual follows a parameter or variable of it (`said`), or else
 *  what the visual names for good; nothing where neither does, or what is said is no such name. */
export const bodyOf = (visuals: Visuals | undefined, said?: Data): string | undefined => { const b = typeof said === "string" ? said : visuals?.["3d"]?.body; return typeof b === "string" && /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/.test(b) ? b.split("/").at(-1) : undefined; };
/** Data of a component by the name of a variable or a parameter; `at` is where it is now, or else where it is put. */
export const dataOf = (held: Held, name: string): Data | undefined => held.variables?.[name] ?? held.parameters?.[name] ?? (name === "at" ? held.at : undefined);
/** Where a component that says a place of its own is: as its engine says it on the earth, or else counted by the look, as of one put so many metres into another. */
export const spotIn = (held: Held): Place | undefined => { const at = dataOf(held, "at"); return at === undefined ? undefined : placeOf(at) ?? placeOf(held.where); };

/** What is heard of a component, by its visual of the sort "sound"; nothing where it has none, or one that is a signal of its own (`hertz`). */
export function soundOf(held: Held, visuals: Visuals | undefined): Sounding | undefined {
  const s = visuals?.sound, shows = s?.shows as { readonly [voice: string]: Data } | null | undefined; if (!s || s.hertz !== undefined || typeof shows !== "object" || shows === null) return undefined;
  const says: Partial<Record<Voice, number>> = {}; for (const v of VOICES) { const by = shows[v], x = typeof by === "string" ? dataOf(held, by) : undefined; if (number(x)) says[v] = x; }
  return Object.keys(says).length ? { far: number(s.far) && s.far > 0 ? s.far : HEARD, says } : undefined;
}
/** What a component's "3d" visual lets the page draw of it now; nothing where it says no body or the component is nowhere: such a one is not drawn. */
export function shownOf(held: Held, visuals: Visuals | undefined): Shown | undefined {
  const v = visuals?.["3d"], size = v?.size; if (!v || !Array.isArray(size) || !number(size[0]) || !(size[0] > 0)) return undefined;
  const place = spotIn(held); if (!place) return undefined;
  const shows = (typeof v.shows === "object" && v.shows !== null ? v.shows : {}) as { readonly [name: string]: Data }, of = (name: string) => typeof shows[name] === "string" ? dataOf(held, shows[name]) : undefined;
  const length = of("length"), speed = of("speed"), label = of("label"), road = of("on"), along = of("along"), to = goesIn(of("goes to")), sound = soundOf(held, visuals);
  const long = number(length) && length > 0 ? length : size[0], wide = number(size[1]) && size[1] > 0 ? size[1] : WIDE, high = number(size[2]) && size[2] > 0 ? size[2] : HIGH, body = bodyOf(visuals, of("body"));
  const at = dataOf(held, "at") as { readonly up?: Data } | undefined, up = at?.up, pitch = of("pitch"), roll = of("roll"), tilt: Tilt | undefined = typeof shows.pitch === "string" || typeof shows.roll === "string" ? { pitch: number(pitch) ? -pitch * RAD : 0, roll: number(roll) ? roll * RAD : 0 } : undefined;
  const says: Record<string, number> = {}; for (const name of Object.keys(shows)) { const x = of(name); if (number(x)) says[name] = x; }
  const deep = of("draught"), lit = of("lamps"), lamps = Array.isArray(lit) ? lit.filter((l): l is string => typeof l === "string") : undefined;
  const sits = v.seat as { readonly ahead?: Data; readonly right?: Data; readonly up?: Data } | undefined, seat = number(sits?.up) ? { ahead: number(sits?.ahead) ? sits.ahead : 0, right: number(sits?.right) ? sits.right : 0, up: sits.up, turned: of("astern") === true } : undefined;
  return { name: held.name, place, speed: number(speed) ? speed : 0, length: long, size: [long, wide, high], ...(typeof v.colour === "string" && /^#[0-9a-f]{6}$/i.test(v.colour) ? { colour: v.colour } : {}), ...(body === undefined ? {} : { body }), ...(typeof label === "string" ? { label } : {}), ...(typeof road === "string" && /^\d+:\d+$/.test(road) && number(along) ? { on: { road, along } } : {}), middle: number(v.middle) ? v.middle : 0, up: number(up) ? up : 0, ...(typeof shows.draught === "string" ? { draught: number(deep) && deep > 0 ? deep : 0 } : {}), ...(to ? { to } : {}), ...(sound ? { sound } : {}), ...(seat ? { seat } : {}), ...(tilt ? { tilt } : {}), ...(lamps ? { lamps } : {}), says };
}
const A_CAR: Visuals = { "3d": { size: [4.5, 1.8, 1.5], shows: { speed: "speed", on: "on", along: "along", lamps: "lamps" } } };
/** Those that a component says are near it, each as a plain car: what a crew sees of the traffic round it. */
export const nearOf = (held: Held, visuals: Visuals | undefined): Shown[] => {
  const by = followedOf(visuals, "near"), list = by === undefined ? undefined : (dataOf(held, by) as { readonly list?: Data } | null | undefined)?.list;
  return !Array.isArray(list) ? [] : (list as readonly { readonly name?: Data; readonly [what: string]: Data | undefined }[]).flatMap(({ name, ...says }) => { const s = typeof name === "string" ? shownOf({ name, contains: [], variables: says as { readonly [name: string]: Data } }, A_CAR) : undefined; return s ? [s] : []; });
};
/** All that is drawn, and what one of them sees near it that the role is not told of by itself: each once. */
export const withNear = (all: readonly Shown[], near: readonly Shown[]): Shown[] => {
  const told = new Set(all.map((s) => s.name));
  return near.length === 0 ? [...all] : [...all, ...near.filter((s) => !told.has(s.name) && told.add(s.name))];
};
/** The variable a "3d" visual follows for what can be seen from a component that runs on a line (`"shows": {"sight": …}`): a train. */
export const sightOf = (visuals: Visuals | undefined): string | undefined => followedOf(visuals, "sight");
/** The parameter or variable a "3d" visual follows for one thing of the picture (`"shows": {…}`), by that thing's name. */
export const followedOf = (visuals: Visuals | undefined, what: string): string | undefined => { const s = (visuals?.["3d"]?.shows as { readonly [name: string]: Data } | undefined)?.[what]; return typeof s === "string" ? s : undefined; };
/** The action by which a component tells how its line lies (`"track": …`), a stretch at a time. */
export const trackOf = (visuals: Visuals | undefined): string | undefined => { const t = visuals?.["3d"]?.track; return typeof t === "string" ? t : undefined; };
/** m: longer, wider or higher than this, a component that names no body is no car. */ export const CAR = 7, CAR_WIDE = 2.1, CAR_HIGH = 2;
/** Whether it is drawn as a body of its own (./shapes.ts), and not as one of the page's plain cars: it names a body, or is no car by its size. */
export const isBody = (s: Shown) => s.body !== undefined || s.size[0] > CAR || s.size[1] > CAR_WIDE || s.size[2] > CAR_HIGH;
/** Times a second an indicator goes on and off. */ const BLINKS = 1.5;
/** Which of the lamps an engine says are lit shine at this moment: an indicator (left, right) for half of each blink, the others for all of it.
 *  The two halves of a pair of blue lights flash in turn by the body's own doing (../../../shared/lamps.ts). */
export const shining = (lamps: readonly string[], seconds: number): ReadonlySet<string> => new Set(lamps.filter((l) => l !== "left" && l !== "right" || seconds * BLINKS % 1 < .5));
/** The edition of the map an engine reads its roads from, where a visual says it: the checksum of the edition's list, without the word before it. */
export const roadsOf = (visuals: Visuals | undefined): string | undefined => { const r = visuals?.["3d"]?.roads, c = typeof r === "object" && r !== null && !Array.isArray(r) ? (r as { readonly checksum?: Data }).checksum : undefined; return typeof c === "string" && c.startsWith("sha256:") ? c.slice(7) : undefined; };
/** The action that hands request of it, if its visual names one. */
export const actionOf = (visuals: Visuals | undefined): string | undefined => { const a = visuals?.["3d"]?.action; return typeof a === "string" ? a : undefined; };
/** Which name the action takes each of the page's two hands under: `wheel`, 1 all the way to the left, and `go`, 1 ahead. */
/** The names an action for hands takes what the hands do under; `brake` only where the visual names one. */ export interface Levers { wheel: string; go: string; brake?: string; more?: readonly Lever[] }
/** A lever of the machine's own: the name that is sent for it, and what it does at -1 and at 1. */ export interface Lever { name: string; ends: readonly [string, string] }
/** The signal under which the bar of the page has such a lever. */ export const signalOf = ({ name }: Lever) => `lever ${name}`;
const moreIn = (x: Data | undefined): Lever[] => typeof x !== "object" || x === null || Array.isArray(x) ? [] : Object.entries(x).flatMap(([name, ends]) => Array.isArray(ends) && typeof ends[0] === "string" && typeof ends[1] === "string" ? [{ name, ends: [ends[0], ends[1]] as const }] : []);
export const handsOf = (visuals: Visuals | undefined): Levers => { const h = visuals?.["3d"]?.hands as { readonly wheel?: Data; readonly go?: Data; readonly brake?: Data; readonly more?: Data } | undefined, more = moreIn(h?.more); return { wheel: typeof h?.wheel === "string" ? h.wheel : "wheel", go: typeof h?.go === "string" ? h.go : "go", ...(typeof h?.brake === "string" ? { brake: h.brake } : {}), ...(more.length ? { more } : {}) }; };
/** What the hands ask of a vehicle now, under those names: `wheel` 1 all the way to the left, `go` 1 ahead to -1. Where a brake is named, the stop key held is the
 *  brake full on and no `go`; a vehicle whose visual names none has no brake a hand could hold, and the key asks nothing of it. */
export const askedOf = (names: Levers, at: Readonly<Record<string, number>>): Record<string, number> => {
  const { steer = 0, gas = 0, brake = 0, stop = 0, go: lever = 0 } = at, within = (x: number) => +Math.max(-1, Math.min(1, x)).toFixed(2) + 0, held = names.brake !== undefined && stop > 0;
  return { [names.wheel]: within(-steer), [names.go]: held ? 0 : within(lever + gas - brake), ...(names.brake === undefined ? {} : { [names.brake]: held ? 1 : 0 }), ...Object.fromEntries((names.more ?? []).map((l) => [l.name, within(at[signalOf(l)] ?? 0)])) };
};
/** The actions of a component that the page offers by their names alone: those the look says may be requested that take nothing and tell no more
 *  than a sentence, in the order the look has them, which is that of the definition. */
export const offeredOf = (held: Held | undefined, actions: Readonly<Record<string, Acts>> | undefined): string[] => (held?.["may be requested"] ?? []).filter((name) => { const a = actions?.[name]; return a !== undefined && a.with === undefined && a.tells === undefined; });
/** Whether a visual's action is driven with the two hands `wheel` and `go` (./way.ts): it names an action, and its `hands` are left out or name one of the two. */
export const drivenOf = (visuals: Visuals | undefined): boolean => { const h = visuals?.["3d"]?.hands as { readonly wheel?: Data; readonly go?: Data } | null | undefined; return actionOf(visuals) !== undefined && (h === undefined || h === null || typeof h !== "object" || typeof h.wheel === "string" || typeof h.go === "string"); };
/** A hand that stays where it is put (`"hands": {"handle": …}`): the action that puts it, the name its step is sent under, the steps it goes through from
 *  the least to the most, and what they mean, as the action itself says them (`one of` and `means` of what it takes under that name). Nothing where
 *  the visual names no such hand, or the action says fewer than two steps. */
export interface HandleWord { action: string; sends: string; steps: readonly number[]; means: string }
export function handleOf(visuals: Visuals | undefined, actions: Readonly<Record<string, Acts>> | undefined): HandleWord | undefined {
  const action = actionOf(visuals), sends = (visuals?.["3d"]?.hands as { readonly handle?: Data } | null | undefined)?.handle; if (action === undefined || typeof sends !== "string") return undefined;
  const spec = (actions?.[action]?.with as { readonly [name: string]: Data } | null | undefined)?.[sends] as { readonly "one of"?: Data; readonly means?: Data } | null | undefined, all = spec?.["one of"];
  const steps = (Array.isArray(all) ? all : []).filter(number).sort((a, b) => a - b); return steps.length < 2 ? undefined : { action, sends, steps, means: typeof spec!.means === "string" ? spec!.means : "" };
}
/** Which joint of a body goes by which name, times what: as the card of its component says. */
export type Joints = Readonly<Record<string, { by: string; times: number }>>;
/** Where each joint stands, `part` of the way from what was said to what is said now. A joint that goes by whole turns takes the short way round. */
export function posed(joints: Joints, was: Says | undefined, now: Says, part: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [joint, { by, times }] of Object.entries(joints)) { const b = now[by]; if (b === undefined) continue; let d = b - (was?.[by] ?? b); if (Math.abs(times - 2 * Math.PI) < 1e-6) d -= Math.round(d); out[joint] = (b - d * (1 - Math.min(1, Math.max(0, part)))) * times; }
  return out;
}
/** Whether any joint goes by what is said: where none does, the body is moved by its speed as before. */
export const jointed = (joints: Joints | undefined, says: Says | undefined): joints is Joints => !!joints && !!says && Object.values(joints).some(({ by }) => says[by] !== undefined);
/** Whether a joint stands otherwise by what is said now than by what was said. */
export const differs = (joints: Joints, was: Says | undefined, now: Says | undefined): boolean => !!was && !!now && Object.values(joints).some(({ by }) => was[by] !== now[by]);
/** The moment a place told at `time` is of: its engine's last whole step. */
export const momentOf = (visuals: Visuals | undefined, time: number): number => { const s = visuals?.["3d"]?.steps; return number(s) && s > 0 ? Math.floor(time / s + 1e-6) * s : time; };
