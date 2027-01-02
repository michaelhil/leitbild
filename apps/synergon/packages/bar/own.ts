// One's own keys on the table of a bar. A table says what works each lever and switch as this site has it; what somebody changed in "Set up controls" comes
// over it here, by the same rules as on every page (@leitbild/view): a control that was given to something does that alone, and whatever was given a control of a
// device is no longer on another one of that device. A machine with two ways to drive it (./input.ts `twoWays`) has two sets of its own, for one key may do two
// things there: W drives in the simple way and is the throttle in the real one. Where nothing was changed the table stays as it is, name by name.
import { deviceOf, type InHand, type Keys, reachOf, SHIPPED, type Work, wordOf } from "@leitbild/view";
import type { Control, Setting } from "../../shared/simulation.ts";
import { easily, EASY, FIXED, onKeyboard, twoWays } from "./input.ts";
import { controlNamed, type Ends, nameOf } from "./levers.ts";
import { keyCap } from "./words.ts";

export type Own = Control & { /** What works it in the simple way, where that has names of its own. */ readonly easy?: Ends };
export type OwnSetting = Omit<Setting, "options"> & { options: readonly (Setting["options"][number] & { readonly easy?: readonly string[] })[] };
export interface Table { readonly controls: readonly Control[]; readonly settings: readonly Setting[] }
/** One way to drive, for the panel: what is in hand, and what this site has it on. */
export interface Hand { readonly hand: InHand; readonly ours: Keys }
export interface Kept { readonly controls: readonly Own[]; readonly settings: readonly OwnSetting[]; /** The names somebody gave to something: they count in the simple way too. */ readonly given: ReadonlySet<string>; /** Whether the simple way has names of its own here. */ readonly explicit: boolean; readonly real: Hand; /** Where there are two ways. */ readonly simple?: Hand }

const CALLED = Object.assign({}, ...[...SHIPPED].reverse().map((s) => s.called)) as Keys["called"];
/** An end that says enough by itself stands alone, and then the other one does too. */
const words = (label: string, ends: readonly string[], n: 0 | 1) => ends.some((e) => /\s/.test(e) || e === label) ? ends[n]! : `${label}: ${ends[n]!.toLowerCase()}`;
/** One thing of the table, and the names that work each of its ends. `goes`: the positions of a switch it chooses among. */
interface Entry { readonly work: Work; readonly names: Ends; readonly goes?: readonly [string, readonly string[]] }
function entries({ controls, settings }: Table, names: (c: Control) => Ends, kept: (by: readonly string[]) => readonly string[]): Entry[] {
  const at = { lever: "", component: "bar" };
  return [...controls.map((c): Entry => ({ names: names(c), work: { ...at, id: c.does ?? `hold ${c.signal}`, action: c.signal, name: "to", held: true, rest: 0, ends: [c.from, 1], label: c.label, says: [words(c.label, c.ends, 0), c.from ? words(c.label, c.ends, 1) : c.label] } })),
    ...settings.flatMap((s): Entry[] => {
      const has = s.options.filter((o) => o.by?.length), one = (id: string, label: string, by: readonly string[], among: readonly string[]): Entry => ({ names: [[], kept(by)], goes: [s.id, among], work: { ...at, id: `set ${s.id}${id}`, action: s.id, held: false, label, says: ["", label] } });
      // one key that goes on to the next position, or a switch that has none yet: one thing; else each position
      if (!has.length || has.length > 1 && has.every((o) => o.by![0] === has[0]!.by![0])) return [one("", s.label, has[0]?.by ?? [], (has.length ? has : s.options).map((o) => o.id))];
      return s.options.map((o) => one(` ${o.id}`, `${s.label}: ${o.label}`, o.by ?? [], [o.id]));
    })];
}
const handOf = (all: readonly Entry[], kinds: readonly string[]): Hand => {
  const works: Record<string, string[]> = {};
  for (const { work, names } of all) names.forEach((ends, end) => { for (const n of ends) { const control = FIXED.includes(n) ? undefined : controlNamed(n); if (control) (works[control] ??= []).push(wordOf({ work, end: end as 0 | 1 })); } });
  return { hand: { works: all.map((e) => e.work), ofs: kinds }, ours: { label: "", called: CALLED, works } };
};
/** The names of every thing with one's own over them; nothing where none of these sets says anything of it. */
function over(all: readonly Entry[], { hand }: Hand, own: readonly Keys[], given: Set<string>): ReadonlyMap<string, Ends> | undefined {
  const sets = own.filter((s) => s.for === undefined || s.for.some((k) => hand.ofs.includes(k))), now = new Map<string, ReturnType<typeof reachOf>>();
  for (const control of new Set(sets.flatMap((s) => Object.keys(s.works)))) { const reach = reachOf(control, hand, sets); if (reach || sets.find((s) => s.works[control])!.works[control]!.length === 0) now.set(control, reach); }
  if (!now.size) return undefined; const taken = new Set([...now].flatMap(([control, reach]) => reach ? [`${deviceOf(control)} ${wordOf(reach)}`] : []));
  return new Map(all.map(({ work, names }) => [work.id, names.map((ends, end) => {
    const word = wordOf({ work, end: end as 0 | 1 }), mine = [...now].flatMap(([control, reach]) => { const n = reach && wordOf(reach) === word ? nameOf(control) : undefined; if (!n || FIXED.includes(n)) return []; given.add(n); return [n]; });
    return [...mine, ...ends.filter((n) => { const control = controlNamed(n); return !control || !now.has(control) && !taken.has(`${deviceOf(control)} ${word}`); })];
  }) as unknown as Ends]));
}
/** `kinds`: what the machine is, by the names one's own keys are kept for, its own first. */
export function kept(table: Table, kinds: readonly string[], own: readonly Keys[]): Kept {
  const { controls, settings } = table, two = twoWays(controls), way = easily(controls, settings), all = entries(table, (c) => c.by, (by) => by), real = handOf(all, kinds);
  const easy = two ? entries({ controls: controls.filter((c) => way.names(c).flat().length), settings }, way.names, way.keys) : undefined, simple = easy && handOf(easy, kinds.map((k) => `${k}, the simple way`));
  const given = new Set<string>(), byReal = over(all, real, own, given), byEasy = easy && over(easy, simple!, own, given), hands = { real, ...(simple ? { simple } : {}) }, explicit = two && !!(byReal || byEasy);
  if (!byReal && !byEasy) return { controls, settings, given, explicit: false, ...hands };
  const at = (of: readonly Entry[] | undefined, by: ReadonlyMap<string, Ends> | undefined, is: (e: Entry) => boolean): Ends | undefined => { const e = of?.find(is); return e && (by?.get(e.work.id) ?? e.names); };
  return { given, explicit, ...hands,
    controls: controls.map((c): Own => { const is = (e: Entry) => !e.goes && e.work.action === c.signal; return { ...c, by: at(all, byReal, is)!, ...(explicit ? { easy: at(easy, byEasy, is) ?? [[], []] } : {}) }; }),
    settings: settings.map((s): OwnSetting => ({ ...s, options: s.options.map((o) => { const is = (e: Entry) => e.goes?.[0] === s.id && e.goes[1].includes(o.id), by = at(all, byReal, is)?.[1] ?? []; return { ...o, ...(by.length || o.by ? { by } : {}), ...(explicit ? { easy: at(easy, byEasy, is)?.[1] ?? [] } : {}) }; }) })) };
}

// ---- what is written on the bar: a name there says by its beginning to which way it belongs ("Key", or "Arrow" and "Digit" for the simple one), and a ~ stands before what is on the key
const cap = (n: string) => ({ ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" })[n] ?? keyCap([n])!;
const marked = (by: readonly string[], as: "Key" | "Arrow" | "Digit", is: (n: string) => boolean) => by.map((n) => onKeyboard(n) && is(n) ? `${as}~${cap(n)}` : n);
type Shown = { readonly controls: readonly Control[]; readonly simple: readonly Control[]; readonly settings: readonly Setting[] };
/** The levers as the real way draws them and as the simple one does, and the switches with the names of both; without a change of one's own they stay as they are. */
export function shownOf({ controls, settings, given, explicit }: Kept): Shown {
  if (!given.size && !explicit) return { controls, simple: controls, settings };
  const both = (c: Control, of: (by: readonly string[]) => readonly string[], by = c.by): Control => ({ ...c, by: [of(by[0]), of(by[1])] }), mine = (n: string) => given.has(n);
  const real = controls.map((c) => both(c, (by) => marked(by, "Key", (n) => mine(n) && EASY.test(n))));
  return { controls: real, simple: explicit ? controls.filter((c) => c.easy?.flat().length).map((c) => both(c, (by) => marked(by, "Arrow", () => true), c.easy)) : real,
    settings: settings.map((s) => ({ ...s, options: s.options.map((o) => { const by = o.by ?? [], easy = o.easy ?? []; return !by.length && !easy.length ? o : { ...o, by: explicit ? [...new Set([...marked(by, "Key", () => true), ...marked(easy, "Arrow", () => true)])] : marked(by, "Digit", mine) }; }) })) };
}
