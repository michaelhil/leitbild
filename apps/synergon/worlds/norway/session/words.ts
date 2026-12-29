// What a look held open tells, as words: at each moment of the session's time, every component that this page can draw. And which two of them the
// picture lies between now (./between.ts). Nothing is drawn in here and nothing decided: a way of looking on (./along.ts) draws what this hands it.
import { createMoment } from "./between.ts"; import type { Line, Visuals, Watch } from "./line.ts"; import { momentOf, nearOf, roadsOf, shownOf, type Shown, withNear } from "./visual.ts";

/** Words kept at most; steps the picture goes on past the last word at most, while answers still come. */ const MOST = 40, ON = 3;
/** What a look told at one moment of the session's time. */
export interface Word { time: number; all: Shown[] }
/** The two words a picture lies between, and how far from the first to the second: past 1 it goes on from them as they went. */
export interface Between { a: Word; b: Word; part: number }
/** `part` of the way from where something stood at one word to where it stood at the next; nothing where neither names it. */
export function placed(name: string, { a, b, part }: Between): Shown | undefined {
  const p = a.all.find((s) => s.name === name), q = b.all.find((s) => s.name === name) ?? p, from = p ?? q; if (!from || !q) return undefined;
  let d = q.place.yaw - from.place.yaw; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; const on = (x: number, y: number) => x + (y - x) * part;
  return { ...q, speed: on(from.speed, q.speed), place: { east: on(from.place.east, q.place.east), north: on(from.place.north, q.place.north), yaw: from.place.yaw + d * part } };
}

export class Words {
  private watch?: Watch; private readonly visuals = new Map<string, Visuals | undefined>(); private readonly asked = new Set<string>(); private heard: Word[] = []; private moment = createMoment(() => this.behind); private last = 0;
  /** The edition of the map an engine reads its roads from, once a visual has named one (./visual.ts roadsOf). */ roads?: string;
  /** `behind`: real seconds the picture is behind the newest time told; `steps`: the component whose engine's steps the moments are counted in. */
  constructor(private readonly line: Line, private readonly behind: number, private readonly steps: () => string | undefined) {}
  get is() { return this.watch?.is ?? "over"; } get why() { return this.watch?.why; } get newest() { return this.heard.at(-1); }
  /** Every component the look holds now, for whoever draws more of them than their bodies (./ground.ts, ./sayings.ts). */ get held() { return this.watch?.components; }
  /** Whether the visuals of everything the look holds have come: until then what is told is not all that is drawn and heard. */ get whole() { return !!this.watch && [...this.watch.components.values()].every((c) => c.of === undefined || this.visuals.has(c.of)); }
  /** The visuals of a definition, once they have come: nothing while they are asked for, null where it has none. */ visualsOf = (of: string) => this.visuals.has(of) ? this.visuals.get(of) ?? null : undefined;
  /** The look of a role is held open from here on; what was held before is let go. */
  async open(session: string, role: string) { this.close(); const mine = this.moment; const watch = await this.line.watch(session, role, () => this.hear()); if (mine !== this.moment) return watch.close(); this.watch = watch; }
  close() { this.watch?.close(); this.watch = undefined; this.heard = []; this.moment = createMoment(() => this.behind); this.last = 0; }
  private hear(again = false) {
    const w = this.watch; if (!w || w.is !== "open") return; const now = performance.now(), seen: Shown[] = [], near: Shown[] = []; let mine: Visuals | undefined; const steps = this.steps(); if (!again) this.last = now;
    for (const held of w.components.values()) {
      if (held.of === undefined) continue; if (!this.visuals.has(held.of)) { if (!this.asked.has(held.of)) { const of = held.of; this.asked.add(of); void this.line.visuals(of).then((v) => { this.visuals.set(of, v); this.hear(true); }); } continue; }
      const v = this.visuals.get(held.of); this.roads ??= roadsOf(v); const s = shownOf(held, v); near.push(...nearOf(held, v)); if (!s) continue; seen.push(s); if (held.name === steps) mine = v;
    }
    const all = withNear(seen, near);
    // visuals that came after the word: the same moment again with what they show. In a session that stands no answer follows that would say it
    const newest = this.heard.at(-1); if (again && newest) { newest.all = all; return; }
    const time = momentOf(mine, w.time), heard = this.moment.hear(time, now / 1000); if (heard === false) return; if (heard === "anew") this.heard = [];
    // of one moment what was told last is so
    if (this.heard.at(-1)?.time === time) this.heard[this.heard.length - 1] = { time, all }; else { this.heard.push({ time, all }); if (this.heard.length > MOST) this.heard.shift(); }
  }
  /** The two words the picture lies between now; nothing before the first. */
  between(now = performance.now()): Between | undefined {
    const all = this.heard; if (!all.length) return undefined; const t = this.moment.at(now / 1000) ?? all[0]!.time; while (all.length > 2 && all[1]!.time <= t) all.shift();
    const a = all[0]!, b = all[1] ?? a, step = b.time - a.time; return { a, b, part: b === a || step <= 0 ? 0 : Math.max(0, Math.min(now - this.last < 250 ? ON : 1, (t - a.time) / step)) };
  }
}
