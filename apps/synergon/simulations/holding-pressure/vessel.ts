// Water and steam shut in one upright vessel, and the wall round them: what they do when water is pushed in or drawn out, when they are heated,
// sprayed or let off. Steam, the water that was there and cooler water that came in below it each have a heat of their own, so that they need
// not agree: that they do not is what a pressurizer lives on. No number of a real vessel stands here: all arrive as values. Pressures in MPa,
// heats in kJ/kg, powers in kW, the rest SI.

import { line } from "../plant-run.ts";

/** Values of water and steam: lists, each rising or falling along with the first of its group. */
export interface Table {
  readonly p: readonly number[]; readonly t: readonly number[]; readonly hw: readonly number[]; readonly hs: readonly number[]; readonly ds: readonly number[]; readonly tHot: readonly number[]; readonly dHot: readonly number[];
  readonly h: readonly number[]; readonly th: readonly number[]; readonly d: readonly number[]; readonly dMore: readonly number[];
}
/** What the wall is made of and how fast heat goes into it. `change`: where steam turns to water or water boils on it; `calm`: where water only
 *  stands at it; `dry`: where steam does. In kW/(m2.K). */
export interface Wall { thick: number; conducts: number; holds: number; change: number; calm: number; dry: number }
/** `stirs`: kg of pool water that a kilogram of spray, falling into it, brings up to the steam. */
export interface Shape { room: number; across: number; wall: Wall; loses: number; stirs: number }
/** What crosses the edge of the vessel now: water in (or out, below 0) at the bottom and its heat, spray and its heat, kW of the heaters, and kg/s let off at the top. */
export interface Edge { surge: number; surgeHeat: number; spray: number; sprayHeat: number; heaters: number; vent: number }

/** The hot steam of the table holds this much more than boiling steam, and the pressed water stands under this much more. `BOILS`: seconds in which
 *  water that is too hot for its pressure has boiled down to it. `COVERS`: from this share of the water on, the cooler water covers the heaters. */
const HOTTER = 100, PRESSED = 2, CELLS = 30, LAYERS = 6, GROWS = 1.6, NONE = 1e-6, BOILS = .5, COVERS = .05;
/** Where a value lies in a list: looked up once for the lists that belong together. */
const place = (x: number, xs: readonly number[]) => { let lo = 0, hi = xs.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m]! <= x) lo = m; else hi = m; } return { i: lo, f: (x - xs[lo]!) / (xs[lo + 1]! - xs[lo]!) }; };
const on = (at: { i: number; f: number }, ys: readonly number[]) => ys[at.i]! + (ys[at.i + 1]! - ys[at.i]!) * at.f;

export const boiling = (w: Table, p: number) => { const a = place(p, w.p); return { t: on(a, w.t), water: on(a, w.hw), steam: on(a, w.hs), density: on(a, w.ds), hotT: on(a, w.tHot), hotDensity: on(a, w.dHot) }; };
/** Room a kilogram of water takes, m3, and its temperature: from the heat it holds and the pressure it stands under. */
export const water = (w: Table, h: number, p: number) => { const a = place(h, w.h), d = on(a, w.d), base = h < w.hw[0]! ? w.p[0]! : line(h, w.hw, w.p); return { v: 1 / (d + (on(a, w.dMore) - d) / PRESSED * (p - base)), t: on(a, w.th) }; };
export const steam = (w: Table, h: number, p: number) => { const b = boiling(w, p), f = (h - b.steam) / HOTTER; return { v: 1 / b.density + f * (1 / b.hotDensity - 1 / b.density), t: b.t + f * (b.hotT - b.t) }; };

interface Lump { m: number; h: number }
const give = (to: Lump, m: number, h: number) => { if (m > 0) { to.h = (to.m * to.h + m * h) / (to.m + m); to.m += m; } };
export class Vessel {
  p: number; steam: Lump; upper: Lump; lower: Lump = { m: 0, h: 0 };
  /** What has gone in less what has come out, kg and kJ: the sums are held to it. */
  gainedMass = 0; gainedHeat = 0;
  private readonly wall: Float64Array; private readonly thick: number[]; private readonly high: number; private readonly face: number[]; private readonly skin: number;
  constructor(readonly w: Table, readonly s: Shape, start: { p: number; full: number; wallHotter?: number }) {
    const b = boiling(w, start.p), end = Math.PI / 4 * s.across ** 2; this.p = start.p; this.high = s.room / end;
    this.steam = { m: s.room * (1 - start.full) * b.density, h: b.steam }; this.upper = { m: s.room * start.full / water(w, b.water, start.p).v, h: b.water };
    // thin layers inside, where the heat goes in; the first and the last ring have the ends of the vessel with them
    const parts = Array.from({ length: LAYERS }, (_, i) => GROWS ** i), sum = parts.reduce((a, x) => a + x, 0); this.thick = parts.map((x) => x / sum * s.wall.thick);
    this.face = Array.from({ length: CELLS }, (_, i) => Math.PI * s.across * this.high / CELLS + (i === 0 || i === CELLS - 1 ? end : 0)); this.skin = this.face.reduce((a, x) => a + x, 0);
    this.wall = new Float64Array(CELLS * LAYERS).fill(b.t + (start.wallHotter ?? 0));
  }
  /** Share of the room that is water, and that is the cooler water below. */
  get full() { return Math.min(1, this.roomOf(this.upper) + this.roomOf(this.lower)); }
  get cool() { return Math.min(1, this.roomOf(this.lower)); }
  get mass() { return this.steam.m + this.upper.m + this.lower.m; }
  /** Heat in water, steam and wall, kJ. */
  get energy() {
    let e = this.steam.m * this.steam.h + this.upper.m * this.upper.h + this.lower.m * this.lower.h - this.p * 1000 * this.s.room;
    for (let i = 0; i < CELLS; i++) for (let j = 0; j < LAYERS; j++) e += this.wall[i * LAYERS + j]! * this.face[i]! * this.thick[j]! * this.s.wall.holds; return e;
  }
  temperatures() { const b = boiling(this.w, this.p); return { steam: this.steam.m > NONE ? steam(this.w, this.steam.h, this.p).t : b.t, upper: water(this.w, this.upper.h, this.p).t, lower: this.lower.m > 0 ? water(this.w, this.lower.h, this.p).t : undefined, boils: b.t }; }
  private roomOf(x: Lump) { return x.m > 0 ? x.m * water(this.w, x.h, this.p).v / this.s.room : 0; }

  step(dt: number, e: Edge) {
    const { w, steam: S, upper: U, lower: L } = this, b = boiling(w, this.p), latent = b.steam - b.water;
    // what comes in and goes out; what is not there cannot go
    const take = (kg: number, from: Lump[]) => { let left = kg; for (const x of from) { const m = Math.min(left, Math.max(0, x.m - NONE)); x.m -= m; left -= m; this.gainedMass -= m; this.gainedHeat -= m * x.h; } };
    if (e.surge > 0) { give(L, e.surge * dt, e.surgeHeat); this.gainedMass += e.surge * dt; this.gainedHeat += e.surge * dt * e.surgeHeat; } else take(-e.surge * dt, [L, U]);
    take(e.vent * dt, [S, U]);
    // each drop warms to boiling on its way down; the steam it takes the heat from turns to water and falls with it
    if (e.spray > 0) { const m = e.spray * dt, takes = Math.min(S.m / 2, m * Math.max(0, b.water - e.sprayHeat) / (S.h - b.water)); S.m -= takes; give(U, m + takes, (m * e.sprayHeat + takes * S.h) / (m + takes)); this.gainedMass += m; this.gainedHeat += m * e.sprayHeat;
      // and it breaks the surface, so that water from below meets the steam
      const more = Math.min(S.m / 2, m * this.s.stirs * Math.max(0, b.water - U.h) / (S.h - b.water)); S.m -= more; give(U, more, S.h); }
    // the heaters stand at the bottom: they warm what stands there
    if (e.heaters > 0) { const x = L.m > COVERS * U.m ? L : U; x.h += e.heaters * dt / x.m; this.gainedHeat += e.heaters * dt; }
    this.gainedHeat -= this.s.loses * dt; this.walls(dt, latent);
    // cooler water that has become as warm as the water above it no longer stays below
    if (L.m > 0 && (L.h >= U.h || U.m <= NONE)) { give(U, L.m, L.h); L.m = 0; }
    this.press();
    // water hotter than it can be under this pressure boils; steam cooler than it can be rains
    const now = boiling(w, this.p), rises = (x: Lump, m: number) => { x.h = (x.m * x.h - m * now.steam) / (x.m - m); x.m -= m; give(S, m, now.steam); };
    for (const x of [U, L]) if (x.m > 0 && x.h > now.water) rises(x, x.m * (x.h - now.water) / (now.steam - now.water) * Math.min(1, dt / BOILS));
    if (S.h < now.steam) { const m = S.m * (now.steam - S.h) / (now.steam - now.water); S.h = now.steam; S.m -= m; give(U, m, now.water); }
    this.press();
  }

  /** The pressure at which all of it just fills the room. Squeezing warms, giving way cools. */
  private press() {
    const { w, steam: S, upper: U, lower: L } = this, p0 = this.p, vs = steam(w, S.h, p0).v, vu = water(w, U.h, p0).v, vl = L.m > 0 ? water(w, L.h, p0).v : 0;
    const over = (p: number) => { const more = (p - p0) * 1000; return S.m * steam(w, S.h + vs * more, p).v + U.m * water(w, U.h + vu * more, p).v + (L.m > 0 ? L.m * water(w, L.h + vl * more, p).v : 0) - this.s.room; };
    let a = p0, fa = over(a), b = a, fb = fa, gap = p0 * 1e-5; const way = fa > 0 ? 1 : -1;
    for (let n = 0; n < 40 && fa * fb > 0; n++) { a = b; fa = fb; b = a + way * gap; fb = over(b); gap *= 3; }
    for (let n = 0; n < 60 && Math.abs(b - a) > 1e-10; n++) { const m = n % 3 ? a + (b - a) * fa / (fa - fb) : (a + b) / 2, fm = over(m); if (fm === 0) { a = b = m; break; } if (fm * fa > 0) { a = m; fa = fm; } else { b = m; fb = fm; } }
    const p = (a + b) / 2, more = (p - p0) * 1000; S.h += vs * more; U.h += vu * more; L.h += vl * more; this.p = p;
  }

  /** Heat between the wall and what stands at it, and through the wall. */
  private walls(dt: number, latent: number) {
    const { wall, thick, steam: S, upper: U, lower: L } = this, { conducts, holds, change, calm, dry } = this.s.wall, t = this.temperatures(), full = this.full * CELLS, cool = this.cool * CELLS, inner = thick[0]! / 2 / conducts, boils = t.upper > t.boils - 1; let falls = 0, rises = 0;
    const steps = thick.map((x) => x * holds / dt), passes = thick.map((x, j) => j + 1 < LAYERS ? conducts / ((x + thick[j + 1]!) / 2) : 0), lost = this.s.loses / this.skin, c = new Float64Array(LAYERS), d = new Float64Array(LAYERS);
    for (let i = 0; i < CELLS; i++) {
      // what stands at this ring: how much of it, how warm, and how fast it gives its heat
      const at = i * LAYERS, before = wall[at]!, wet = Math.max(0, Math.min(1, full - i)), below = Math.max(0, Math.min(wet, cool - i)), seethes = boils && before > t.boils, rains = before < t.boils, g = (share: number, rate: number) => share / (1 / rate + inner);
      const gc = below > 0 ? g(below, calm) : 0, gw = wet > below ? g(wet - below, seethes ? change : calm) : 0, gs = wet < 1 && S.m > NONE ? g(1 - wet, rains ? change : dry) : 0, tw = seethes ? t.boils : t.upper, ts = rains ? t.boils : t.steam;
      // all layers at once, each with the warmth its neighbours will have, so that thin ones may take long steps
      for (let j = 0; j < LAYERS; j++) {
        const inwards = j ? passes[j - 1]! : gc + gw + gs, side = steps[j]! + passes[j]! + inwards, warm = steps[j]! * wall[at + j]! + (j ? 0 : gc * (t.lower ?? 0) + gw * tw + gs * ts) - (j + 1 < LAYERS ? 0 : lost), rest = j ? side - inwards * c[j - 1]! : side;
        c[j] = passes[j]! / rest; d[j] = (warm + (j ? inwards * d[j - 1]! : 0)) / rest;
      }
      for (let j = LAYERS - 1; j >= 0; j--) wall[at + j] = d[j]! + (j + 1 < LAYERS ? c[j]! * wall[at + j + 1]! : 0);
      const skin = wall[at]!, kj = (rate: number, of: number) => rate * (of - skin) * this.face[i]! * dt;
      if (gc > 0) L.h -= kj(gc, t.lower!) / L.m;
      if (seethes) rises -= kj(gw, tw) / latent; else if (gw > 0) U.h -= kj(gw, tw) / U.m;
      if (rains) falls += kj(gs, ts) / latent; else if (gs > 0) S.h -= kj(gs, ts) / S.m;
    }
    const b = boiling(this.w, this.p); falls = Math.max(-U.m / 2, Math.min(falls, S.m / 2)); rises = Math.max(-S.m / 2, Math.min(rises, U.m / 2));
    // what steam and water give or take beyond the boiling point goes the same way, so that nothing is lost
    if (falls > 0) { give(U, falls, b.water); S.h = (S.m * S.h - falls * b.steam) / (S.m - falls); S.m -= falls; }
    if (rises > 0) { U.h = (U.m * U.h - rises * b.water) / (U.m - rises); U.m -= rises; give(S, rises, b.steam); }
  }
}
