// What the component page knows of a simulation of a component: what it needs, what a person sets, what they read. The physics is the
// simulation's own (simulations/<name>/model.ts); the page that shows it and the build that feeds it know none by name.

/** A value the simulation reads, in the unit it wants: a fact of the component, or of one of its parts ("motor/rated-power"). `own`: a
 *  fact of the simulation itself, from its own component.toml. Outside `least` to `most` it is refused. `as`: a list of numbers, or
 *  the lowest and highest the fact allows instead of its value. */
export interface Need { fact: string; unit: string; least: number; most: number; own?: true; as?: "list" | "limits" }
export type Values = Readonly<Record<string, number | readonly number[]>>;
/** One thing a person sets: one of a few named positions. */
export interface Setting { id: string; label: string; options: readonly { id: string; label: string }[] }
export type Settings = Readonly<Record<string, string>>;
/** One thing a person reads, drawn over time from `from` to `to` (in `unit`), or as far as it goes: at most to `end`, beyond which the
 *  simulation means nothing. `part`: where on the component it is, `made`: only what is of this material there. `marks`: needs that are limits, the last the gravest; `low`: it is
 *  passed downwards, as a tank's lowest level is, and the lowest is the gravest.
 *  `joint`: a joint of the model that stands where this reading says: a length for one that slides, an angle for one that turns.
 *  `unseen`: it only moves its joint, and has no curve: what turns with something else, or means nothing as a number. */
export interface Reading { id: string; label: string; unit: string; from: number; to: number; end?: number; digits: number; part?: string; made?: string; joint?: string; unseen?: true; marks?: readonly { need: string; label: string; low?: true }[] }
/** A number, or the least and most it can be where nobody knows it better. */
export type Read = Readonly<Record<string, number | readonly [number, number]>>;
/** What happened at `t` seconds, or came to be so and why. `grave`: 1 asks for attention, 2 for action. `over`: when it stopped being so. */
export interface Note { t: number; text: string; grave?: 1 | 2; over?: number }
export interface Run {
  readonly time: number; readonly settings: Settings;
  /** Why a setting cannot have this option now, in a word or two. */
  cannot(setting: string, option: string): string | undefined;
  /** Changes what can be changed. */
  set(change: Settings): void;
  /** On by so much; short calls add up to the same as one long one. */
  go(seconds: number): void;
  read(): Read;
  /** All that has happened, the earliest first. */
  notes(): readonly Note[];
}
export interface Simulation {
  label: string; about: string;
  /** What it is for and not for, in one line; and what it leaves out or may get wrong. */
  note: string; misses: readonly string[];
  needs: Readonly<Record<string, Need>>; settings: readonly Setting[]; readings: readonly Reading[];
  /** How many times faster than life it can run, the first at the start; without them 1, 10 and 60. Its curves show a minute at each. */
  speeds?: readonly number[];
  /** Where a run can begin. */
  starts: readonly { id: string; label: string }[];
  /** The parts that turn on and on with a reading in revolutions a minute, each about the axis of the joint it hangs on, or about its own
   *  upright one where it hangs on none. */
  turns?: { by: string; parts: readonly string[] };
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
