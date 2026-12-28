// The handle of a train of a session in a person's hands, and what its cab shows. The train's "3d" visual binds a hand that stays where it is put
// to an action (`"action": "set handle", "hands": {"handle": "notch"}`), and the action itself says the steps it goes through and what they mean
// (./visual.ts `handleOf`). A role that the look says may request that action has the handle: a press is one step, each step a request that ends. A key
// that is held goes on step by step and stops at 0 and one step before either end, so the last step needs a press of its own. The number is written,
// with what the action says the numbers mean. Where it stands the train tells (`handle` under `shows`); only while a request is under way is the
// next step counted from the last that was asked for, and after a refusal the hand is back at what the train tells.
// The train's own actions that take nothing and tell no more than a sentence get a key each under their names, as a machine's do (./way.ts).
// The day the session's time 0 stands for is told every role by a look at "/": one look when the page opens, when it is told an earlier time, and
// else once a minute; by it the hour a train is due is written. The two screens before the driver are laid out from what the visual follows (./screens.ts), and what the train's devices say in a sentence (`said`)
// stands over the picture for as long as they say it: whoever only rides reads the same. No name of an engine or of a definition stands here, and
// nothing is worked out of the train: the engine on the server alone decides what a handle does.
import type { Handle } from "../bodies.ts"; import type { Desk } from "../desk-screen.ts";
import type { Joined } from "./join.ts"; import { allIn, saidBy, type Answer, type Data, type Held, type Line, type Use, type Visuals } from "./line.ts"; import { screensOf } from "./screens.ts"; import { dataOf, followedOf, handleOf, offeredOf, type HandleWord } from "./visual.ts";

/** The keys of the actions offered, in their order: letters no way of getting about has taken. */ const KEYS = ["KeyG", "KeyH", "KeyJ", "KeyK"] as const;
/** ms a step that was done stands in for the place the train tells, until it tells it; s an answer stays over the picture. */ const PUT = 600, STAYS = 6; /** ms between two looks at the session's day. */ const EVERY = 60_000;
interface Button { id: string; action: string; label: string; key: string }
/** Where a step puts a handle that stands at `from`: the next of its steps that way. `held`: the step comes of a key held on, which stops at 0 and one
 *  step before either end. Nothing where there is no such step. */
export function stepped({ steps }: Pick<HandleWord, "steps">, from: number, by: 1 | -1, held = false): number | undefined {
  const step = by > 0 ? steps.find((s) => s > from) : steps.findLast((s) => s < from); return step === undefined || held && (from === 0 || step === steps[0] || step === steps.at(-1)) ? undefined : step;
}
/** Where a handle stands for a picture: 1 at its last step, 0 at nought, -1 at its first. */
export const standsAt = ({ steps }: Pick<HandleWord, "steps">, at: number): number => { const first = steps[0]!, last = steps.at(-1)!; return at > 0 && last > 0 ? Math.min(1, at / last) : at < 0 && first < 0 ? -Math.min(1, at / first) : 0; };

export class InHand {
  /** The steps asked for that are not answered yet, one sent after the other; the last one done, until the train says where its handle stands. */
  private waits: { step: number }[] = []; private last = Promise.resolve(); private put?: { at: number; until: number }; private answer = ""; private answerUntil = 0;
  private constructor(private readonly line: Line, private readonly joined: Joined, private readonly visuals: Visuals | undefined, private readonly word: HandleWord | undefined, /** Whether the role may put the handle. */ readonly mine: boolean, private readonly buttons: readonly Button[]) {}
  /** The day and hour the session's time 0 stands for, with its zone, as "/" told it last; nothing where the scenario has no day. */
  private date?: string; private looked = 0; private looks = false; private was = 0;
  private async day() { this.looks = true; this.looked = performance.now(); const { session, cab } = this.joined, a = await this.line.send({ do: "look", session, from: cab, component: "/" }).catch((): Answer => ({ done: false })); this.looks = false; if (!a.done) return; const date = (a.seen as { readonly session?: { readonly date?: Data } } | null | undefined)?.session?.date; this.date = typeof date === "string" && Number.isFinite(Date.parse(date)) ? date : undefined; }
  /** Looks at "/" again when the session is told an earlier time than before, and else once a minute. */
  private keeps(time: number) { if (!this.looks && (time < this.was || performance.now() - this.looked > EVERY)) void this.day(); this.was = time; }
  /** Looks once at the train the role is in: what its visual says of a handle, and what the role may request of it. */
  static async open(line: Line, joined: Joined): Promise<InHand> {
    const { session, cab, vehicle } = joined, a = await line.send({ do: "look", session, from: cab, component: vehicle }), seen = a.done && typeof a.seen === "object" && a.seen !== null && !Array.isArray(a.seen) ? a.seen as Use & { name?: string } : undefined, held = seen && allIn(vehicle, (({ name: _, ...use }) => use)(seen)).get(vehicle);
    const visuals = held?.of === undefined ? undefined : await line.visuals(held.of), acts = held?.of === undefined ? undefined : await line.actions(held.of), word = handleOf(visuals, acts), mine = word !== undefined && (held?.["may be requested"] ?? []).includes(word.action);
    const buttons = mine ? offeredOf(held, acts).slice(0, KEYS.length).map((action, k): Button => ({ id: `does ${k + 1}`, action, label: action[0]!.toUpperCase() + action.slice(1), key: KEYS[k]! })) : [];
    const hand = new InHand(line, joined, visuals, word, mine, buttons); await hand.day(); return hand;
  }
  /** What the train tells now for a thing of the picture, by that thing's name; nothing where it is not set or the visual does not follow it. */
  private of(held: Held | undefined, what: string): Data | undefined { const name = followedOf(this.visuals, what); return name === undefined || !held ? undefined : dataOf(held, name); }
  /** The step the train says its handle stands at. */ private told(held: Held | undefined): number | undefined { const at = this.of(held, "handle"); return typeof at === "number" ? at : undefined; }
  /** Where the handle stands for the person: the last step asked for while a request is under way, the last done until the train tells it, or else what the train tells. */
  private at(held: Held | undefined): number | undefined { const told = this.told(held); if (this.put && (performance.now() > this.put.until || told === this.put.at)) this.put = undefined; return this.waits.at(-1)?.step ?? this.put?.at ?? told; }
  /** Where the handle stands for the picture, -1 to 1, whoever has it. */
  lever(held: Held | undefined): number { const at = this.at(held); return this.word && at !== undefined ? standsAt(this.word, at) : 0; }
  /** The handle as the page gives it into the hands (../bodies.ts `Aboard.takes`); nothing for a role that may not put it. */
  handle(held: Held | undefined): Handle | undefined {
    const word = this.word; if (!word || !this.mine) return undefined; const at = this.at(held);
    return { at: at === undefined ? 0 : standsAt(word, at), says: at === undefined ? "" : String(at), ...(word.means ? { means: word.means } : {}), keys: this.buttons.map(({ id, label, key }) => ({ id, label, key })) };
  }
  /** What stands on the two screens before the driver. `time`: the session's time now, as last told. */
  desk(held: Held | undefined, time?: number): Desk | undefined { if (time !== undefined) this.keeps(time); return held ? screensOf((what) => this.of(held, what), time === undefined ? undefined : { now: time, ...(this.date === undefined ? {} : { date: this.date }) }) : undefined; }
  /** What stands over the picture: the answer to what a hand asked, for a while, or else what the train's devices say for as long as they say it. */
  said(held: Held | undefined): string { if (performance.now() < this.answerUntil) return this.answer; const s = this.of(held, "said"); return typeof s === "string" ? s : ""; }
  private tell(text: string) { this.answer = text; this.answerUntil = performance.now() + STAYS * 1000; }
  private request(action: string, sent?: { [name: string]: number }): Promise<Answer> { const { session, cab, vehicle } = this.joined; return this.line.request(session, cab, vehicle, action, sent).catch((): Answer => ({ done: false, why: "The request did not reach the session." })); }
  /** What a hand asks for (../bodies.ts `Aboard.asks`): "up" or "down", a step of the handle, or one of its keys by its id. `held`: the train as the look
   *  tells it now; `isHeld`: the step comes of a key held on. */
  asks(does: string, held: Held | undefined, isHeld = false) {
    const word = this.word; if (!word || !this.mine) return;
    if (does === "up" || does === "down") {
      if (isHeld && this.waits.length) return; const from = this.waits.at(-1)?.step ?? this.told(held), step = from === undefined ? undefined : stepped(word, from, does === "up" ? 1 : -1, isHeld); if (step === undefined) return;
      const one = { step }; this.waits.push(one);
      this.last = this.last.then(async () => { if (!this.waits.includes(one)) return; const a = await this.request(word.action, { [word.sends]: step }); if (a.done) { this.waits = this.waits.filter((w) => w !== one); this.put = { at: step, until: performance.now() + PUT }; } else { this.waits = []; this.put = undefined; this.tell(saidBy(a)); } });
      return;
    }
    const button = this.buttons.find((b) => b.id === does); if (button) void this.request(button.action).then((a) => this.tell(saidBy(a)));
  }
}
