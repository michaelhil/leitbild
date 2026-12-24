// Where the seconds of a go went, from the page's timing marks (../trace.ts), and frame times as figures: plain arithmetic that needs no
// browser, so that it is tested without one (./timing.test.ts). `lab.timing()` and `lab.frames()` (./lab.ts) hand their marks to it.
import type { Ev } from "../trace.ts";

const sec = (ms: number) => Math.round(ms) / 1000;
/** How much of an event lies between a and b, as a share of its own length (1 for an instant inside). */
const share = (e: Ev, a: number, b: number) => { const s = Math.max(e.s, a), t = Math.min(e.e, b); return e.e > e.s ? Math.max(0, t - s) / (e.e - e.s) : e.s >= a && e.s <= b ? 1 : 0; };
/** Milliseconds of the events between a and b, each counted for the part of it that lies there. */
const inside = (l: Ev[], a: number, b: number) => l.reduce((t, e) => t + (e.e - e.s) * share(e, a, b), 0);
/** Milliseconds between a and b covered by at least one of the events (events that run at the same time count once). */
const covered = (l: Ev[], a: number, b: number) => { const iv = l.map((e) => [Math.max(e.s, a), Math.min(e.e, b)] as const).filter(([s, t]) => t > s).sort((p, q) => p[0] - q[0]); let total = 0, s0 = 0, e0 = -Infinity; for (const [s, t] of iv) { if (s > e0) { if (e0 > s0) total += e0 - s0; s0 = s; e0 = t; } else e0 = Math.max(e0, t); } return e0 > s0 ? total + e0 - s0 : total; };

/** Where one stretch of a go went: builders' thread-seconds by part, `wall`: seconds that waits on files took (they overlap with work), the page's own seconds by part. */
export interface Parts { builders: Record<string, number>; busy: number[]; wall: Record<string, number>; page: Record<string, number> }
export function partsOf(ev: Ev[], a: number, b: number): Parts {
  const of = (k: string, by?: number) => ev.filter((e) => e.k === k && (by === undefined || e.by === by)), builders: Record<string, number> = {}, add = (r: Record<string, number>, k: string, ms: number) => { if (ms > 0) r[k] = (r[k] ?? 0) + ms; };
  const crew = [...new Set(ev.filter((e) => e.by !== undefined).map((e) => e.by!))].sort((p, q) => p - q), busy: number[] = [];
  for (const by of crew) {
    // a square's making waits for its heights (other work of the same builder may run meanwhile); its own thread time is the rest
    const heights = of("open.heights", by), made = of("make", by).map((m) => { const waits = heights.filter((h) => h.sq === m.sq && h.s >= m.s && h.e <= m.e); return { m, cpu: (m.e - m.s) * share(m, a, b) - inside(waits, a, b) }; });
    let mine = 0; const put = (k: string, ms: number) => { add(builders, k, ms); mine += ms; };
    put("squares: make", made.reduce((t, x) => t + Math.max(0, x.cpu), 0));
    for (const { m } of made) for (const [lap, ms] of Object.entries(m.x ?? {})) if (lap !== "survey") add(builders, "make: " + lap, ms * share(m, a, b));
    put("squares: plan", inside(of("open.plan", by), a, b));
    // packing and sending a square: from the end of its plan to the end of its opening
    put("squares: pack and send", of("open", by).reduce((t, o) => { const p = of("open.plan", by).find((q) => q.sq === o.sq && q.s >= o.s && q.e <= o.e); return p ? t + inside([{ k: "", s: p.e, e: o.e }], a, b) : t; }, 0));
    for (const p of of("piece", by)) { const f = share(p, a, b); put(`pieces: level ${p.n}`, (p.e - p.s) * f); for (const [lap, ms] of Object.entries(p.x ?? {})) add(builders, "piece: " + lap, ms * f); }
    put("pieces: send", inside(of("send.piece", by), a, b));
    busy.push(Math.round(mine / (b - a) * 100) / 100);
  }
  const wall: Record<string, number> = {}; add(wall, "squares: facts", covered(of("open.facts"), a, b)); add(wall, "squares: heights", covered(of("open.heights"), a, b)); add(wall, "height tiles: fetch", covered(of("net.height"), a, b)); add(wall, "textures: painted beside the page", covered(of("textures"), a, b));
  const page: Record<string, number> = {}; add(page, "world", inside(of("world.make"), a, b)); add(page, "textures: to the graphics card", inside(of("world.textures"), a, b));
  add(page, "drive: wait for the car and its roads", inside(of("drive.wait"), a, b)); add(page, "street engine", inside(of("drive.street"), a, b));
  add(page, "take squares", inside(of("take.opened"), a, b)); add(page, "take pieces", inside(of("take.piece"), a, b)); add(page, "draw", inside(of("draw"), a, b));
  const round = (r: Record<string, number>) => Object.fromEntries(Object.entries(r).sort((p, q) => q[1] - p[1]).map(([k, v]) => [k, sec(v)]));
  return { builders: round(builders), busy, wall: round(wall), page: round(page) };
}

/** The figures of the last go among the marks: seconds from the pick to the first picture and to settled (`settledAt`, on the marks' clock;
 *  undefined: not yet), the steps before the first picture, and where the seconds went before it and after it. */
export function timingOf(ev: Ev[], settledAt?: number) {
  const go = ev.filter((e) => e.k === "go.start").at(-1); if (!go) throw new Error("no go among the marks: go somewhere first");
  const G0 = go.s, mine = ev.filter((e) => e.e >= G0), at = (k: string) => mine.find((e) => e.k === k)?.e, F = at("go.first"); if (F === undefined) throw new Error("the first picture of the last go has not stood yet");
  const S = settledAt !== undefined && settledAt >= F ? settledAt : undefined, steps: Record<string, number> = {}; let last = G0;
  for (const [k, name] of [["go.world", "make the world"], ["go.spot", "the square under the spot stands"], ["go.road", "the road's square stands and the road is found"], ["go.begun", "the way begins"], ["go.framed", "what the hands wait for stands"], ["go.first", "first draw"]] as const) { const t = at(k); if (t !== undefined) { steps[name] = sec(t - last); last = t; } }
  const before = (k: string, t: number) => mine.filter((e) => e.k === k && e.s >= G0 && e.e <= t).length, levels = (t: number) => [0, 1, 2].map((n) => mine.filter((e) => e.k === "piece" && e.n === n && e.s >= G0 && e.e <= t).length);
  const end = S ?? Math.max(...mine.map((e) => e.e));
  const L = at("go.land"); return { ...(L === undefined ? {} : { /** The land out to the horizon was in the picture, from over the place. */ land: sec(L - G0) }), firstPicture: sec(F - G0), settled: S === undefined ? null : sec(S - G0), steps, toFirst: partsOf(mine, G0, F), firstToSettled: S === undefined ? null : partsOf(mine, F, S),
    squares: { beforeFirst: before("open", F), all: before("open", end) }, pieces: { beforeFirst: levels(F), all: levels(end) }, heightTiles: before("net.height", end), ...(before("kept", end) ? { kept: before("kept", end), note: "scenery was handed over as kept, not made: these are no start-up figures (serve and run with --fresh)" } : {}) };
}
export type Timing = ReturnType<typeof timingOf>;

/** The parts that stand for the three stages a start-up goes through, before the first picture: builders making squares, builders making
 *  pieces (thread-seconds of all builders), and the page's own work (seconds of its one thread). Largest first. */
export function biggest(t: Timing, n = 3): [string, number][] {
  const p = t.toFirst, sum = (r: Record<string, number>, pre: string) => Object.entries(r).filter(([k]) => k.startsWith(pre)).reduce((s, [, v]) => s + v, 0);
  const all: [string, number][] = [["make squares", sum(p.builders, "squares: ")], ["make pieces", sum(p.builders, "pieces: ")], ["world", p.page["world"] ?? 0], ["street engine", p.page["street engine"] ?? 0], ["first draw", t.steps["first draw"] ?? 0], ["take squares and pieces", (p.page["take squares"] ?? 0) + (p.page["take pieces"] ?? 0)]];
  return all.map(([k, v]): [string, number] => [k, Math.round(v * 100) / 100]).sort((a, b) => b[1] - a[1]).slice(0, n);
}

/** Frame times (ms between pictures) as the middle, the 95th percentile (the time 95 of 100 frames are as fast as or faster than), the worst and how many. */
export function frameFigures(gaps: number[]) {
  if (!gaps.length) return { middle: 0, p95: 0, worst: 0, count: 0 };
  const s = [...gaps].sort((a, b) => a - b), at = (q: number) => s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]!, r = (v: number) => Math.round(v * 10) / 10;
  return { middle: r(s.length % 2 ? s[s.length >> 1]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2), p95: r(at(.95)), worst: r(s.at(-1)!), count: s.length };
}
/** The middle of some numbers. */
export const middle = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s.length % 2 ? s[s.length >> 1]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2 : NaN; };
