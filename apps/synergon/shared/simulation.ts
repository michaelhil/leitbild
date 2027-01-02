// What the component page knows of a simulation of a component: what it needs, what a person sets, what they read. The physics is the
// simulation's own (simulations/<name>/model.ts); the page that shows it and the build that feeds it know none by name.

/** A value the simulation reads, in the unit it wants: a fact of the component, or of one of its parts ("motor/rated-power"). `own`: a
 *  fact of the simulation itself, from its own component.toml. Outside `least` to `most` it is refused. `as`: a list of numbers, or
 *  the lowest and highest the fact allows instead of its value. */
export interface Need { fact: string; unit: string; least: number; most: number; own?: true; as?: "list" | "limits" }
export type Values = Readonly<Record<string, number | readonly number[]>>;
/** One thing a person sets: one of a few named positions. `by`: the keys and buttons that choose it while the machine is steered, named as in `Control`;
 *  one that stands at several options goes on to the next of them. `lever`: the word for it, as in `Control`. `short`: the word for it, or for one of its positions, where there is room for no more than one.
 *  `glyph`: a small picture of what it does, by the viewer's name for it, beside or instead of the word. */
export interface Setting { id: string; label: string; short?: string; glyph?: string; options: readonly { id: string; label: string; short?: string; lever?: string; by?: readonly string[] }[] }
export type Settings = Readonly<Record<string, string>>;
/** One thing a person reads, drawn over time from `from` to `to` (in `unit`), or as far as it goes: at most to `end`, beyond which the
 *  simulation means nothing. `part`: where on the component it is, `made`: only what is of this material there. `marks`: needs that are limits, the last the gravest; `low`: it is
 *  passed downwards, as a tank's lowest level is, and the lowest is the gravest.
 *  `joint`: a joint of the model that stands where this reading says: a length for one that slides, an angle for one that turns.
 *  `short`: the word for it where there is room for no more than one.
 *  `unseen`: it only moves its joint, and has no curve: what turns with something else, or means nothing as a number.
 *  `simple`: a guest reads it too: a machine that is steered shows it in the simple way, where the others are left out. */
export interface Reading { id: string; label: string; short?: string; unit: string; from: number; to: number; end?: number; digits: number; part?: string; made?: string; joint?: string; unseen?: true; simple?: true; marks?: readonly { need: string; label: string; low?: true }[] }
/** One lever or pedal that a person holds while the simulation runs. `signal`: the name the model's own lever carries. Its value is 1 at the end named
 *  last in `ends`, and -1 at the first, or 0 where it only goes one way (`from`). `by`: what moves it towards each end: a key by its place on
 *  the keyboard ("KeyW"), a button or an axis of a game controller in the browser's standard order ("button7", "axis3", "-axis3" for its negative
 *  half), a lever of a station by its signal ("station:joy_R.y", with "-" before the signal for the half below nought). The run gives back, as readings named
 *  like the signals, where each lever stands as the machine has it: after any delay. `simple`: the simple way has it too, on its own keys: a lever a guest works himself;
 *  The simple way always has the levers on the arrow keys and the digits. `stick`: the name of the stick the simple way puts it on, for those who cannot see it ("Drive").
 *  `glyphs`: a small picture of what each end does, by the viewer's name for it (its icon set), the first end's first.
 *  `lever`: the word for what it does ("go", "lift"), from the one list of the house (packages/view/input/levers.json), a minus before it for the other way round:
 *  the page then finds its keys and its stick there (packages/bar/levers.ts), and `by` says only what it has besides.
 *  `does`: the name that one's own keys for it are kept by; left out, by its signal (packages/bar/own.ts). */
export interface Control { signal: string; label: string; ends: readonly [string, string]; from: -1 | 0; lever?: string; does?: string; by: readonly [readonly string[], readonly string[]]; simple?: true; stick?: string; glyphs?: readonly [string, string] }
/** Seconds a hand takes to move a lever from rest to its end, and from there back to rest: a key that is held does so, and so does whoever moves a
 *  machine's real levers for the simple way. */
export const HAND = { rise: .35, fall: .15 } as const;
/** What is heard of a machine that is steered. Each voice follows one reading: `beat`: how often a cylinder fires, Hz; `effort`: how hard the engine works,
 *  0 to 1; `rolls`: speed over loose ground, km/h; `slips`: how fast the tyres rub on it, m/s; `gravel`: how much of it is dug or poured, kg/s; `knock`: blows so far; `horn`: above nought while it sounds;
 *  `back`: below nought while it goes backwards; `hum`: how fast an electric motor turns, turns a second. */
export type Voice = "beat" | "effort" | "rolls" | "slips" | "gravel" | "knock" | "horn" | "back" | "hum";
/** Where a thing stands: metres, radians; x forward, y left, z up; turned by yaw, then pitch, then roll, each the right-handed way: to the left, nose
 *  down, left side up. */
export interface Place { x: number; y: number; z: number; yaw: number; pitch: number; roll: number }
/** Loose ground: how high it lies, in whole steps of `step` metres, on `long` by `wide` squares of `cell` metres, row by row along x from the corner
 *  at its place. `changed` counts up whenever a height has changed. `kinds`: what lies on each square, by its number in `KINDS`; without them it is gravel. They never change. */
export interface Field { readonly long: number; readonly wide: number; readonly cell: number; readonly step: number; readonly heights: Int32Array; readonly changed: number; readonly kinds?: Uint8Array }
/** What can lie on a square of a field that is no gravel: long grass, short grass, the shortest round a flag, a path of fine stone, sand. */
export const KINDS = ["rough", "lawn", "green", "path", "sand"] as const;
/** What is around a machine that moves about. A field or a thing lies in the yard, or moves with a node of the model (`on`): the heap in a bucket, the
 *  load of a lorry. A thing is drawn by what it `is`; `boxes` (middle and size, in metres) are what can be touched. `falling`: loose material on its way
 *  from a line between two points down to a height, in kilograms a second. `water`: the yard is water, as far as the land around it: its largest field says
 *  how wide it is and is not drawn, and nothing stands in it but the things named here. `grass`: the land around the yard is grass and trees, and no heaps of gravel stand there. */
export interface World {
  water?: true; grass?: true;
  fields: readonly { id: string; field: Field; at: Place; on?: string }[];
  things: readonly { id: string; is: string; at: Place; boxes: readonly { at: readonly [number, number, number]; size: readonly [number, number, number] }[] }[];
  falling: readonly { from: readonly [number, number, number]; to: readonly [number, number, number]; floor: number; rate: number }[];
}
/** Boxes a vessel carries where they are seen: the middle of the underside of each in the frame of its model, metres, its place, and its colour by its number in the box's own list. */
export type Aboard = readonly { readonly at: readonly [number, number, number]; readonly bay: number; readonly row: number; readonly tier: number; readonly colour: number }[];
/** A number, or the least and most it can be where nobody knows it better. */
export type Read = Readonly<Record<string, number | readonly [number, number]>>;
/** What happened at `t` seconds, or came to be so and why. `grave`: 1 asks for attention, 2 for action. `over`: when it stopped being so, which is `t` for what only happened. */
export interface Note { t: number; text: string; grave?: 1 | 2; over?: number }
/** Seconds a note stands at least, so that it can be read; and the one that stands at `now`: the last of those that are not over or were told just now. */
export const STANDS = 4, standing = (notes: readonly Note[], now: number) => notes.findLast((n) => n.over === undefined || now - n.t < STANDS);
export interface Run {
  readonly time: number; readonly settings: Settings;
  /** Why a setting cannot have this option now, in a word or two. */
  cannot(setting: string, option: string): string | undefined;
  /** Changes what can be changed, at once or when it arrives there; what cannot be is left, and where there are `controls` a note says why. */
  set(change: Settings): void;
  /** On by so much; short calls add up to the same as one long one. */
  go(seconds: number): void;
  read(): Read;
  /** All that has happened, the earliest first. */
  notes(): readonly Note[];
  /** The levers as they are held now, by signal; they stay so until the next call. Only where the simulation has `controls`. */
  steer?(levers: Readonly<Record<string, number>>): void;
  /** Where the model stands, and what is around it. Only where it moves about. */
  place?(): Place; world?(): World;
  /** What of it nobody else may go into, as upright boxes: the middle, how it is turned, half its length and half its width, and from how high to how high; metres. */
  boxes?(): readonly { x: number; y: number; yaw: number; a: number; b: number; lo: number; hi: number }[];
  /** The lamps that are switched on, by the signal words of the model's parts (head, brake, reverse, left, right, blue). Which of them flash, shared/lamps.ts knows. */
  lamps?(): readonly string[];
  /** The boxes on board, of what carries some: the same list until they change. */
  aboard?(): Aboard;
}
export interface Simulation {
  label: string; about: string;
  /** What it is for and not for, in one line; and what it leaves out or may get wrong. */
  note: string; misses: readonly string[];
  needs: Readonly<Record<string, Need>>; settings: readonly Setting[]; readings: readonly Reading[];
  /** What the run reads off the model itself, worked out when it is built, each a list in its values: where a node stands for each place of one or two joints,
   *  from end to end in so many equal steps, the last named running first. How far ahead or up from the model's origin, m, or turned nose up, rad. */
  traces?: Readonly<Record<string, { node: string; of: readonly (readonly [string, number])[]; gives: "ahead" | "up" | "turned" }>>;
  /** How many times faster than life it can run, the first at the start; without them 1, 10 and 60. Its curves show a minute at each. */
  speeds?: readonly number[];
  /** Where a run can begin. */
  starts: readonly { id: string; label: string }[];
  /** The levers and pedals, for one that a person steers while it runs. */
  controls?: readonly Control[];
  /** The parts that turn on and on with a reading in revolutions a minute, each about the axis of the joint it hangs on, or about its own
   *  upright one where it hangs on none: in groups, each with the reading it turns with.
   *  A part that is there several times, each on a joint of its own (four propellers), turns at every place. */
  turns?: readonly { by: string; parts: readonly string[] }[];
  /** What is drawn as warm as a reading says, from blue at `from` to red at `to` (in `unit`; one scale for all): water in a vessel. `what`: the word for
   *  it under the picture. A part, or only what is of one material there ("shell:water"). A reading made for this alone is `unseen`. */
  warmth?: { what: string; unit: string; from: number; to: number; of: readonly { by: string; parts: readonly string[] }[] };
  /** The reading of each voice, for one that a person steers. The page makes the sounds; whatever they tell has to be seen too. */
  sounds?: Readonly<Partial<Record<Voice, string>>>;
  /** What the machine's own screen shows, the node `on` of its model: one or two readings, and while the reading `back` is below nought what its rear camera sees. */
  dash?: { on: string; reads: readonly string[]; back: string };
  begin(values: Values, start: string): Run;
}

/** Everything that is missing or impossible, at once. Nothing is filled in. */
export function refused(needs: Simulation["needs"], values: Values): string[] {
  return Object.values(needs).flatMap((n, i) => {
    const v = values[Object.keys(needs)[i]!]; if (v === undefined) return [`${n.fact} (${n.unit}) is not stated`];
    if (Array.isArray(v) ? !n.as || v.length < 2 : !!n.as) return [`${n.fact}: ${n.as === "limits" ? "a range" : n.as ? "a list of numbers" : "one number"} is needed`];
    const bad = [v].flat().find((x) => !Number.isFinite(x) || (x as number) < n.least || (x as number) > n.most); return bad === undefined ? [] : [`${n.fact}: ${bad} ${n.unit} is impossible; it must lie between ${n.least} and ${n.most}`];
  });
}
