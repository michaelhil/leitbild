// How every car drives: it keeps its distance (the car ahead is anybody whose body lies on its way ahead), slows for bends, and enters a
// place where two ways meet only when that place is its own for as long as it needs it, and only if there is room beyond. Who goes first
// at each place is settled once (zones.ts); so that traffic never locks for good, a car that stands short of places it holds gives them
// back, a car that has waited long neither waits for a place held only by cars queuing behind it nor for a longer waiter that cannot go
// itself, and whoever has the right of way still lets in somebody who has waited long. These rules are the live world page's
// (`giveway.ts`), kept as they are; what is new is that a car's way is a list of pieces it may extend or change at any time.
// Any place, any roads: nothing here knows a town. The same setup always gives the same drive.
import { draw, pick, seedOf } from "./chance.ts";
import { lanesOf, onPiece, type Lanes, type Piece } from "./lanes.ts";
import { rankOf, type Roads } from "./roads.ts";
import { zonesOf, type Zone, type Zones } from "./zones.ts";

export const TICK = 0.1;
/** m: half a car's length. */
export const HALF = 2.25;
/** s: whoever has the right of way still lets in somebody who has stood this long at the line. */
const PATIENCE = 5;
/** s: a car standing this long short of places it holds gives them back. */
const GIVE_BACK = 5;
/** s: a car that has waited this long stops waiting for places held only by its own queue, and for longer waiters that cannot go. */
const LOCKED = 8;
/** m: how far ahead a car's way is always known. */
const AHEAD = 150;
/** m: a car stops with its nose this far short of the places it waits for, and gives a place back once its tail is this far past it. */
const SHORT = 1, PAST = 0.5;
/** m: places closer together than this along a car's way are asked for as one: derived so that a car standing at the line of the next
 *  places has always given back the last ones (its centre then lies HALF + PAST + 0.5 past them). */
const LINK = 2 * HALF + SHORT + PAST + 0.5;

/** How the roads are today. */
export type Conditions = "dry" | "wet" | "snow" | "ice";
const GRIP: Record<Conditions, number> = { dry: 1, wet: 0.8, snow: 0.5, ice: 0.3 };

export interface Part { z: Zone; k: 0 | 1; at: number; long: number }
export interface Chain { start: number; long: number; parts: Part[] }
interface Held { p: Part; end: number; chain: Chain }
export interface Car {
  n: number;
  /** The pieces of its way from the one it is on, and where each begins in the car's own metres. */ path: number[]; off: number[];
  /** Metres driven, and speed, m/s. */ s: number; v: number;
  /** The meeting places on its way not yet asked for, in order. */ entries: Part[]; zi: number;
  /** The next places it must ask for before it may pass `base`. */ next: Chain | undefined; base: number;
  held: Held[]; wait: number; still: number; stuck: boolean;
  x: number; y: number; h: number; gap: number; lv: number; ld: Car | undefined;
  /** Everybody it found on its way this step, and whether only by where their bodies are (not on its own pieces). */ seen: { b: Car; gap: number; lv: number; side: boolean }[];
  /** How many ways it has chosen: the key of its next choice. */ chose: number;
  /** Where the places it was last given begin: its wait ends when it drives in there, not when it is given them. */ enter: number | undefined;
}
export interface Stats { zones: number; gave: number; longestWait: number; hard: number; touches: number; km: number }

export interface TrafficSetup {
  roads: Roads;
  /** Any text; the same seed gives the same traffic. */ seed: string;
  cars: number;
  conditions?: Conditions;
}
export interface Traffic {
  roads: Roads; lanes: Lanes; zones: Zones; cars: Car[]; stats: Stats;
  /** Seconds since the start. */ readonly t: number;
  step(): void;
}

export function traffic(setup: TrafficSetup): Traffic {
  const R = setup.roads, grip = GRIP[setup.conditions ?? "dry"], L = lanesOf(R, grip), Z = zonesOf(R, L), P = L.pieces, seed = seedOf(setup.seed);
  const cars: Car[] = [], stats: Stats = { zones: Z.zones.length, gave: 0, longestWait: 0, hard: 0, touches: 0, km: 0 };
  const holders: [Car[], Car[]][] = Z.zones.map(() => [[], []]);
  let steps = 0;

  // ---- a car's way: pieces chosen as it goes, more likely onto bigger roads, a service road only when there is nothing else
  const choose = (c: Car, from: Piece): number => {
    if (from.kind === "turn") return from.next[0]!;
    const ways = from.next, w = ways.map((t) => { const into = R.edges[P[t]!.to]!; return into.minor ? 0.02 : (1 + rankOf(into)) ** 2; });
    return ways[pick(w, draw(seed, 1, c.n, c.chose++))]!;
  };
  const extend = (c: Car, to: number) => {
    for (;;) {
      const last = P[c.path.at(-1)!]!, end = c.off.at(-1)! + last.len; if (end - c.s >= to) return;
      if (!last.next.length) return;
      const nx = choose(c, last); c.path.push(nx); c.off.push(end);
      for (const e of Z.onPiece[nx]!) c.entries.push({ z: Z.zones[e.zone]!, k: e.k, at: end + e.a, long: e.long });
    }
  };
  /** The next places to ask for: the first one not yet asked for, with every other that begins within LINK of the last one's end. */
  const nextChain = (c: Car): Chain | undefined => {
    if (c.zi >= c.entries.length) { extend(c, AHEAD); if (c.zi >= c.entries.length) return undefined; }
    const e0 = c.entries[c.zi]!, ch: Chain = { start: e0.at, long: e0.long, parts: [e0] }; let j = c.zi + 1;
    for (;;) {
      if (j >= c.entries.length) { const before = c.entries.length; extend(c, ch.start + ch.long + LINK - c.s + 1); if (c.entries.length === before) break; continue; }
      const e = c.entries[j]!; if (e.at >= ch.start + ch.long + LINK) break;
      ch.long = Math.max(ch.long, e.at + e.long - ch.start); ch.parts.push(e); j++;
    }
    c.zi = j; return ch;
  };
  const setNext = (c: Car) => { c.next = nextChain(c); c.base = c.next ? c.next.start : Infinity; };
  const spot = (c: Car) => { const q = onPiece(P[c.path[0]!]!, c.s - c.off[0]!); c.x = q.x; c.y = q.y; c.h = q.h; };
  /** Where the car's way is at s (its own metres), and the index of the piece there. */
  const pointAt = (c: Car, s: number) => { let i = 0; while (i < c.path.length - 1 && c.off[i + 1]! <= s) i++; return onPiece(P[c.path[i]!]!, s - c.off[i]!); };
  /** The speed a careful driver wants at s: the piece's own, and slow enough for every piece ahead within braking distance. */
  const want = (c: Car, s: number) => {
    let i = 0; while (i < c.path.length - 1 && c.off[i + 1]! <= s) i++;
    const p = P[c.path[i]!]!; let v = p.v[Math.max(0, Math.min(p.v.length - 1, Math.round((s - c.off[i]!) / p.step)))]!;
    const far = Math.max(80, c.v * c.v / (2 * L.ease) + 30);
    for (let j = i + 1; j < c.path.length; j++) { const d = c.off[j]! - s; if (d > far) break; v = Math.min(v, Math.sqrt(P[c.path[j]!]!.v[0]! ** 2 + 2 * L.ease * d)); }
    return v;
  };

  // ---- the cars at the start: spread over the lanes by length, more on bigger roads, never inside a meeting place or within 11 m of another
  const lanes = P.filter((p) => p.kind === "lane" && p.len > 12 && !R.edges[p.edge]!.minor), weights = lanes.map((p) => p.len * (1 + rankOf(R.edges[p.edge]!)));
  for (let n = 0; n < setup.cars; n++) {
    for (let tryN = 0; tryN < 60; tryN++) {
      const p = lanes[pick(weights, draw(seed, 0, n, tryN, 0))]!, m = HALF + 1 + draw(seed, 0, n, tryN, 1) * (p.len - 2 * HALF - 2), q = onPiece(p, m);
      if (cars.some((b) => Math.hypot(b.x - q.x, b.y - q.y) < 11)) continue;
      if (Z.onPiece[p.id]!.some((e) => m + HALF + 1 > e.a && m - HALF - 1 < e.a + e.long)) continue;
      const c: Car = { n: cars.length, path: [p.id], off: [0], s: m, v: 0, entries: [], zi: 0, next: undefined, base: Infinity, held: [], wait: 0, still: 0, stuck: false, x: q.x, y: q.y, h: q.h, gap: 1e9, lv: 0, ld: undefined, seen: [], chose: 0, enter: undefined };
      for (const e of Z.onPiece[p.id]!) if (e.a > m) c.entries.push({ z: Z.zones[e.zone]!, k: e.k, at: e.a, long: e.long });
      extend(c, AHEAD); setNext(c);
      c.v = Math.min(want(c, m), Math.sqrt(2 * L.ease * Math.max(0, c.base - SHORT - HALF - m)));
      cars.push(c); break;
    }
  }

  // a place held only by cars that queue behind this one: they cannot leave it before this one goes
  const behind = (a: Car, z: Zone, o: 0 | 1) => holders[z.id]![o].every((b) => { if (b === a) return true; for (let c = b.ld, i = 0; c && i < 12; c = c.ld, i++) if (c === a) return true; return false; });
  const touching = new Set<number>();
  /** Of two waiters, who goes first: whoever has waited longer, on equal waits the lower number. */
  const before = (b: Car, a: Car) => b.wait > a.wait || (b.wait === a.wait && b.n < a.n);

  const step = () => {
    // where everybody's way runs over the next 80 m: who comes to which piece, and how far from its start
    const coming = new Map<number, { c: Car; off: number }[]>();
    for (const c of cars) for (let i = 0; i < c.path.length; i++) { const d = c.off[i]! - c.s; if (d > 80) break; const l = coming.get(c.path[i]!); if (l) l.push({ c, off: d }); else coming.set(c.path[i]!, [{ c, off: d }]); }
    const toward = (z: Zone, o: 0 | 1) => { const e = z.side[o], out: { b: Car; d: number }[] = []; for (const q of coming.get(e.piece) ?? []) out.push({ b: q.c, d: q.off + e.a - HALF }); return out; };

    // the car before: anybody whose body lies on the way ahead
    for (const a of cars) {
      a.seen.length = 0;
      const far = 8 + a.v * 4, dx = Math.cos(a.h), dy = Math.sin(a.h); let near: Car[] | undefined;
      for (const b of cars) {
        if (b === a) continue; const u = b.x - a.x, v = b.y - a.y; if (Math.abs(u) > far + 5 || Math.abs(v) > far + 5) continue;
        const i = a.path.indexOf(b.path[0]!);
        if (i >= 0) { const d = a.off[i]! + (b.s - b.off[0]!) - a.s; if (d > 0 && d < far + 5) { a.seen.push({ b, gap: d - 2 * HALF, lv: b.v, side: false }); continue; } }
        const dot = dx * Math.cos(b.h) + dy * Math.sin(b.h); if (dot < -0.5 || u * dx + v * dy < 0.5) continue;
        (near ??= []).push(b);
      }
      if (near) {
      const k1 = Math.max(1, Math.floor(far)), ahead = new Float64Array(k1 * 2);
      for (let k = 1; k < k1; k++) { const q = pointAt(a, a.s + k); ahead[k * 2] = q.x; ahead[k * 2 + 1] = q.y; }
      for (const b of near) {
        const bx = Math.cos(b.h), by = Math.sin(b.h), dot = dx * bx + dy * by;
        for (const o of [-HALF, 0, HALF]) {
          const px = b.x + bx * o, py = b.y + by * o; let best = 4, arc = 0;
          for (let k = 1; k < k1; k++) { const q = (ahead[k * 2]! - px) ** 2 + (ahead[k * 2 + 1]! - py) ** 2; if (q < best) { best = q; arc = k; } }
          if (!arc) continue;
          const j = Math.min(k1 - 1, arc + 1), ux = ahead[j * 2]! - ahead[arc * 2]!, uy = ahead[j * 2 + 1]! - ahead[arc * 2 + 1]!, l = Math.hypot(ux, uy) || 1;
          const at = arc + Math.max(-1, Math.min(1, ((px - ahead[arc * 2]!) * ux + (py - ahead[arc * 2 + 1]!) * uy) / l));
          const gap = at - (dot > 0.3 ? o + HALF : 1) - HALF; if (dot <= 0.3 && gap > a.v * a.v / 6 + 4) continue;
          a.seen.push({ b, gap, lv: Math.max(0, b.v * dot), side: true });
        }
      }
      }
    }
    // the nearest is the car before; but two that each find the other only by where their bodies are cannot both wait: the one in the
    // places it holds goes (if both or neither are, the lower number), and waits only for whoever else is on its way
    const nearest = (a: Car, not?: Car) => { let best: Car["seen"][number] | undefined; for (const q of a.seen) if (q.b !== not && (!best || q.gap < best.gap)) best = q; return best; };
    const mine = (c: Car) => c.held.some((h) => c.s + HALF + SHORT >= h.chain.start);
    const side = new Map<Car, boolean>();
    for (const a of cars) { const q = nearest(a); a.gap = q ? q.gap : 1e9; a.lv = q ? q.lv : 0; a.ld = q?.b; side.set(a, !!q?.side); }
    for (const a of cars) {
      const b = a.ld; if (!b || b.ld !== a || !side.get(a) || !side.get(b) || b.n < a.n) continue;
      const go = mine(a) !== mine(b) ? (mine(a) ? a : b) : a, stay = go === a ? b : a, q = nearest(go, stay);
      go.gap = q ? q.gap : 1e9; go.lv = q ? q.lv : 0; go.ld = q?.b;
    }

    // who asks for the next meeting places: the ones with the right of way first, then whoever has waited longest
    const ask = cars.filter((a) => a.next).map((a) => { const h = a.next!, d = a.base - SHORT - HALF - a.s, low = h.parts.some((p) => p.z.first === 1 - p.k); return { a, h, d, low }; })
      .filter((q) => q.d < (q.low ? Math.min(13, q.a.v * q.a.v / (2 * L.ease) + q.a.v + 4) : q.a.v * q.a.v / (2 * L.ease) + q.a.v * 1.2 + 5))
      .sort((p, q) => Number(p.low) - Number(q.low) || q.a.wait - p.a.wait || p.a.n - q.a.n);
    for (const { a, h } of ask) {
      let free = true, held = false;
      // room beyond: never into a place the queue ahead will not leave room past
      if (a.ld) {
        const rear = a.s + HALF + a.gap; if (rear < a.base - SHORT && !a.ld.held.length) free = false;
        let b: Car | undefined = a.ld, at = rear, between = 0;
        for (let i = 0; b && i < 8; i++) { if (b.v < 1) { if (at - between * 6.5 < a.base + h.long + 5.5) free = false; break; } if (at > a.base + h.long + 40) break; at += 2 * HALF + b.gap; between++; b = b.ld; }
      }
      const queued = !free;
      for (const p of h.parts) {
        if (!free) break; const z = p.z, o = (1 - p.k) as 0 | 1;
        if (holders[z.id]![o].some((b) => b !== a) && !(a.wait > LOCKED && behind(a, z, o))) { free = false; held = true; break; }
        if (z.first === p.k) {
          // whoever has the right of way still lets somebody in who has stood there for long
          if (toward(z, o).some(({ b, d }) => b !== a && b.wait >= PATIENCE && before(b, a) && !(a.wait > LOCKED && b.stuck) && d < 8 && d >= -1)) { free = false; break; }
          continue;
        }
        const D = p.at + p.long + HALF - a.s, top = 7, up = Math.max(0, top - a.v) / L.ease, run = a.v * up + L.ease / 2 * up * up;
        const out = D < run ? (-a.v + Math.sqrt(a.v * a.v + 2 * L.ease * D)) / L.ease : up + (D - run) / Math.max(top, a.v);
        for (const { b, d } of toward(z, o)) {
          if (b === a || d < -1 || d > 75) continue;
          if (z.first === -1) { if (b.wait > a.wait + 0.5 && d < 8 && !(a.wait > LOCKED && b.stuck)) { free = false; break; } continue; }
          // one that stands counts only at its line, and only if it has stood there longer: it may be waiting for somebody else
          if (b.v < 0.5 || (a.wait > PATIENCE && b.v < 5)) { if (d > 4 || !before(b, a) || (a.wait > LOCKED && b.stuck)) continue; free = false; break; }
          if (d / Math.max(b.v, 4) < out + 1.2) { free = false; break; }
        }
      }
      a.stuck = queued || held;
      if (free) {
        for (const p of h.parts) { holders[p.z.id]![p.k].push(a); a.held.push({ p, end: p.at + p.long + HALF + PAST, chain: h }); }
        if (a.wait > 0.5) { stats.gave++; stats.longestWait = Math.max(stats.longestWait, a.wait); }
        a.enter = h.start; setNext(a);
      } else if (a.v < 0.6) a.wait += TICK;
    }

    // everybody moves: keeping its distance, slowing for bends, stopping at the line of places not yet its own
    for (const a of cars) {
      const to = (gap: number, v: number) => { const s = 1.8 + Math.max(0, a.v * 1.1 + a.v * (a.v - v) / (2 * Math.sqrt(1.5 * 2))); return -1.5 * (s / Math.max(0.3, gap)) ** 2; };
      const w = Math.max(0.5, want(a, a.s + a.v * 0.4)), free = a.v < w ? L.ease * (1 - (a.v / w) ** 4) : -Math.min(2.6 * L.grip, (a.v - w) * 2);
      let acc = free; if (a.gap < 1e8) acc = Math.min(acc, a.v < w ? free + to(a.gap, a.lv) : Math.min(free, to(a.gap, a.lv)));
      const line = a.base - SHORT - HALF - a.s, need = a.v * a.v / (2 * Math.max(0.05, line));
      if (need > 1.1 * L.grip) acc = Math.min(acc, -need * 1.08); if (line < 0.25) acc = Math.min(acc, -a.v / TICK);
      acc = Math.max(-7 * L.grip, acc); if (acc < -4 && a.v > 1) stats.hard++;
      const v = Math.max(0, a.v + acc * TICK), ds = (a.v + v) / 2 * TICK; a.s += ds; a.v = v; stats.km += ds / 1000;
      a.still = v < 0.05 ? a.still + TICK : 0;
    }
    // places left behind are given back; one that has stood long short of places it holds gives them back and asks again
    for (const a of cars) {
      if (a.enter !== undefined && a.s + HALF >= a.enter) { a.wait = 0; a.enter = undefined; }
      for (let i = a.held.length - 1; i >= 0; i--) if (a.s > a.held[i]!.end) { const p = a.held[i]!.p; drop(holders[p.z.id]![p.k], a); a.held.splice(i, 1); }
      if (a.still > GIVE_BACK) {
        const ahead = a.held.filter((q) => a.s + HALF + SHORT < q.chain.start + 0.3);
        if (ahead.length) {
          const first = ahead.reduce((x, y) => (y.chain.start < x.chain.start ? y : x)).chain.start;
          for (const q of ahead) { drop(holders[q.p.z.id]![q.p.k], a); a.held.splice(a.held.indexOf(q), 1); }
          a.zi = a.entries.findIndex((e) => e.at >= first); a.enter = undefined; setNext(a);
        }
      }
      // forget what is behind
      while (a.path.length > 1 && a.off[1]! <= a.s) { a.path.shift(); a.off.shift(); }
      let gone = 0; while (gone < a.zi && a.entries[gone]!.at + a.entries[gone]!.long + HALF < a.s) gone++;
      if (gone > 32) { a.entries.splice(0, gone); a.zi -= gone; }
      extend(a, AHEAD); if (!a.next) setNext(a); spot(a);
    }
    // two cars closer than 2 m on the same level touch (counted once until they part)
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i]!, b = cars[j]!, k = Math.min(a.n, b.n) * 65536 + Math.max(a.n, b.n), d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < 2 && P[a.path[0]!]!.level === P[b.path[0]!]!.level) { if (!touching.has(k)) { touching.add(k); stats.touches++; } } else if (d > 3) touching.delete(k);
    }
    steps++;
  };
  return { roads: R, lanes: L, zones: Z, cars, stats, get t() { return steps * TICK; }, step };
}
const drop = (l: Car[], c: Car) => { const i = l.indexOf(c); if (i >= 0) l.splice(i, 1); };
