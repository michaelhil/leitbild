// What a train of a session has for a person's hands, and what its cab shows. A hand drives it as it drives a car: a lever that goes back by itself is a
// request held open, and the train keeps the speed it has when that is let go (./levers.ts). Its handle moves by that, and so stands where the train tells
// (`handle` under `shows`), with what the action that puts it says its numbers mean (./visual.ts `handleOf`).
// The day the session's time 0 stands for is told every role by a look at "/": one look when the page opens, when it is told an earlier time, and
// else once a minute; by it the hour a train is due is written. The two screens before the driver are laid out from what the visual follows (./screens.ts), and what the train's devices say in a sentence (`said`)
// stands over the picture for as long as they say it: whoever only rides reads the same. No name of an engine or of a definition stands here, and
// nothing is worked out of the train: the engine on the server alone decides what a lever does.
import type { Handle } from "../bodies.ts"; import type { Desk } from "../desk-screen.ts";
import type { Joined } from "./join.ts"; import { allIn, saidBy, type Answer, type Data, type Held, type Line, type Use, type Visuals } from "./line.ts"; import { driven, Levers, leversIn } from "./levers.ts"; import { screensOf } from "./screens.ts"; import { dataOf, followedOf, handleOf, type HandleWord } from "./visual.ts";

/** s an answer stays over the picture. */ const STAYS = 6; /** ms between two looks at the session's day. */ const EVERY = 60_000;
/** Where a handle stands for a picture: 1 at its last step, 0 at nought, -1 at its first. */
export const standsAt = ({ steps }: Pick<HandleWord, "steps">, at: number): number => { const first = steps[0]!, last = steps.at(-1)!; return at > 0 && last > 0 ? Math.min(1, at / last) : at < 0 && first < 0 ? -Math.min(1, at / first) : 0; };

export class InHand {
  private answer = ""; private answerUntil = 0; /** What the role may work of the train; nothing for one that only rides. */ readonly levers?: Levers;
  private constructor(private readonly line: Line, private readonly joined: Joined, private readonly visuals: Visuals | undefined, private readonly word: HandleWord | undefined, hand: Awaited<ReturnType<typeof leversIn>>) { if (driven(hand.works, joined.vehicle)) this.levers = new Levers(line, joined, hand, (text) => this.tell(text)); }
  /** Whether the role drives it. */ get mine() { return this.levers !== undefined; }
  /** The day and hour the session's time 0 stands for, with its zone, as "/" told it last; nothing where the scenario has no day. */
  private date?: string; private looked = 0; private looks = false; private was = 0;
  private async day() { this.looks = true; this.looked = performance.now(); const { session, cab } = this.joined, a = await this.line.send({ do: "look", session, from: cab, component: "/" }).catch((): Answer => ({ done: false })); this.looks = false; if (!a.done) return; const date = (a.seen as { readonly session?: { readonly date?: Data } } | null | undefined)?.session?.date; this.date = typeof date === "string" && Number.isFinite(Date.parse(date)) ? date : undefined; }
  /** Looks at "/" again when the session is told an earlier time than before, and else once a minute. */
  private keeps(time: number) { if (!this.looks && (time < this.was || performance.now() - this.looked > EVERY)) void this.day(); this.was = time; }
  /** Looks once at the train the role is in: where its handle can stand, and what the role may request of it. */
  static async open(line: Line, joined: Joined): Promise<InHand> {
    const { session, cab, vehicle } = joined, a = await line.send({ do: "look", session, from: cab, component: vehicle }), seen = a.done && typeof a.seen === "object" && a.seen !== null && !Array.isArray(a.seen) ? a.seen as Use & { name?: string } : undefined, all = seen ? allIn(vehicle, (({ name: _, ...use }) => use)(seen)) : new Map<string, Held>(), held = all.get(vehicle);
    const visuals = held?.of === undefined ? undefined : await line.visuals(held.of), acts = held?.of === undefined ? undefined : await line.actions(held.of), hand = new InHand(line, joined, visuals, handleOf(acts), await leversIn(line, all, vehicle)); await hand.day(); return hand;
  }
  /** What the train tells now for a thing of the picture, by that thing's name; nothing where it is not set or the visual does not follow it. */
  private of(held: Held | undefined, what: string): Data | undefined { const name = followedOf(this.visuals, what); return name === undefined || !held ? undefined : dataOf(held, name); }
  /** Where the handle stands for the picture, -1 to 1, whoever has it. */
  lever(held: Held | undefined): number { const at = this.of(held, "handle"); return this.word && typeof at === "number" ? standsAt(this.word, at) : 0; }
  /** What is in the hands, as the page's way has it (../bodies.ts `Aboard.takes`); nothing for a role that only rides. */
  handle(held: Held | undefined): Handle | undefined {
    if (!this.levers) return undefined; const at = this.of(held, "handle");
    return { at: this.lever(held), says: typeof at === "number" ? String(at) : "", ...(this.word?.means ? { means: this.word.means } : {}), keys: [], levers: this.levers.controls };
  }
  /** What stands on the two screens before the driver. `time`: the session's time now, as last told. */
  desk(held: Held | undefined, time?: number): Desk | undefined { if (time !== undefined) this.keeps(time); return held ? screensOf((what) => this.of(held, what), time === undefined ? undefined : { now: time, ...(this.date === undefined ? {} : { date: this.date }) }) : undefined; }
  /** What stands over the picture: the answer to what a hand asked, for a while, or else what the train's devices say for as long as they say it. */
  said(held: Held | undefined): string { if (performance.now() < this.answerUntil) return this.answer; const s = this.of(held, "said"); return typeof s === "string" ? s : ""; }
  private tell(text: string) { this.answer = text; this.answerUntil = performance.now() + STAYS * 1000; }
}
