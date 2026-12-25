// People on foot about somebody who looks: along the footways of the map, and along the edge of streets that have none. At every fork they
// choose by chance, seldom straight back. A road is crossed only where a footway crosses it (with a node of both or without), or over the mouth of a side street on the way
// along a street: they wait at the kerb until every car that comes can still stop with ease, then go, and the cars are told of them
// (`boxes`) and stop. After a while the cars have their turn. The same seed and the same steps give the same people on every machine.
import { draw, pick, seedOf } from "./chance.ts";
import type { At, Box } from "./engine.ts";
import { dist, heading, turn, type XY } from "./geo.ts";
import { TICK } from "./traffic.ts";

/** A line people walk along or across, whole from one node to the next, m on the grid. `path`: a footway. `street`: a road along whose edge
 *  people walk where no footway runs beside it. `road`: people only cross it. `wide`: m. `drawn`: how much it draws people, 1 a footway. */
export interface FootLine { id: readonly [number, number]; a: string; b: string; line: readonly XY[]; kind: "path" | "street" | "road"; wide: number; drawn: number; /** Where people would come through a wall: 1 going on along it, 2 going back, 3 both ways; and of a footway, whether a wall is within 2 m of it: 4 on its right, 8 on its left. */ walled?: number; /** A road on a bridge or in a tunnel: a footway drawn across it passes under or over it. */ off?: true }
/** A person after a step. `gone`: m walked since they came (their feet go by it); `looks`: a number their looks are made from. */
export interface Walking { id: string; at: At; speed: number; gone: number; looks: number }
/** A car as people see it. `way`: the way ahead of one that stops for nobody, as far as it is known: it is let past. */
export interface Coming { at: At; speed: number; /** m, half its length. */ half?: number; way?: readonly XY[] }
/** Where people are wanted. */
export interface Ground { east: number; north: number; radius: number }
export interface People {
  /** The lines of a square of the map ("i/j", its south-west corner in km), with every line at the nodes that lie in it; `last` false: more of them follow. */ fill(square: string, lines: readonly FootLine[], last?: boolean): void;
  /** Where people are wanted: about this place or these, as far as `radius`; about a new one they are at once. */ wake(at: Ground | readonly Ground[]): void;
  /** A step of TICK s. `cars`: every car; `others`: whoever else stands or walks about, whom people walk round. */ step(cars: readonly Coming[], others?: readonly Box[]): Walking[];
  /** Everybody, for the cars (`Body.foot`): who is on a road, with the rest of their way over it, and who is beside one. */ boxes(): Box[];
  readonly many: number;
}

interface Link { line: readonly XY[]; cum: number[]; len: number; kind: FootLine["kind"]; wide: number; drawn: number; a: Node; b: Node; walled: number; off: boolean; order: readonly number[]; mid: XY; /** The line people keep to, and whether there is no room for it; unknown until asked. */ walk?: { line: readonly XY[]; tight: boolean } | undefined; /** Where a footway runs over a road without a node of both, m along it, and half the way across; unknown until asked. */ cuts?: { at: number; half: number; key: string }[] | undefined; /** Whether people walk along it; unknown until asked. */ open?: boolean | undefined }
interface Node { key: string; square: string; links: { l: Link; end: 0 | 1 }[] }
/** A piece of somebody's way that lies on a road: from `at` to `until` metres along it, over `segs`. */
interface Gate { at: number; until: number; segs: [XY, XY][]; node: string }
interface One { n: number; link: Link; dir: 1 | -1; pts: XY[]; cum: number[]; gates: Gate[]; s: number; v: number; pace: number; yaw: number; x: number; y: number; shift: number; chose: number; waited: number; gone: number; looks: number }

/** m: how far beside a footway's middle people keep to the right; how far outside a street's edge; and how far from a road's edge they wait. */
const RIGHT = 0.35, EDGE = 0.4, KERB = 0.5;
/** m/s: the slowest walk and how much faster the quickest is. */ const PACE = 1.15, MORE = 0.35;
/** A car that comes must be able to stop this gently, m/s², and this far short of them, m, before anybody steps onto the road. */
const GENTLY = 2.5, SHORT = 3;
/** s: with cars waiting, people have a crossing for so long at a time, and then leave it to the cars for so long. */ const TURNS = 8, CARS_TURN = 7; /** s: nobody steps before one that stops for nobody and is there sooner. */ const PASSES = 9;
/** m: a footway this near runs beside a street. */ const BESIDE = 14;
/** m: how far ahead somebody's way is known. */ const AHEAD = 15;
/** So many lines are looked at in a step, when a square has come: no step is a long one. */ const LOOKS = 20;
/** The share of the radius within which nobody comes in; m beyond the radius somebody is gone. */ const SIGHT = 0.6, LEAVES = 30;

const earlier = (a: readonly number[], b: readonly number[]) => a[0]! - b[0]! || a[1]! - b[1]!;
/** A line moved `o` metres to the right of the way it runs. */
function beside(line: readonly XY[], o: number): XY[] {
  return line.map((p, i) => {
    const a = line[Math.max(0, i - 1)]!, b = line[Math.min(line.length - 1, i + 1)]!, h0 = i ? heading(a, p) : heading(p, b), h1 = i < line.length - 1 ? heading(p, b) : h0, half = turn(h0, h1) / 2, h = h0 + half, k = o / Math.max(0.6, Math.cos(half));
    return [p[0] + Math.sin(h) * k, p[1] - Math.cos(h) * k];
  });
}
/** A line without its first `t0` and its last `t1` metres. */
function between(line: readonly XY[], t0: number, t1: number): XY[] {
  let all = 0; for (let i = 1; i < line.length; i++) all += dist(line[i - 1]!, line[i]!);
  const out: XY[] = [], on = (a: XY, b: XY, f: number): XY => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; let s = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!, b = line[i]!, d = dist(a, b), from = Math.max(t0, s), to = Math.min(all - t1, s + d);
    if (d > 0 && from < to) { if (!out.length) out.push(on(a, b, (from - s) / d)); out.push(on(a, b, (to - s) / d)); } s += d;
  }
  return out.length ? out : [on(line[0]!, line.at(-1)!, 0.5)];
}

/** `most`: never more people than this; `perKm`: so many on each kilometre of footway near by; `looks`: so many new lines are looked at in a step. */
export function people(setup: { seed: string; most: number; perKm: number; looks?: number }): People {
  const seed = seedOf(setup.seed), nodes = new Map<string, Node>(), squares = new Map<string, Link[]>(), known = new Map<string, Link>(), all: One[] = [];
  /** The pieces of roads on the ground, by the cells of BESIDE m they pass. */ const lanes = new Map<string, [Link, XY, XY][]>();
  /** The points of footways, about every 5 m, by cells of BESIDE m, with the way they run. */ const paths = new Map<string, [number, number, number][]>();
  const cell = (x: number, y: number) => `${Math.floor(x / BESIDE)},${Math.floor(y / BESIDE)}`, square = (x: number, y: number) => `${Math.floor(x / 1000)}/${Math.floor(y / 1000)}`;
  /** Lines whose middle lies in a square that has not come. */ const loose = new Map<string, Link[]>();
  /** Crossings by their node: how long people have been on it without a break, s; until which step it is the cars' turn. */
  const crossings = new Map<string, { on: number; last: number; shut: number }>();
  /** Lines near by that nobody has looked at yet. */ let unseen: Link[] = [];
  let steps = 0, births = 0, rings: (Ground & { /** Nobody has come in about it yet. */ fresh: boolean })[] = [];

  /** Every cell a piece may pass. */
  const cellsOf = (a: XY, b: XY) => { const out: string[] = [], c = (v: number) => Math.floor(v / BESIDE); for (let x = c(Math.min(a[0], b[0])); x <= c(Math.max(a[0], b[0])); x++) for (let y = c(Math.min(a[1], b[1])); y <= c(Math.max(a[1], b[1])); y++) out.push(`${x},${y}`); return out; };
  const node = (key: string, at: XY) => { let n = nodes.get(key); if (!n) nodes.set(key, n = { key, square: square(at[0], at[1]), links: [] }); return n; };
  /** Every line at it is here. */ const whole = (n: Node) => squares.has(n.square);
  /** People walk along it: a footway always; a street unless a footway runs beside its middle. */
  const open = (l: Link) => l.open ??= l.kind === "path" || l.kind === "street" && !(() => {
    const [x, y] = l.mid, k = Math.max(1, l.cum.findIndex((c) => c >= l.len / 2)), h = heading(l.line[k - 1]!, l.line[k]!);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [px, py, ph] of paths.get(cell(x + i * BESIDE, y + j * BESIDE)) ?? []) if (Math.hypot(px - x, py - y) < BESIDE && Math.abs(Math.cos(ph - h)) > 0.8) return true;
    return false;
  })();
  /** Whether nobody can walk along it in this direction. */ const shut = (l: Link, dir: 1 | -1) => (l.walled & (dir > 0 ? 1 : 2)) > 0 || walk(l).tight;
  /** The roads a footway is drawn across: most maps give the two no node there. One that has a node with the road at this end is no such place. */
  const cuts = (l: Link) => l.cuts ??= l.kind !== "path" ? [] : (() => {
    const out: { at: number; half: number; key: string }[] = [], done = new Set<XY>(), ends = (n: Node, q: Link) => n.links.some((k) => k.l === q);
    for (let i = 1; i < l.line.length; i++) {
      const p = l.line[i - 1]!, q = l.line[i]!, dx = q[0] - p[0], dy = q[1] - p[1]; done.clear();
      for (const c of cellsOf(p, q)) for (const [r, a, b] of lanes.get(c) ?? []) {
        if (done.has(a)) continue; done.add(a); const ex = b[0] - a[0], ey = b[1] - a[1], k = dx * ey - dy * ex; if (Math.abs(k) < 1e-9) continue;
        const f = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / k, g = ((a[0] - p[0]) * dy - (a[1] - p[1]) * dx) / k; if (f < 0 || f > 1 || g < 0 || g > 1) continue;
        const at = l.cum[i - 1]! + f * (l.cum[i]! - l.cum[i - 1]!), half = (r.wide / 2 + KERB) / Math.max(0.5, Math.abs(k) / (Math.hypot(dx, dy) * Math.hypot(ex, ey)));
        if (at < half && ends(l.a, r) || at > l.len - half && ends(l.b, r) || out.some((o) => Math.abs(o.at - at) < 0.05)) continue; out.push({ at, half, key: `${Math.round(p[0] + f * dx)},${Math.round(p[1] + f * dy)}` });
      }
    }
    return out.sort((x, y) => x.at - y.at);
  })();
  /** A footway that the map draws along a road and on its asphalt is walked outside the road's edge; where a wall stands there, not at all. */
  const walk = (l: Link) => l.walk ??= l.kind !== "path" ? { line: l.line, tight: false } : (() => {
    const fine: [XY, number][] = [[l.line[0]!, 0]]; for (let i = 1; i < l.line.length; i++) { const a = l.line[i - 1]!, b = l.line[i]!, d = dist(a, b), many = Math.max(1, Math.ceil(d / 5)); for (let k = 1; k <= many; k++) fine.push([[a[0] + (b[0] - a[0]) * k / many, a[1] + (b[1] - a[1]) * k / many], l.cum[i - 1]! + d * k / many]); }
    let moved = false, tight = false; const out = fine.map(([p, s], i): XY => {
      if (cuts(l).some((c) => Math.abs(c.at - s) < c.half + 1)) return p; const h = heading(fine[Math.max(0, i - 1)]![0], fine[Math.min(fine.length - 1, i + 1)]![0]); let most = 0, to = p;
      for (const c of cellsOf([p[0] - 8, p[1] - 8], [p[0] + 8, p[1] + 8])) for (const [r, a, b] of lanes.get(c) ?? []) {
        const ex = b[0] - a[0], ey = b[1] - a[1], q = ex * ex + ey * ey; if (!q || Math.abs(Math.cos(heading(a, b) - h)) < 0.9) continue; const f = ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / q; if (f < 0 || f > 1) continue;
        const nx = p[0] - a[0] - f * ex, ny = p[1] - a[1] - f * ey, d = Math.hypot(nx, ny), far = r.wide / 2 + EDGE + RIGHT - d; if (d > 0.3 && far > most) { most = far; to = [p[0] + nx / d * far, p[1] + ny / d * far]; }
      }
      if (most) { moved = true; if (l.walled & ((to[0] - p[0]) * Math.sin(h) - (to[1] - p[1]) * Math.cos(h) > 0 ? 4 : 8)) tight = true; } return to;
    });
    return { line: moved ? out : l.line, tight };
  })();
  const roadsAt = (n: Node, not?: Link) => n.links.filter((q) => q.l.kind !== "path" && q.l !== not);
  /** How much of a line's end people leave out: up to the kerb of the roads there, or the corner. */
  const trim = (n: Node, l: Link) => { const r = roadsAt(n, l), w = r.reduce((m, q) => Math.max(m, q.l.wide / 2), 0); return !r.length ? 0.3 : l.kind !== "path" && r.length === 1 ? 0.3 : w + KERB; };
  /** The heading a line leaves a node with, over its first metres. */
  const leaving = (l: Link, end: 0 | 1) => { const p = end ? [...l.line].reverse() : l.line; let k = 1; while (k < p.length - 1 && dist(p[0]!, p[k]!) < 8) k++; return heading(p[0]!, p[k]!); };

  /** The next line on somebody's way, and whether it takes them over a road. */
  const choose = (o: One): { l: Link; dir: 1 | -1; over: boolean } => {
    const n = o.dir > 0 ? o.link.b : o.link.a, back = { l: o.link, dir: -o.dir as 1 | -1, over: o.link.kind !== "path" }; if (!whole(n)) return back;
    const street = o.link.kind !== "path", roads = roadsAt(n), hin = leaving(o.link, o.dir > 0 ? 1 : 0) + Math.PI, bend = roads.length <= 2 && roads.every((q) => q.l.kind === "street");
    // along a street, on its right-hand edge: round the corner to the right, or on over the mouths of small streets; never over to the left
    const right = Math.min(...roadsAt(n, o.link).map((q) => turn(hin, leaving(q.l, q.end)))), crossed = roads.every((q) => q.l.wide < 6);
    const ways = n.links.filter((q) => q.l !== o.link && open(q.l) && !shut(q.l, q.end ? -1 : 1)).map((q) => ({ ...q, t: turn(hin, leaving(q.l, q.end)) })).filter((q) => !street || bend || q.t <= right + 1e-9 || q.l.kind === "street" && q.t < 0.6 && crossed);
    if (!ways.length) return back;
    const q = ways[pick(ways.map((w) => w.l.drawn * (Math.abs(w.t) > 2.6 ? 0.1 : 1)), draw(seed, 1, o.n, o.chose++))]!;
    return { l: q.l, dir: q.end ? -1 : 1, over: roads.length > 0 && !(street && (bend || q.t <= right + 1e-9)) };
  };
  const push = (o: One, p: XY) => { const d = dist(o.pts.at(-1)!, p); if (d < 1e-6) return; o.cum.push(o.cum.at(-1)! + d); o.pts.push(p); };
  /** The roads this line runs over become crossings on somebody's way; its first metre lies at `from` of it. */
  const across = (o: One, l: Link, dir: 1 | -1, from: number) => {
    for (const c of dir > 0 ? cuts(l) : [...cuts(l)].reverse()) {
      const s = from + (dir > 0 ? c.at : l.len - c.at), had = o.gates.at(-1), piece = between(l.line, Math.max(0, c.at - c.half), Math.max(0, l.len - c.at - c.half)), seg: [XY, XY] = [piece[0]!, piece.at(-1)!]; if (s + c.half <= o.s) continue;
      if (had && had.until >= s - c.half - 0.5) { had.until = Math.max(had.until, s + c.half); had.segs.push(seg); } else o.gates.push({ at: s - c.half, until: s + c.half, segs: [seg], node: c.key });
    }
  };
  /** One more line onto somebody's way. */
  const grow = (o: One) => {
    const { l, dir, over } = choose(o), from = dir > 0 ? l.a : l.b, to = dir > 0 ? l.b : l.a, start = o.cum.at(-1)!, last = o.pts.at(-1)!, t0 = trim(from, l), t1 = trim(to, l);
    // too short to stand on between two roads: the road before goes on over it
    const room = l.len - t0 - t1 > 0.5, line = dir > 0 ? walk(l).line : [...walk(l).line].reverse(), leg = room ? between(beside(line, l.kind === "path" ? Math.min(RIGHT, l.wide / 4) : l.wide / 2 + EDGE), t0, t1) : [between(line, l.len / 2, 0)[0]!], had = o.gates.at(-1);
    o.link = l; o.dir = dir; push(o, leg[0]!);
    if (over) { if (had && had.until >= start - 1e-6) { had.until = o.cum.at(-1)!; had.segs.push([last, leg[0]!]); } else o.gates.push({ at: start, until: o.cum.at(-1)!, segs: [[last, leg[0]!]], node: from.key }); }
    else if (!room && had && had.until >= start - 1e-6) had.until = o.cum.at(-1)!;
    across(o, l, dir, o.cum.at(-1)! - (room ? t0 : l.len / 2)); for (const p of leg.slice(1)) push(o, p);
  };
  const ahead = (o: One) => { for (let k = 0; k < 6 && o.cum.at(-1)! - o.s < AHEAD; k++) grow(o); };
  const on = (o: One, s: number) => { let i = 1; while (i < o.cum.length - 1 && o.cum[i]! < s) i++; const a = o.pts[i - 1]!, b = o.pts[i]!, f = Math.max(0, Math.min(1, (s - o.cum[i - 1]!) / (o.cum[i]! - o.cum[i - 1]!))); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, h: heading(a, b) }; };

  const place = (l: Link, m: number, dir: 1 | -1): boolean => {
    if (shut(l, dir)) return false;
    const from = dir > 0 ? l.a : l.b, to = dir > 0 ? l.b : l.a, t0 = trim(from, l), t1 = trim(to, l), at = Math.max(t0, Math.min(l.len - t1 - 0.5, m)); if (l.len - t0 - t1 < 2) return false;
    if (cuts(l).some((c) => Math.abs((dir > 0 ? c.at : l.len - c.at) - at) < c.half + 0.5)) return false;   // nobody begins on a road
    const n = births, line = beside(dir > 0 ? walk(l).line : [...walk(l).line].reverse(), l.kind === "path" ? Math.min(RIGHT, l.wide / 4) : l.wide / 2 + EDGE), pts = between(line, at, t1); if (pts.length < 2) return false;
    const [x, y] = pts[0]!; if (all.some((o) => Math.hypot(o.x - x, o.y - y) < 3)) return false; births++;
    const o: One = { n, link: l, dir, pts: [pts[0]!], cum: [0], gates: [], s: 0, v: 0, pace: PACE + MORE * draw(seed, 3, n, 0), yaw: heading(pts[0]!, pts[1]!), x, y, shift: 0, chose: 0, waited: 0, gone: 2 * draw(seed, 3, n, 1), looks: Math.floor(1e6 * draw(seed, 3, n, 2)) };
    o.v = o.pace; across(o, l, dir, -at); for (const p of pts.slice(1)) push(o, p); if (o.pts.length < 2) return false; ahead(o); all.push(o); return true;
  };
  /** Once a second: whoever has got too far off is gone, and new ones come in out of sight (the first ones anywhere). */
  const tend = () => {
    const off = (g: Ground, x: number, y: number) => Math.hypot(x - g.east, y - g.north), within = (x: number, y: number, more = 0) => rings.some((g) => off(g, x, y) <= g.radius + more), metres = (l: Link[]) => l.reduce((m, q) => m + q.len * q.drawn, 0);
    for (let i = all.length - 1; i >= 0; i--) if (!within(all[i]!.x, all[i]!.y, LEAVES)) all.splice(i, 1);
    const near: Link[] = [], about = new Set<string>(); for (const { east, north, radius } of rings) for (let i = Math.floor((east - radius) / 1000); i <= (east + radius) / 1000; i++) for (let j = Math.floor((north - radius) / 1000); j <= (north + radius) / 1000; j++) about.add(`${i}/${j}`);
    for (const k of about) for (const l of squares.get(k) ?? []) if (l.kind !== "road" && within(l.mid[0], l.mid[1])) near.push(l);
    unseen = near.filter((l) => !l.walk || l.open === undefined); if (unseen.length) return; for (let i = near.length - 1; i >= 0; i--) if (!open(near[i]!) || shut(near[i]!, 1) && shut(near[i]!, -1)) near.splice(i, 1);
    // anywhere while nobody is about, and about a new place where nobody has looked yet; else at the rim, out of everybody's sight
    const first = !all.length, seen = first ? [] : rings.filter((g) => !g.fresh), anew = first || seen.length < rings.length, at = first ? near : near.filter((l) => seen.every((g) => off(g, l.mid[0], l.mid[1]) >= SIGHT * g.radius) && (!anew || rings.some((g) => g.fresh && off(g, l.mid[0], l.mid[1]) <= g.radius)));
    const w = at.map((l) => l.len * l.drawn), due = Math.min(setup.most, setup.perKm / 1000 * metres(near)); if (!at.length) return; for (const g of rings) g.fresh = false;
    for (let k = 0; all.length + 0.5 < due && k < (anew ? 4 * due : 3); k++) { const l = at[pick(w, draw(seed, 2, steps, k, 0))]!; place(l, draw(seed, 2, steps, k, 1) * l.len, draw(seed, 2, steps, k, 2) < 0.5 ? 1 : -1); }
  };

  /** How far a car has to go until its nose's line crosses this piece of somebody's way, m from its middle; undefined where it does not. */
  const reaches = (c: Coming, [a, b]: [XY, XY]) => {
    const cos = Math.cos(c.at.yaw), sin = Math.sin(c.at.yaw), to = ([x, y]: XY) => [(x - c.at.east) * cos + (y - c.at.north) * sin, (y - c.at.north) * cos - (x - c.at.east) * sin] as const, [da, la] = to(a), [db, lb] = to(b);
    if (Math.min(la, lb) > 1.6 || Math.max(la, lb) < -1.6) return undefined; const f = Math.abs(lb - la) < 0.1 ? 0.5 : Math.max(0, Math.min(1, -la / (lb - la))); return da + (db - da) * f;
  };
  /** How far one goes along its known way until that crosses this piece, m; undefined where it does not. */
  const meets = (way: readonly XY[], [a, b]: [XY, XY]) => {
    let gone = 0; for (let i = 1; i < way.length; i++) { const p = way[i - 1]!, q = way[i]!, side = (u: XY, v: XY, w: XY) => (v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0]), d = dist(p, q), s0 = side(a, b, p), s1 = side(a, b, q); if (s0 > 0 !== s1 > 0 && side(p, q, a) > 0 !== side(p, q, b) > 0) return gone + d * s0 / (s0 - s1); gone += d; } return undefined;
  };
  /** Nobody drives over it before they are across: every car that comes can still stop with ease, one that stops for nobody is past, and none stands on it. */
  const clear = (g: Gate, cars: readonly Coming[]) => g.segs.every((q) => cars.every((c) => {
    if (c.way && c.speed >= 0.5) { const d = meets(c.way, q); if (d !== undefined && d < (c.half ?? 2.25) + SHORT + c.speed * PASSES) return false; }
    if (Math.abs(c.at.east - q[0][0]) > 80 || Math.abs(c.at.north - q[0][1]) > 80) return true; const d = reaches(c, q), half = c.half ?? 2.25; if (d === undefined || d < -half - 0.6) return true;
    return c.speed < 0.5 ? d > half + 0.6 : d > half + SHORT + c.speed * c.speed / (2 * GENTLY);
  }));
  const waits = (g: Gate, cars: readonly Coming[]) => cars.some((c) => c.speed < 0.5 && g.segs.some((q) => { const d = reaches(c, q); return d !== undefined && d > 0 && d < 12; }));

  return {
    get many() { return all.length; },
    fill(name, lines, last = true) {
      if (squares.has(name)) return; const mine: Link[] = [];
      for (const f of lines) {
        const id = f.id.join(":"), had = known.get(id); if (had) had.walled |= f.walled ?? 0; if (had || f.line.length < 2) continue;   // each square knows its own houses
        const cum = [0]; for (let k = 1; k < f.line.length; k++) cum.push(cum[k - 1]! + dist(f.line[k - 1]!, f.line[k]!)); const len = cum.at(-1)!; if (!(len > 0.5 && len < 100_000)) continue;
        const k = cum.findIndex((c) => c >= len / 2), t = (len / 2 - cum[k - 1]!) / (cum[k]! - cum[k - 1]!), p = f.line[k - 1]!, q = f.line[k]!, mid: XY = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        const l: Link = { line: f.line, cum, len, kind: f.kind, wide: f.wide, drawn: f.drawn, walled: f.walled ?? 0, off: !!f.off, a: node(f.a, f.line[0]!), b: node(f.b, f.line.at(-1)!), order: f.id, mid }; mine.push(l); known.set(id, l);
        for (const [n, end] of [[l.a, 0], [l.b, 1]] as const) { n.links.push({ l, end }); n.links.sort((x, y) => earlier(x.l.order, y.l.order) || x.end - y.end); }
        if (l.kind !== "path" && !l.off) for (let i = 1; i < l.line.length; i++) for (const c of cellsOf(l.line[i - 1]!, l.line[i]!)) { const had = lanes.get(c), piece: [Link, XY, XY] = [l, l.line[i - 1]!, l.line[i]!]; if (had) had.push(piece); else lanes.set(c, [piece]); }
        if (l.kind === "path") for (let i = 1; i < l.line.length; i++) { const a = l.line[i - 1]!, b = l.line[i]!, d = dist(a, b), h = heading(a, b), many = Math.max(1, Math.ceil(d / 5)); for (let u = 0; u < many; u++) { const x = a[0] + (b[0] - a[0]) * u / many, y = a[1] + (b[1] - a[1]) * u / many, c = cell(x, y), had = paths.get(c); if (had) had.push([x, y, h]); else paths.set(c, [[x, y, h]]); } }
      }
      // a line lies in the square of its middle, whichever square brought it; and footways that came may run beside streets that were here
      for (const l of mine) { const at = square(l.mid[0], l.mid[1]), had = loose.get(at); if (squares.has(at)) squares.get(at)!.push(l); else if (had) had.push(l); else loose.set(at, [l]); }
      if (!last) return; squares.set(name, loose.get(name) ?? []); loose.delete(name); for (const s of squares.values()) for (const l of s) l.open = l.cuts = l.walk = undefined;
    },
    // a place that was moved a little is the same one: whoever looks there has seen who is about
    wake(at) { const was = rings; rings = (Array.isArray(at) ? at as readonly Ground[] : [at as Ground]).map((g) => ({ ...g, fresh: was.find((q) => Math.hypot(q.east - g.east, q.north - g.north) < q.radius)?.fresh ?? true })); },
    step(cars, others = []) {
      if (unseen.length) for (const l of unseen.splice(0, setup.looks ?? LOOKS)) { walk(l); open(l); } else if (steps % 10 === 0) { if (rings.length) tend(); else all.length = 0; } steps++;
      const busy = new Map<string, Gate>();
      for (const o of all) {
        ahead(o); const g = o.gates[0], cos = Math.cos(o.yaw), sin = Math.sin(o.yaw), in_ = !!g && o.s > g.at; let want = o.pace, aside = 0, stay = false, most = 1.2;
        if (g && !in_ && g.at - o.s < 0.5 + o.v * 0.5) {
          const c = crossings.get(g.node), closed = !!c && c.shut > steps; if (closed || !clear(g, cars)) { want = 0; o.waited += TICK; } else o.waited = 0;
        }
        // whoever is close ahead: behind somebody slower, slower; somebody who stands or comes the other way is passed, on the side that is nearer
        // (`long`, `wide`: how much larger than a person it is; nobody walks into a car, they go round it)
        const mind = (x: number, y: number, yaw: number, v: number, long = 0, wide = 0) => {
          if (Math.abs(x - o.x) > 2.8 + long + wide || Math.abs(y - o.y) > 2.8 + long + wide) return;
          const c = Math.abs(Math.cos(yaw - o.yaw)), s = Math.abs(Math.sin(yaw - o.yaw)), l = (long * c + wide * s) / 2, r = (long * s + wide * c) / 2;
          const u = (x - o.x) * cos + (y - o.y) * sin, w = (x - o.x) * sin - (y - o.y) * cos; if (u < -l || u > 2.6 + l || Math.abs(w) > 0.66 + r) return;
          const same = v > 0.2 && Math.cos(yaw - o.yaw) > 0.7; if (same && u < 1.3 + l) { want = Math.min(want, v * 0.95); return; } if (same) return;
          if (long > 0) most = 3.5; if (Math.abs(w) > 0.55 + r) { stay = true; return; }
          aside = w >= 0 ? w - 0.6 - r : w + 0.6 + r; if (u < (long > 0 ? 1 : 0.55) + l && Math.abs(w) < 0.3 + r) want = Math.min(want, long > 0 ? 0 : 0.35);
        };
        for (const q of all) if (q !== o) mind(q.x, q.y, q.yaw, q.v); for (const b of others) mind(b.at.east, b.at.north, b.at.yaw, b.speed, Math.max(0, b.long - 0.6), Math.max(0, (b.width ?? 1.9) - 0.6));
        const to = Math.max(-most, Math.min(most, aside ? o.shift + aside : stay ? o.shift : 0)); o.shift += Math.sign(to - o.shift) * Math.min(Math.abs(to - o.shift), 0.7 * TICK);
        o.v += Math.max(-3 * TICK, Math.min(1.5 * TICK, want - o.v)); if (o.v < 0.02) o.v = 0;
        let ds = o.v * TICK; if (g && !in_ && !want && o.s + ds > g.at - 0.05) { ds = Math.max(0, g.at - 0.05 - o.s); o.v = 0; } o.s += ds; o.gone += ds;
        if (g && o.s > g.at) busy.set(g.node, g); if (g && o.s >= g.until) o.gates.shift();
        while (o.cum.length > 2 && o.cum[1]! < o.s) { o.cum.shift(); o.pts.shift(); }
        const p = on(o, o.s), d = turn(o.yaw, p.h); o.yaw += d * Math.min(1, 6 * TICK); o.x = p.x + Math.sin(p.h) * o.shift; o.y = p.y - Math.cos(p.h) * o.shift;
      }
      // the cars' turn, once people have had a crossing for long while a car waits
      for (const [k, g] of busy) { const c = crossings.get(k) ?? { on: 0, last: 0, shut: 0 }; crossings.set(k, c); c.on = steps - c.last > 10 ? TICK : c.on + TICK; c.last = steps; if (c.on > TURNS && c.shut <= steps && waits(g, cars)) { c.shut = steps + CARS_TURN / TICK; c.on = 0; } }
      return all.map((o) => ({ id: `person${o.n}`, at: { east: o.x, north: o.y, yaw: o.yaw }, speed: o.v, gone: o.gone, looks: o.looks }));
    },
    boxes() {
      const out: Box[] = []; for (const o of all) { const g = o.gates[0], on_ = !!g && o.s > g.at; out.push({ at: { east: o.x, north: o.y, yaw: o.yaw }, long: 0.6, width: 0.6, speed: o.v, foot: on_ ? "road" : "beside" }); if (on_) for (let s = o.s + 1.2; s < g.until - 0.4; s += 1.2) { const p = on(o, s); out.push({ at: { east: p.x, north: p.y, yaw: p.h }, long: 0.6, width: 0.6, speed: o.v, foot: "next" }); } }
      return out;
    },
  };
}
