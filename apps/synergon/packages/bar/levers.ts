// Which key and which stick works a lever, for this site's own tables. A table says with a word what a lever does ("go", "lift"), and the one list of the house
// (packages/view/input) says what a hand finds for that word, on every machine of both sites. So a machine has no keys of its own but those of switches that no
// other has. It names no machine and no simulation.
import { codeOf, controlOf, deviceOf, type InHand, inOrder, type Keys, LEVERS, type Moved, REAL_LEVERS, reachOf, SHIPPED, type Work } from "@leitbild/view";
import type { Control, Setting } from "../../shared/simulation.ts";
import type { Pad } from "./gamepad.ts"; import { FIXED } from "./input.ts";

export type Ends = readonly [readonly string[], readonly string[]];
/** The controls of a controller, by the names a table uses for them (./gamepad.ts). */
const PAD: Readonly<Record<string, string>> = {
  "left stick left": "-axis0", "left stick right": "axis0", "left stick up": "-axis1", "left stick down": "axis1", "right stick left": "-axis2", "right stick right": "axis2", "right stick up": "-axis3", "right stick down": "axis3",
  "button a": "button0", "button b": "button1", "button x": "button2", "button y": "button3", "left bumper": "button4", "right bumper": "button5", "left trigger": "button6", "right trigger": "button7", "button view": "button8", "button menu": "button9", "left stick in": "button10", "right stick in": "button11",
  "cross up": "button12", "cross down": "button13", "cross left": "button14", "cross right": "button15",
};
const NAMED = new Map(Object.entries(PAD).map(([control, name]) => [name, control]));
/** The name a table uses for a control of the house, and the other way round: a button of a device that no list names is called the same in both. */
export const nameOf = (control: string): string | undefined => PAD[control] ?? (deviceOf(control).includes(":") ? control : codeOf(control));
export const controlNamed = (name: string): string | undefined => NAMED.get(name) ?? (deviceOf(name).includes(":") ? name : /^-?(axis|button|station:)/.test(name) ? undefined : controlOf(name));
/** How far each control of the controller that is read is moved, by the names of the house. A trigger is fine at the beginning of its way, as a stick is. */
export const movedOn = (pad: Pick<Pad, "at">): Moved => new Map(Object.entries(PAD).map(([control, name]) => { const far = pad.at(name); return [control, control.endsWith("trigger") ? far ** 2 : far]; }));
/** What works each thing in hand, towards its first end and its last: keys first, then the controller. What every bar has for itself is left to it. */
export function namesOf(hand: InHand, sets: readonly Keys[] = SHIPPED): ReadonlyMap<Work, Ends> {
  const out = new Map(hand.works.map((w) => [w, [[], []] as [string[], string[]]])), all = [...new Set(sets.flatMap(({ works }) => Object.keys(works)))];
  for (const control of [...all.filter((c) => !PAD[c]), ...all.filter((c) => PAD[c])]) { const name = nameOf(control), reach = reachOf(control, hand, sets); if (name && reach && !FIXED.includes(name)) out.get(reach.work)![reach.end].push(name); }
  return out;
}
/** The levers that only a machine with its real wheel, pedals and handles has. */ const REAL = new Set(Object.values(REAL_LEVERS.works).flat().map((w) => w.replace(/^-/, "")));
const word = (lever: string) => lever.replace(/^-/, "");
/** A word alone, as something in hand that its lever works. */ const bare = (lever: string): Work => ({ id: lever, lever, component: "", action: "", held: true, rest: 0, ends: [LEVERS.get(lever) === 2 ? -1 : 0, 1], label: lever, says: ["", ""] });
const once = (names: readonly string[], own: readonly string[] = []) => [...new Set([...names, ...own])];
/** A table with the names of what works each lever and switch in it: those of the word it says, then those it says itself (`by`). A minus before the word is
 *  its other end. A machine that has its real levers in the table has them on the keys of those. */
export function keyed<T extends { readonly controls?: readonly Control[]; readonly settings: readonly Setting[] }>(table: T, sets: readonly Keys[] = SHIPPED): T {
  const controls = table.controls ?? [], words = [...new Set([...controls.map((c) => c.lever), ...table.settings.flatMap((s) => s.options.map((o) => o.lever))].filter((w) => w !== undefined).map(word))];
  if (!words.length) return table; const strange = words.filter((w) => !LEVERS.has(w)); if (strange.length) throw new Error(`No lever is called ${strange.join(", ")}: packages/view/input/levers.json has the list.`);
  const works = words.map(bare), names = new Map([...namesOf({ works, ofs: [] }, words.some((w) => REAL.has(w)) ? [REAL_LEVERS, ...sets] : sets)].map(([w, ends]) => [w.lever, ends]));
  const ends = (lever: string): Ends => { const [first, last] = names.get(word(lever))!; return lever.startsWith("-") ? [last, first] : [first, last]; };
  return { ...table, ...(table.controls ? { controls: controls.map((c) => { if (!c.lever) return c; const [first, last] = ends(c.lever); return { ...c, by: [once(first, c.by[0]), once(last, c.by[1])] }; }) } : {}),
    settings: table.settings.map((s) => s.options.some((o) => o.lever) ? { ...s, options: s.options.map((o) => o.lever ? { ...o, by: once(ends(o.lever)[1], o.by) } : o) } : s) };
}
/** The same for levers alone, without switches. */ export const keyedLevers = (controls: readonly Control[], sets?: readonly Keys[]): readonly Control[] => keyed({ controls, settings: [] }, sets).controls;
/** The picture at each end of a lever that has one, whatever machine it is on. */
export const PICTURES: Readonly<Record<string, readonly [string, string]>> = { go: ["drive-back", "drive-ahead"], turn: ["steer-right", "steer-left"], lift: ["arms-down", "arms-up"], tilt: ["bucket-out", "bucket-in"] };
/** The signal under which such a table has a lever. */ export const signalOf = (lever: string) => `lever ${lever}`;
/** Whose two levers share a stick, and what that is called where both are there: on the right one they say it themselves. */ const DRIVES = ["go", "turn", "aside"], ARMS = ["lift", "climb", "tilt"];
/** What is in hand, as a table of a bar: a lever for each thing that one works, and after them those of the page itself (`more`, the look), with the keys
 *  that are left. Of two things with one word the first has the lever. Whether it goes one way or two, and what its ends do, the definition of the thing says. */
export function tableOf(hand: InHand, more: readonly Control[] = [], sets: readonly Keys[] = SHIPPED): readonly Control[] {
  const works = inOrder(hand.works.filter((w, i) => hand.works.findIndex((x) => x.lever === w.lever) === i)), own = more.map((c) => bare(word(c.lever!))), names = namesOf({ works: [...works, ...own], ofs: hand.ofs }, sets);
  const stick = ({ lever, label }: Work) => { const on = [DRIVES, ARMS].find((all) => all.includes(lever)), both = works.filter((w) => on?.includes(w.lever)); return on && { stick: both.length < 2 ? label : on === DRIVES ? "Drive" : both.map((w) => w.label).join(", ") }; };
  return [...works.map((w): Control => ({ signal: signalOf(w.lever), does: w.id, label: w.label, ends: w.says, from: w.ends && w.ends[0] !== w.rest ? -1 : 0, by: names.get(w)!, simple: true, ...(PICTURES[w.lever] ? { glyphs: PICTURES[w.lever]! } : {}), ...stick(w) })),
    ...more.map((c, i): Control => { const [first, last] = names.get(own[i]!)!; return { ...c, by: c.lever!.startsWith("-") ? [last, first] : [first, last] }; })];
}
