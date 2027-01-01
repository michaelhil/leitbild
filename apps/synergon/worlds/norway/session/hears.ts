// Whether the time of a session runs, stands, or nothing is known of it. A session whose time stands tells nothing, and neither does a line that is
// dead: whoever only listens cannot tell the two apart. So the page asks. As long as a later time is told now and then, the time runs. When none came
// for a while, the page looks once at "/", which tells every role how fast the time runs, and looks again every few seconds while it stays quiet.
// "It stands" holds only while the look is open, the last question was answered, and the answer names no time the look has not told: an answer from
// before the line was lost says nothing any more. No page, no session and no engine is known here, so a test can hold the clock.
import type { Watch } from "./line.ts";

export type Hears = "runs" | "stands" | "no word";
/** What a look at "/" says of the time: how fast it runs, and what it is. Nothing: no answer, or a refusal. */
export type OfTime = { readonly speed: number; readonly time: number } | undefined;

/** ms. QUIET: so long after the last later time the page asks; that is sooner than SILENT, so that the answer is there when the picture has to say something.
 *  AGAIN: from one question to the next while it stays quiet. ANSWERS: a question that has no answer by then has none. */
export const QUIET = 1000, SILENT = 1500, AGAIN = 4000, ANSWERS = 3000;

export class Listening {
  private time = -Infinity; private later = -Infinity; private next = 0; private stands = false; private asked?: { readonly at: number };
  constructor(private readonly ask: () => Promise<OfTime>, private readonly clock: () => number = () => performance.now()) {}
  /** The look told something; `time`: the session's time in it. The same time again is no sign that it runs: a request is told while it stands, too. */
  told(time: number) { if (time === this.time) return; this.time = time; this.later = this.clock(); this.forget(); }
  /** What was asked and answered before says nothing any more. */
  private forget() { this.stands = false; this.asked = undefined; this.next = 0; }
  /** What is known now; asks where that is needed. `look`: how the look that is held open is. Called with each picture. */
  hears(look: Watch["is"]): Hears {
    if (look !== "open") { this.forget(); return "no word"; }
    const now = this.clock(), quiet = now - this.later;
    if (this.asked && now - this.asked.at > ANSWERS) { this.asked = undefined; this.stands = false; }
    if (quiet > QUIET && !this.asked && now >= this.next) {
      const one = this.asked = { at: now }; this.next = now + AGAIN;
      const answered = (a: OfTime) => { if (this.asked !== one) return; this.asked = undefined; this.stands = a !== undefined && a.speed === 0 && a.time === this.time; };
      this.ask().then(answered, () => answered(undefined));
    }
    return quiet <= SILENT ? "runs" : this.stands ? "stands" : "no word";
  }
}

/** What stands over the picture of that; nothing while the time runs. What the look says of itself goes first, in the words of the page's other ways (./way.ts). */
export const saidOf = (hears: Hears, look: Pick<Watch, "is" | "why">): string =>
  look.is === "over" ? look.why ?? "The role is no longer yours."
    : look.is === "broken" ? "The way to the server of the sessions is lost; it is tried again."
    : hears === "stands" ? "The session is paused." : hears === "no word" ? "No word from the session. The picture stands still." : "";
