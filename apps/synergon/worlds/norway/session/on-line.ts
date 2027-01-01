// Looking out of a train of a session of the scenario model. The page has taken a role in the train, its cab or a seat. The train's "3d" visual
// follows a sight: every body on the line in reach, the lamps and the barriers. A component in the train tells how the track lies, a stretch at a
// time. Both are what the page's own told line is made of (../course.ts, ../bodies.ts), which draws the track, the trains and what stands beside it,
// and `Aboard` is the way of being in one. A role that may drive the train has its levers in its hands, and the cab shows what the train tells of its
// screens and says (./in-hand.ts); a role that only rides reads the same and requests nothing of the train.
//
// The first stretch is asked before the first picture, since the ground is built with the line laid in it. More is asked when little track is known after the one
// the train's front is on. A stretch is dropped once the train's front is two stretches on from it: the one just behind stays. Ground that was already built does not learn of a stretch that came
// later: there the track lies on the ground as it was.
import { Aboard, Bodies, sightIn } from "../bodies.ts"; import { Chase } from "../chase.ts"; import { Course, courseIn, type CourseWord } from "../course.ts"; import type { FolkFiles } from "../folk.ts"; import type { World } from "../world.ts";
import { Listening, saidOf, type OfTime } from "./hears.ts"; import { InHand } from "./in-hand.ts"; import type { Joined } from "./join.ts"; import { saidBy, type Held, type Line, type Watch } from "./line.ts";

/** m of track known after the one the train's front is on: with less, the next stretch is asked for. ms until a stretch that did not come is asked for again. */
export const AHEAD = 8000; const AGAIN = 10_000;
/** How many of the first stretches lie behind for good: all before the one just behind the stretch the track `on` is in. None where that track is in none. */
export function behind(on: unknown, stretches: readonly (readonly string[])[]): number { const k = typeof on === "string" ? stretches.findIndex((s) => s.includes(on)) : -1; return Math.max(0, k - 1); }
/** What a session says can be seen from a train, in the form the page's told line reads (../bodies.ts `sightIn`): who looks is the body the sight calls its own. */
export function framedSight(sight: unknown): object | undefined { const s = sight as { own?: unknown } | null | undefined; return s && typeof s === "object" && !Array.isArray(s) && typeof s.own === "string" ? { ...s, type: "set", eye: { from: "body", body: s.own, sound: true } } : undefined; }
/** Whether more of the line is wanted. `on`: the track the train's front is on, as the train says it; `order`: the tracks known, in the order a train
 *  runs over them, as the stretches named them; `long`: metres of one. That order holds every track of the line, also a second track and the side
 *  tracks of a station that the train never uses, so the metres of track after the one the front is on are more than the line that is known: hence
 *  a reach of some kilometres. More is wanted where less than `reach` of track comes after it, or it is not known. A train that says no track asks
 *  for nothing. */
export function wantsMore(on: unknown, order: readonly string[], long: (track: string) => number, reach = AHEAD): boolean {
  if (typeof on !== "string" || !on) return false; const k = order.indexOf(on); if (k < 0) return true;
  let left = 0; for (let i = k + 1; i < order.length && left < reach; i++) left += long(order[i]); return left < reach;
}
/** A stretch of the line as its component tells it, from the track named or from where the train is. */
async function stretch(line: Line, { session, cab, tells, track }: Joined, from?: string): Promise<{ word: CourseWord; next?: string }> {
  const a = await line.request(session, cab, tells!, track!, from === undefined ? undefined : { from }); if (!a.done) throw new Error(saidBy(a));
  const told = a.tells as { next?: unknown } | null | undefined, word = told && typeof told === "object" ? courseIn({ ...told, type: "line" }) : undefined; if (!word) throw new Error("The session told a track that this page cannot read.");
  return { word, ...(typeof told!.next === "string" ? { next: told!.next } : {}) };
}

export class OnLine {
  /** The way of being in the train: its foremost cab, or behind it. */ readonly way = new Aboard(new Chase(false, [.5, -.12], 40)); readonly bodies: Bodies;
  private watch?: Watch; private readonly stretches: string[][]; private asking = false; private askedAt = -Infinity; private heard = 0;
  /** The train as the look told it last. */ private train?: Held;
  /** Whether the session's time runs or stands, or no word of it comes: the picture says so. */ private readonly time = new Listening(() => this.ofTime());
  private constructor(private readonly line: Line, readonly joined: Joined, first: CourseWord, private next: string | undefined, private readonly hand: InHand, people?: FolkFiles) { this.bodies = this.way.bodies = new Bodies(new Course(first), people); this.stretches = [Object.keys(first.tracks)]; this.way.takes(hand.handle(undefined)); this.way.feels = (at) => hand.levers?.feels(at); }
  /** The line as it was told first: the ground is built with it (../builder.ts `Start`). */ get word() { return this.bodies.course.word; }
  /** For whoever measures. */ get figures() { return { tracks: this.bodies.course.tracks.size, stretches: this.stretches.length, more: this.next !== undefined, sights: this.heard, seat: this.bodies.seat, is: this.watch?.is ?? "closed", hand: this.hand.mine, handle: this.hand.handle(this.train), lever: this.hand.lever(this.train), desk: this.way.desk, said: this.way.said, word: this.way.word }; }
  /** Asks the first stretch of the line. */
  static async open(line: Line, joined: Joined, people?: FolkFiles): Promise<OnLine> { const [{ word, next }, hand] = await Promise.all([stretch(line, joined), InHand.open(line, joined)]); return new OnLine(line, joined, word, next, hand, people); }
  /** The role's look is held open; with the first sight the page is told where on the line the train is. */
  async begin(): Promise<{ east: number; north: number }> {
    const { session, cab } = this.joined; this.watch?.close(); this.watch = await this.line.watch(session, cab, () => this.hear());
    for (const until = performance.now() + 8000; ;) {
      const at = this.bodies.seat === undefined ? undefined : this.bodies.spot(this.bodies.seat); if (at) return { east: at.e, north: at.n };
      if (this.watch.is === "over") throw new Error(this.watch.why ?? "The role is no longer yours."); if (performance.now() > until) throw new Error("The session has not said where on the line the train is.");
      await new Promise((r) => setTimeout(r, 20));
    }
  }
  step(world: World, dt: number) { if (this.watch) this.way.word = saidOf(this.time.hears(this.watch.is), this.watch); this.bodies.step(world, dt, this.way.inside); }
  /** One look at "/", which tells every role the time and how fast it runs. */
  private async ofTime(): Promise<OfTime> {
    const { session, cab } = this.joined, a = await this.line.send({ do: "look", session, from: cab, component: "/" }), of = a.done ? (a.seen as { readonly session?: { readonly speed?: unknown; readonly time?: unknown } } | null | undefined)?.session : undefined;
    return typeof of?.speed === "number" && typeof of.time === "number" ? { speed: of.speed, time: of.time } : undefined;
  }
  close() { this.hand.levers?.off(); this.watch?.close(); this.watch = undefined; }
  private hear() {
    const w = this.watch; if (w?.is === "open") this.time.told(w.time); const train = this.train = w?.is === "open" ? w.components.get(this.joined.vehicle) : undefined, says = train?.variables, sight = sightIn(framedSight(says?.[this.joined.sight!]), this.bodies.course); if (sight) { this.bodies.hear(sight); this.heard++; }
    this.way.takes(this.hand.handle(train)); this.way.lever = this.hand.lever(train); this.way.desk = this.hand.desk(train, w?.time); this.way.said = this.hand.said(train);
    const on = this.joined.on === undefined ? undefined : says?.[this.joined.on]; for (let gone = behind(on, this.stretches); gone > 0; gone--) this.bodies.drop(this.stretches.shift()!);
    if (this.next !== undefined && !this.asking && performance.now() - this.askedAt > AGAIN && wantsMore(on, this.stretches.flat(), (id) => this.bodies.course.tracks.get(id)?.long ?? 0)) void this.more();
  }
  private async more() {
    this.asking = true; this.askedAt = performance.now();
    try { const { word, next } = await stretch(this.line, this.joined, this.next); this.bodies.take(word); this.stretches.push(Object.keys(word.tracks)); this.next = next; this.askedAt = -Infinity; }
    catch { /* asked for again after a while */ }
    finally { this.asking = false; }
  }
}
