// The everyday things kit: what stands round a home where the map shows nothing round it. Numbers in things.toml.
// Owned by the looks session. Universal rules: every choice is a hash of the home's place, and what a home's rules place stands within farm.reach
// (30 m) of the home, inside the 34 m margin round each square where its distances to roads, walls and yards are known. Drawn at levels 1 and 2 only.
// Larger things (car, tractor, trailer) are for later library components; the car here is the scenery's own.
import KIT from "./things.toml";
import { ground, type P } from "./data.ts";
import { At, type Batch, KIND, rgb, type C3 } from "./town.ts";
import { here as seed } from "./street.ts";

const K = KIT as any;
export const DWELLING = /^(house|detached|semi|semidetached_house|farm|cabin)$/;
const BARN = /^(barn|farm_auxiliary)$/;
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1], add = (a: P, b: P, s = 1): P => [a[0] + b[0] * s, a[1] + b[1] * s];
const span = (r: () => number, v: number[]) => v[0]! + (v[1]! - v[0]!) * r(), tint = (c: C3, k: number): C3 => [c[0] * k, c[1] * k, c[2] * k];
const toSeg = (p: P, a: P, e: P) => { const d: P = [e[0] - a[0], e[1] - a[1]], l = dot(d, d) || 1, t = Math.max(0, Math.min(1, dot([p[0] - a[0], p[1] - a[1]], d) / l)); return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t); };

/** `yard`: this home is the dwelling nearest its barn, so the farm's things stand by that barn once. `shrubs`: those added at its walls, with their reach. */
export interface Home { q: any; c: P; n: P; t: P; D: number; L: number; lane?: { a: P; e: P }; barn?: any; yard: boolean; cabin: boolean; shrubs: [P, number][]; others: P[][] }
/** Metres from p to the nearest wall of the other buildings round a home. */
const apart = (p: P, rings: P[][]) => { let d = 1e9; for (const ring of rings) for (let k = 0; k < ring.length; k++) d = Math.min(d, toSeg(p, ring[k]!, ring[(k + 1) % ring.length]!)); return d; };

/** Once per place: each home's own axes (from its longest wall), the side that faces its road, its drive and the barn of its farm. */
export function kitPlan(houses: any[], lanes: { q: any; a: P; e: P }[]): Map<any, Home> {
  const barns = houses.filter((o) => BARN.test(o.h.kind)), laneOf = new Map(lanes.map((l) => [l.q, l])), out = new Map<any, Home>(), yardOf = new Map<any, [Home, number]>();
  for (const q of houses) {
    if (!DWELLING.test(q.h.kind) || !q.to) continue; const ring: P[] = q.h.ring; let u: P = [1, 0], best = 0;
    for (let k = 0; k < ring.length; k++) { const a = ring[k]!, e = ring[(k + 1) % ring.length]!, l = Math.hypot(e[0] - a[0], e[1] - a[1]); if (l > best) { best = l; u = [(e[0] - a[0]) / l, (e[1] - a[1]) / l]; } }
    const v: P = [-u[1], u[0]]; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const p of ring) { const d: P = [p[0] - q.m[0], p[1] - q.m[1]], x = dot(d, u), z = dot(d, v); u0 = Math.min(u0, x); u1 = Math.max(u1, x); v0 = Math.min(v0, z); v1 = Math.max(v1, z); }
    const c = add(add(q.m, u, (u0 + u1) / 2), v, (v0 + v1) / 2), hu = (u1 - u0) / 2, hv = (v1 - v0) / 2, d: P = [q.to[0] - c[0], q.to[1] - c[1]], du = dot(d, u), dv = dot(d, v);
    const f = Math.abs(du) / Math.max(hu, .5) > Math.abs(dv) / Math.max(hv, .5) ? { n: [Math.sign(du) * u[0], Math.sign(du) * u[1]] as P, t: v, D: hu, L: hv } : { n: [Math.sign(dv) * v[0], Math.sign(dv) * v[1]] as P, t: u, D: hv, L: hu };
    let barn: any, bd = K.farm.barn_within; for (const o of barns) { const l = Math.hypot(o.m[0] - q.m[0], o.m[1] - q.m[1]); if (l < bd) { bd = l; barn = o; } }
    const others = houses.filter((o) => o !== q && Math.hypot(o.m[0] - q.m[0], o.m[1] - q.m[1]) < K.edge.others_within).map((o) => o.h.ring as P[]);
    const h: Home = { q, c, ...f, lane: laneOf.get(q), barn, yard: false, cabin: q.h.kind === "cabin", shrubs: [], others }; out.set(q, h);
    const y = barn && yardOf.get(barn); if (barn && (!y || bd < y[1])) yardOf.set(barn, [h, bd]);
  }
  for (const [h] of yardOf.values()) h.yard = true;
  return out;
}

/** Once per place: shrubs along the back and side walls of homes, farmhouses too, where the survey measured no plant near; `put` adds one to the place's plants. */
export function shrubs(homes: Map<any, Home>, measured: (p: P, r: number) => boolean, ok: (p: P) => boolean, put: (p: P, high: number, wide: number, tone: number) => void) {
  const S = K.shrubs; for (const h of homes.values()) { if (measured(h.c, S.clear)) continue; const r = seed(...h.c, 90201), n = Math.round(span(r, S.count));
    for (let k = 0, tries = 0; k < n && tries < 12; tries++) { const side = Math.floor(r() * 3), along = r() * 2 - 1, p = side === 0 ? add(add(h.c, h.n, -(h.D + S.off_wall)), h.t, along * h.L) : add(add(h.c, h.t, (side === 1 ? 1 : -1) * (h.L + S.off_wall)), h.n, along * h.D); if (!ok(p)) continue;
      const high = span(r, S.high), wide = span(r, S.wide); put(p, high, wide, r()); h.shrubs.push([p, wide / 2]); k++; } }
}

export interface Here { b: Batch; /** Where a piece that stands on the ground from `a` to `e` is drawn: with that ground, which may be open or hidden at a tunnel. */ on: (a: P, e: P) => Batch; level: number; g: (p: P, y?: number, turn?: number) => At; road: (p: P) => number; wall: (p: P) => number; hard: (p: P) => number; free: (p: P, room?: number) => boolean; wet: (p: P) => boolean; field: (p: P) => boolean;
  tuft: (p: C3, s: number) => void; fence: (a: P, e: P, style: number) => void; lowWall: (a: P, e: P) => void; cars: string[]; plotted: Set<any>; edged: Set<any> }

/** m: how far along its drive from its house wall a home's car stands at most (its middle). */
export const CAR_REACH: number = K.car.from_wall[1] + K.car.gap;
/** The cars a home wants on its drive, nose in or out, sometimes a second one behind the first: each where all four corners stand on the
 * drive's surface, clear of its walls, the road and its shrubs. `r`: the home's own chance, which the rest of its things draw on after them.
 * Whether a car stands is the piece's to say (./room.ts), and the piece its middle lies in draws it. */
export function kitCars(x: Here, h: Home, r = seed(...h.c, 90210)): { p: P; turn: number; suv: boolean; colour: string }[] {
  const out: { p: P; turn: number; suv: boolean; colour: string }[] = [], lane = h.lane; if (!lane || r() >= (h.cabin ? K.car.cabin : K.car.share)) return out;
  const len = Math.hypot(lane.a[0] - lane.e[0], lane.a[1] - lane.e[1]), w: P = [(lane.a[0] - lane.e[0]) / (len || 1), (lane.a[1] - lane.e[1]) / (len || 1)], across: P = [-w[1], w[0]], two = r() < K.car.second ? 2 : 1, [cl, cw] = K.car.footprint as number[];
  for (let k = 0; k < two; k++) { const s = span(r, K.car.from_wall) + k * K.car.gap, p = add(lane.e, w, s); if (s > len - 2.6 || [-1, 1].some((i) => [-1, 1].some((j) => x.hard(add(add(p, w, i * cl!), across, j * cw!)) > .1)) || x.wall(p) < 1.1 || x.road(p) < 1.2 || [...h.shrubs, ...out.map((c): [P, number] => [c.p, 2.4])].some(([o, d]) => Math.hypot(o[0] - p[0], o[1] - p[1]) < d + 2.4)) continue;
    out.push({ p, turn: Math.atan2(-w[0], w[1]) + (r() < .5 ? Math.PI : 0), suv: r() < .5, colour: x.cars[Math.floor(r() * x.cars.length)]! }); }
  return out;
}

/** One square: the things round each of its homes. */
export function kit(x: Here, homes: Home[]) { for (const h of homes) home(x, h); }

function home(x: Here, h: Home) {
  const { b, g, level } = x, r = seed(...h.c, 90210), plot = x.plotted.has(h.q), taken: [P, number][] = [...h.shrubs], room = (p: P, need: number) => !taken.some(([o, d]) => Math.hypot(o[0] - p[0], o[1] - p[1]) < d + need);
  const lane = h.lane, w: P = lane ? (() => { const l = Math.hypot(lane.a[0] - lane.e[0], lane.a[1] - lane.e[1]) || 1; return [(lane.a[0] - lane.e[0]) / l, (lane.a[1] - lane.e[1]) / l] as P; })() : h.n, across: P = [-w[1], w[0]];
  // a car on the drive, nose in or out; sometimes a second one behind it (kitCars): its place is taken whether or not it stands
  for (const c of kitCars(x, h, r)) taken.push([c.p, 2.4]);
  // the garden's edge to the road: a hedge, a fence, a low wall or nothing; with sides, it turns back along both sides. Its pieces are taken, so nothing below stands in it.
  const E = K.edge, open = h.barn ? E.farm_open : 0, wts = [E.hedge, E.fence, E.low_wall, E.none].map((v: number, i: number) => v * (1 - open) + (i === 3 ? open : 0)), tot = wts.reduce((a: number, v: number) => a + v, 0); let u = r() * tot, style = 0; while (style < 3 && (u -= wts[style]!) > 0) style++;
  const o = span(r, E.from_wall), sides = r() < E.sides, high = span(r, E.hedge_high), wide = span(r, E.hedge_wide), light = r() < E.light;
  if (style < 3 && !x.edged.has(h.q)) {   /* a street plot that has its own fence or wall keeps it */ const ends = h.L + E.beyond, A = add(add(h.c, h.n, h.D + o), h.t, -ends), B = add(add(h.c, h.n, h.D + o), h.t, ends), back = -(2 * h.D + o + E.back), gate = add(h.c, h.n, h.D + o), gated = !lane || toSeg(gate, lane.a, lane.e) > E.gate_drive;
    edge(E.piece, sides ? [add(A, h.n, back), A, B, add(B, h.n, back)] : [A, B], (p) => x.road(p) > .9 && x.wall(p) > .9 && x.hard(p) > .35 && !x.wet(p) && (!lane || toSeg(p, lane.a, lane.e) > 2.1) && (!gated || Math.hypot(p[0] - gate[0], p[1] - gate[1]) > E.gate) && apart(p, h.others) > E.others && room(p, .3), (a, e, front) => {
      taken.push([[(a[0] + e[0]) / 2, (a[1] + e[1]) / 2], style === 0 ? wide / 2 + .2 : .3]);
      if (style === 0) hedge(x, a, e, high, wide, r); else if (style === 2) x.lowWall(a, e); else if (front && level > 1) x.fence(a, e, light ? .3 : .8); else rails(x.on(a, e), g, a, e, light ? rgb("#dddbd2") : rgb("#6a5a48"));
    }); }
  // the garden things, one of each at most, round the back and sides
  const G = K.garden, rad = Math.max(h.L, h.D), inside = (p: P, need: number) => { const v: P = [p[0] - h.c[0], p[1] - h.c[1]], dt = Math.abs(dot(v, h.t)), dn = dot(v, h.n); return dt < h.L + E.beyond - need && dn > -(h.D + E.back - need) && dn < h.D + o - need - .5; };
  const spot = (ring: number[], need: number): P | undefined => { for (let k = 0; k < 14; k++) { const t = r() * 6.283, d: P = [Math.cos(t), Math.sin(t)], p = add(h.c, d, rad + span(r, ring)); if (dot(d, h.n) > G.front || !inside(p, need) || !x.free(p, need) || x.road(p) < 3 || x.wet(p) || x.field(p) || !room(p, need)) continue; taken.push([p, need]); return p; } };
  if (lane && !plot && r() < G.mailbox) { let m = lane.a; for (let d = 0; d < 14 && x.road(m) < .6; d += .25) m = add(lane.a, w, -d); const s = r() < .5 ? 1 : -1, p = add(m, across, s * G.mailbox_off); if (x.road(p) > .3 && x.road(p) < 2.6 && x.wall(p) > 2 && x.hard(p) > .1 && !x.wet(p)) mailbox(b, g(p, 0, Math.atan2(across[1], across[0]))); }
  if (lane && r() < G.bins) { const s = r() < .5 ? 1 : -1, p = add(add(lane.e, w, G.bins_at[0]), across, s * G.bins_at[1]); if (x.wall(p) > .4 && x.road(p) > 1 && room(p, .6)) { taken.push([p, .8]); bins(b, g, p, across, s, Math.atan2(w[1], w[0]) + Math.PI / 2, r); } }
  // a paved terrace by a back or side wall, the table on it; then the things a street plot already rolls for itself (table, trampoline, flagpole) only off a plot
  if (r() < G.terrace) { const s = Math.floor(r() * 3), n: P = s === 0 ? [-h.n[0], -h.n[1]] : s === 1 ? h.t : [-h.t[0], -h.t[1]], depth = s === 0 ? h.D : h.L, along = s === 0 ? h.L : h.D, wide = Math.min(along * G.terrace_long, span(r, G.terrace_wide)), half = G.terrace_deep / 2;
    const p = add(add(h.c, n, depth + half + .05), s === 0 ? h.t : h.n, (r() - .5) * Math.max(0, along * 2 - wide)), corners = [-1, 1].flatMap((i) => [-1, 1].map((j) => add(add(p, n, i * (half - .1)), [-n[1], n[0]], j * wide / 2))), ys = corners.map((q) => ground(...q));
    if (corners.every((q) => x.wall(q) > -.05 && x.road(q) > 2 && x.hard(q) > .3 && !x.wet(q)) && room(p, wide / 2) && Math.max(...ys) - Math.min(...ys) < G.terrace_slope) { taken.push([p, Math.max(half, wide / 2) + .3]); const f = g(p, 0, Math.atan2(n[1], n[0])); b.box(f, -half, -.3, -wide / 2, half, .06, wide / 2, KIND.paving, tint(rgb(r() < .5 ? "#a9a59d" : "#8f8a80"), .92 + .16 * r()), "rlfbt"); if (r() < G.terrace_table) table(b, x.g(p, .06, r() * 6), rgb(r() < .5 ? "#8a7a62" : "#6d6a64")); } }
  if (!plot && r() < G.table) { const p = spot(G.near, 1.4); if (p) table(b, g(p, 0, r() * 6), rgb(r() < .5 ? "#8a7a62" : "#6d6a64")); }
  if (!plot && !h.cabin && r() < G.trampoline) { const p = spot(G.far, 2.8); if (p) trampoline(b, g(p)); }
  if (!plot && r() < G.flagpole) { const p = spot(G.far, 1.5); if (p) flagpole(b, g(p)); }
  if (r() < G.dryer) { const p = spot(G.near, 1.6); if (p) dryer(b, g(p, 0, r() * 6)); }
  if (!h.cabin && r() < G.playhouse) { const p = spot(G.far, 1.6); if (p) playhouse(b, g(p, 0, r() * 6), rgb(["#8c2f22", "#d9c27a", "#e6e3da"][Math.floor(r() * 3)]!)); }
  // split wood along a side wall, its length along the wall
  if (r() < G.woodpile) { const s = r() < .5 ? 1 : -1, p = add(add(h.c, h.t, s * (h.L + G.woodpile_off)), h.n, (r() - .5) * h.D), long = span(r, G.woodpile_long); if (x.wall(p) > .2 && x.road(p) > 2 && !x.wet(p) && room(p, long / 2)) { taken.push([p, long / 2]); woodpile(b, g(p, 0, Math.atan2(h.t[1], h.t[0])), long, .9 + r() * .5, r() < G.woodpile_roofed); } }
  // at a farm, once per barn: by the barn, clear of the way from the barn to the dwelling
  if (h.yard) { const F = K.farm, c: P = h.barn.m, br = Math.max(...h.barn.h.ring.map((v: P) => Math.hypot(v[0] - c[0], v[1] - c[1]))), near = (need: number): P | undefined => { for (let k = 0; k < 16; k++) { const t = r() * 6.283, p = add(c, [Math.cos(t), Math.sin(t)], br + 1 + need + r() * F.ring);
      if (x.wall(p) > need && x.road(p) > 2.5 && !x.wet(p) && !x.field(p) && Math.hypot(p[0] - h.c[0], p[1] - h.c[1]) < F.reach && toSeg(p, c, h.c) > need + F.track && room(p, need)) { taken.push([p, need]); return p; } } };
    if (r() < F.woodpile) { const p = near(1.6); if (p) woodpile(b, g(p, 0, r() * 6), 2.5 + r() * 2.5, 1.1 + r() * .5, r() < .5); }
    if (r() < F.tank) { const p = near(1.5); if (p) tank(b, g(p, 0, r() * 6), r() < .5 ? rgb("#3c5a3f") : rgb("#8b8f8c")); }
    if (r() < F.heap) { const p = near(3); if (p) heap(b, g(p, 0, r() * 6)); } }
}

/** Walks a line in pieces of about `piece` metres; runs of three or more pieces that are clear are drawn. */
function edge(piece: number, line: P[], clear: (p: P) => boolean, draw: (a: P, e: P, front: boolean) => void) {
  let run: [P, P, boolean][] = []; const put = () => { if (run.length > 2) run.forEach(([a, e, f]) => draw(a, e, f)); run = []; };
  for (let i = 0; i < line.length - 1; i++) { const a = line[i]!, e = line[i + 1]!, l = Math.hypot(e[0] - a[0], e[1] - a[1]), n = Math.max(1, Math.round(l / piece)), front = line.length === 2 || i === 1;
    for (let k = 0; k < n; k++) { const p = add(a, [e[0] - a[0], e[1] - a[1]], k / n), q = add(a, [e[0] - a[0], e[1] - a[1]], (k + 1) / n); if (clear([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])) run.push([p, q, front]); else put(); } }
  put();
}
function hedge(x: Here, a: P, e: P, high: number, wide: number, r: () => number) {
  const L = Math.hypot(e[0] - a[0], e[1] - a[1]), f = x.g(a, 0, Math.atan2(e[1] - a[1], e[0] - a[0])), dy = ground(...e) - ground(...a), H = high + dy / 2 + (r() - .5) * .14, col = tint(rgb("#34502a"), .82 + .3 * r()), W = wide / 2, b = x.on(a, e);
  b.box(f, -.06, Math.min(0, dy) - .15, -W, L + .06, H, W, KIND.leaves, col, "rlfbt", { low: true });
  if (x.level > 1) { b.box(f, .1, H, -W + .12, L - .1, H + .1 + r() * .06, W - .12, KIND.leaves, tint(col, 1.08), "rlfbt"); for (const s of [-1, 1]) if (r() < .5) x.tuft(f.p(L * r(), Math.min(0, dy) + .02, s * (W + .08)), .14 + r() * .18); }
}

function rails(b: Batch, g: Here["g"], a: P, e: P, col: C3) {
  const L = Math.hypot(e[0] - a[0], e[1] - a[1]), f = g(a, 0, Math.atan2(e[1] - a[1], e[0] - a[0])), dy = ground(...e) - ground(...a);
  for (const s of [0, 1]) b.box(f, s * L - .05, -.1 + s * dy, -.05, s * L + .05, 1.0 + s * dy, .05, KIND.plain, col, "rlfbt", { low: true }); for (const y of [.38, .82]) b.bar(f.p(0, y, 0), f.p(L, y + dy, 0), .03, .03, 4, KIND.plain, col);
}

export function mailbox(b: Batch, f: At) {
  const post = rgb("#6b5a45"); b.box(f, -.42, .85, -.16, .42, .9, .2, KIND.plain, post, "rlfbtu"); for (const x of [-.32, .32]) b.box(f, x - .05, -.1, -.05, x + .05, .85, .05, KIND.plain, post, "rlfb", { low: true });
  for (const [x, c] of [[-.2, "#31533c"], [.22, "#7d8285"]] as const) { b.box(f, x - .18, .9, -.14, x + .18, 1.2, .2, KIND.plain, rgb(c), "rlfb", { gloss: .4 }); for (const s of [-1, 1]) b.quad(f, [x + s * .18, 1.19, .2], [x + s * .18, 1.19, -.14], [x + s * .18, 1.285, -.14], [x + s * .18, 1.2, .2], KIND.plain, rgb(c), { gloss: .4 }); b.quad(f, [x - .2, 1.2, .24], [x + .2, 1.2, .24], [x + .2, 1.29, -.16], [x - .2, 1.29, -.16], KIND.plain, rgb(c, .8), { gloss: .4 }); }
}

export function bins(b: Batch, g: Here["g"], c: P, across: P, s: number, turn: number, r: () => number) {
  ["#2f5d3a", "#3a3d40", "#5a4632"].slice(0, 2 + Math.floor(r() * 2)).forEach((lid, k) => { const f = g([c[0] + across[0] * s * k * .68, c[1] + across[1] * s * k * .68], 0, turn + (r() - .5) * .3); b.box(f, -.27, .07, -.3, .27, .95, .3, KIND.plain, rgb("#3b4145"), "rlfb", { low: true, gloss: .3 }); b.box(f, -.3, .95, -.33, .3, 1.04, .34, KIND.plain, rgb(lid), "rlfbt", { gloss: .3 }); });
}

export function table(b: Batch, f: At, wood: C3) {
  b.box(f, -.8, .7, -.4, .8, .75, .4, KIND.lying, wood, "rlfbtu"); for (const z of [-.75, .75]) b.box(f, -.8, .42, z - .15, .8, .46, z + .15, KIND.lying, wood, "rlfbtu");
  for (const x of [-.6, .6]) { b.box(f, x - .02, .36, -.8, x + .02, .43, .8, KIND.plain, wood, "rlfbtu"); for (const z of [-1, 1]) b.bar(f.p(x, -.05, z * .62), f.p(x, .7, z * .22), .035, .035, 4, KIND.plain, wood); }
}

export function trampoline(b: Batch, f: At) {
  for (let k = 0; k < 18; k++) { const u = k / 18 * 6.283, v = (k + 1) / 18 * 6.283, c = (a: number, q: number, y: number): C3 => [Math.cos(a) * q, y, -Math.sin(a) * q];
    b.quad(f, c(u, 1.85, .86), c(v, 1.85, .86), c(v, 1.5, .88), c(u, 1.5, .88), KIND.plain, rgb("#34464f")); b.quad(f, c(u, 1.5, .82), c(v, 1.5, .82), [0, .8, 0], [0, .8, 0], KIND.plain, [.02, .02, .02]); if (k % 3 === 0) b.bar(f.p(...c(u, 1.8, 0)), f.p(...c(u, 1.8, .86)), .025, .025, 5, KIND.plain, rgb("#8d9396")); }
}

export function flagpole(b: Batch, f: At) { b.bar(f.p(0, -.1, 0), f.p(0, 8.2, 0), .06, .035, 8, KIND.plain, rgb("#eceae4"), .3); b.bar(f.p(0, 8.2, 0), f.p(0, 8.32, 0), .08, .02, 8, KIND.plain, rgb("#b79a52"), .4); }

/** A rotary washing line: a pole, four arms, two rings of line. */
function dryer(b: Batch, f: At) {
  const m = rgb("#b9bcbb"); b.bar(f.p(0, -.1, 0), f.p(0, 1.78, 0), .03, .025, 6, KIND.plain, m, .3); const arm = (k: number, q: number): C3 => { const t = k * Math.PI / 2; return [Math.cos(t) * q, 1.7 + q * .1, Math.sin(t) * q]; };
  for (let k = 0; k < 4; k++) { b.bar(f.p(0, 1.72, 0), f.p(...arm(k, 1.3)), .014, .01, 4, KIND.plain, m, .3); for (const q of [.8, 1.25]) b.bar(f.p(...arm(k, q)), f.p(...arm(k + 1, q)), .006, .006, 3, KIND.plain, rgb("#d8d8d2")); }
}

/** A child's play house: board walls, a pitched roof, a dark door. */
function playhouse(b: Batch, f: At, col: C3) {
  const roof = rgb("#3a3a38"); b.box(f, -.8, -.1, -.65, .8, 1.25, .65, KIND.upright, col, "rlfb", { low: true });
  for (const s of [-1, 1]) { b.quad(f, [-s * .95, 1.2, s * .8], [s * .95, 1.2, s * .8], [s * .95, 1.82, 0], [-s * .95, 1.82, 0], KIND.tiles, roof); b.quad(f, [s * .8, 1.25, -s * .65], [s * .8, 1.25, s * .65], [s * .8, 1.8, 0], [s * .8, 1.8, 0], KIND.upright, col); }
  b.quad(f, [-.25, .02, .66], [.25, .02, .66], [.25, 1.0, .66], [-.25, 1.0, .66], KIND.plain, [.05, .045, .04]);
}

/** Split wood stacked against a wall or by the barn; sometimes a sheet of roofing on top. */
function woodpile(b: Batch, f: At, L: number, H: number, roofed: boolean) {
  b.box(f, -.3, -.05, -L / 2, .3, H, L / 2, KIND.log, [.40, .30, .19], "rlfbt", { low: true }); b.box(f, -.32, -.08, -L / 2 - .04, .32, .06, L / 2 + .04, KIND.plain, [.2, .18, .16], "rlfbt");
  if (roofed) b.box(f, -.42, H + .02, -L / 2 - .12, .42, H + .05, L / 2 + .12, KIND.plain, [.16, .17, .17], "rlfbtu", { gloss: .3 });
}

/** A farm's diesel tank on its stand, with a small pump. */
function tank(b: Batch, f: At, col: C3) {
  b.bar(f.p(-1.05, 1.35, 0), f.p(1.05, 1.35, 0), .62, .62, 14, KIND.plain, col, .35); for (const x of [-.7, .7]) for (const z of [-.45, .45]) b.bar(f.p(x, -.1, z), f.p(x, 1.0, z * .6), .04, .04, 4, KIND.plain, [.18, .18, .18]);
  b.box(f, .7, .9, .62, 1.0, 1.4, .82, KIND.plain, [.2, .22, .22], "rlfbt", { gloss: .3 });
}

/** A heap of muck by the byre, dark and low. */
function heap(b: Batch, f: At) { b.bar(f.p(0, -.4, 0), f.p(0, 1.0, 0), 2.6, .7, 12, KIND.soil, [.16, .12, .08]); b.bar(f.p(0, 1.0, 0), f.p(0, 1.15, 0), .7, .1, 12, KIND.soil, [.14, .1, .07]); }
