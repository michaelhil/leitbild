// The cabin: what the two in the cart sit on, hold, press and look at; the battery under them and its charging socket.
// Four shapes of our own do most of it: a moulded body with wells sunk into its deck (the dashboard), a padded roll with seams (seats), a cord along a line (piping, rims) and a plate with rounded edges.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../generator/kit.ts";
import { add, deg, cross, dot, mul, norm, sub, type Vec2, type Vec3 } from "../../../generator/math.ts";
import { dense, drawnIn, frame, softBox, softRect } from "../../../generator/panels.ts";
import { aim, bends, mix, rounded, Skin, TAU, turned, type Corner } from "../../../generator/skin.ts";

type Four = [number, number, number, number]; type Five = [...Four, number]; type Six = [...Five, number]; type Seven = [...Six, number];
const UP: Vec3 = [0, 0, 1], LEFT: Vec3 = [0, 1, 0], AHEAD: Vec3 = [1, 0, 0], HALF = TAU / 2, QUARTER = TAU / 4;

/** A value read off a line of points [x, value], x growing; it ends level. */
const along = (line: readonly (readonly number[])[]) => (x: number): number => {
  const i = line.findIndex((p) => p[0]! >= x); if (i < 0) return line.at(-1)![1]!; if (i === 0) return line[0]![1]!;
  const [a, b] = [line[i - 1]!, line[i]!]; return mix(a[1]!, b[1]!, (x - a[0]!) / (b[0]! - a[0]!));
};
/** A cord along a line of points: piping, rims, tubes. `up`: a direction in which no piece of it runs. */
function cord(k: Kit, path: Vec3[], r: number, n: number, up: Vec3, closed = false): Mesh {
  const s = new Skin(), m = path.length, at = (i: number) => path[closed ? (i + m) % m : Math.max(0, Math.min(m - 1, i))]!;
  const rings = path.map((p, i) => { const t = norm(sub(at(i + 1), at(i - 1))), u = norm(sub(up, mul(t, dot(up, t)))), v = cross(t, u); return s.loop(Array.from({ length: n }, (_, j) => add(p, add(mul(u, r * Math.cos((j / n) * TAU)), mul(v, r * Math.sin((j / n) * TAU)))))); });
  for (let i = 0; i < (closed ? m : m - 1); i++) s.strip(rings[i]!, rings[(i + 1) % m]!);
  if (!closed) { s.fan(rings[0]!, path[0]!); s.fan(rings.at(-1)!, path.at(-1)!); } return s.solid(k, 80);
}
/** A line without the points that lie, to within `off`, straight between their neighbours. */
const sparse = (path: Vec3[], off: number): Vec3[] => path.reduce<Vec3[]>((kept, p, i) => { const a = kept.at(-1), b = path[i + 1]; if (a && b) { const d = sub(b, a), t = sub(p, a), away = cross(d, t); if (dot(away, away) < off * off * dot(d, d) && dot(d, t) > 0) return kept; } kept.push(p); return kept; }, []);
/** An outline pushed up by `high`, its upper edge rounded by r in n steps, its lower one too if asked. */
function plate(k: Kit, o: Vec2[], high: number, r: number, n: number, below = false): Mesh {
  const turn = Array.from({ length: n + 1 }, (_, i) => (i / n) * QUARTER), ring = (by: number, z: number) => drawnIn(o, by).map(([x, y]): Vec3 => [x, y, z]);
  return k.loft([...(below ? turn.map((a) => ring(r * (1 - Math.sin(a)), r * (1 - Math.cos(a)))) : [ring(0, 0)]), ...turn.map((a) => ring(r * (1 - Math.cos(a)), high - r * (1 - Math.sin(a))))], { crease: 60 });
}
/** A rectangle round its middle. */
const field = (long: number, wide: number, r: number, n: number): Vec2[] => softRect(-long / 2, -wide / 2, long / 2, wide / 2, r, n);
/** What stands on z = 0, its x running up the slope, set on a place of a slope that rises ahead. */
const onSlope = (k: Kit, m: Mesh, at: Vec3, rises: number): Mesh => k.translate(k.rotate(m, LEFT, -rises), at);
/** A drawing [ahead, up] made solid across, its middle at y. */
const across = (k: Kit, o: Vec2[], wide: number, y: number, bevel = 0): Mesh => k.translate(k.rotate(k.extrude(o, wide, { bevel }), AHEAD, QUARTER), [0, y + wide / 2, 0]);

interface Well { line: Vec2[]; floor: number; lip: number; foot: number; narrows: number }
interface Moulded { side: Vec2[]; deck: number; half: (x: number) => number; falls: (x: number, y: number) => number; round: number; pieces: number; bends: number[]; lines: number[]; near: Vec2; wells: Well[] }
/** A moulded body: its section [ahead, up], which begins with its deck and closes round below, carried across, its ends rounded, and wells sunk into the deck.
 *  The deck is cut into strips at every point of a well, so that wells of any outline fit without a gap. */
function moulded(k: Kit, o: Moulded): Mesh {
  const s = new Skin(), deck = o.side.slice(0, o.deck + 1), top = along(deck), last = deck.length - 1, edge = (x: number) => o.half(x) - o.round, z = (x: number, y: number) => top(x) - o.falls(x, y);
  const X: number[] = []; for (const x of [...deck, ...o.wells.flatMap((w) => w.line)].map((p) => p[0]).concat(o.bends.filter((x) => x > deck[0]![0] && x < deck[last]![0])).sort((a, b) => a - b)) if (!X.length || x - X.at(-1)! > o.near[0]) X.push(x);
  const snap = (x: number) => X.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)), between = (list: number[], a: number, b: number) => { const t = list.filter((v) => v > Math.min(a, b) && v < Math.max(a, b)); return a < b ? t : t.reverse(); };
  // every well's outline with a point on each strip's edge, and on each edge the lines across that keep clear of those points
  const cut = o.wells.map((w) => w.line.map(([x, y]): Vec2 => [snap(x), y]).flatMap((p, i, l) => { const q = l[(i + 1) % l.length]!; return [p, ...between(X, p[0], q[0]).map((x): Vec2 => [x, mix(p[1], q[1], (x - p[0]) / (q[0] - p[0]))])]; }));
  const met = X.map((x) => cut.flat().filter((p) => p[0] === x).map((p) => p[1])), grid = met.map((own) => o.lines.filter((y) => own.every((v) => Math.abs(v - y) > o.near[1])));
  const loops = cut.map((l) => l.flatMap((p, i) => { const q = l[(i + 1) % l.length]!; return p[0] === q[0] ? [p, ...between(grid[X.indexOf(p[0])]!, p[1], q[1]).map((y): Vec2 => [p[0], y])] : [p]; }));
  for (let i = 0; i + 1 < X.length; i++) {
    const [a, b] = [X[i]!, X[i + 1]!], sides: Vec2[] = [[-edge(a), -edge(b)], [edge(a), edge(b)], ...loops.flatMap((l) => l.flatMap((p, n): Vec2[] => { const q = l[(n + 1) % l.length]!; return p[0] === a && q[0] === b ? [[p[1], q[1]]] : p[0] === b && q[0] === a ? [[q[1], p[1]]] : []; }))].sort((p, q) => p[0] + p[1] - q[0] - q[1]) as Vec2[];
    for (let n = 0; n < sides.length; n += 2) {
      const rung = (j: number, x: number, e: 0 | 1) => { const [y0, y1] = [sides[n]![e], sides[n + 1]![e]], mids = [...new Set([...met[j]!, ...grid[j]!])].filter((y) => y > y0 && y < y1).sort((p, q) => p - q); return s.loop([...(y1 > y0 ? [y0, ...mids, y1] : [y0])].map((y): Vec3 => [x, y, z(x, y)])); };
      s.ladder(rung(i, a, 0), rung(i + 1, b, 1), (p) => p[1]);
    }
  }
  loops.forEach((l, i) => {
    const w = o.wells[i]!, plain = w.line.map(([x, y]): Vec2 => [snap(x), y]), n = plain.length, mid: Vec2 = [plain.reduce((v, p) => v + p[0] / n, 0), plain.reduce((v, p) => v + p[1] / n, 0)], ring = (line: Vec2[], by: number, h: (x: number, y: number) => number) => s.loop((by ? drawnIn(line, by) : line).map(([x, y]): Vec3 => [x, y, h(x, y)]));
    const lip = ring(l, w.lip, (x, y) => z(x, y) - w.lip), walls = Array.from({ length: o.pieces + 1 }, (_, m) => { const a = (m / o.pieces) * QUARTER; return ring(plain, w.lip + w.narrows + w.foot * (1 - Math.cos(a)), () => w.floor + w.foot * (1 - Math.sin(a))); });
    s.strip(ring(l, 0, z), lip); s.zip(lip, walls[0]!, (p) => Math.atan2(p[1] - mid[1], p[0] - mid[0])); for (let m = 0; m < o.pieces; m++) s.strip(walls[m]!, walls[m + 1]!); s.fan(walls.at(-1)!, [mid[0], mid[1], w.floor]);
  });
  // face, underside and front, then the two ends
  const rest = [...o.side.slice(last), o.side[0]!].flatMap((p, i, l): Vec2[] => { const q = l[i + 1]; return q ? [p, ...between(o.bends, p[0], q[0]).map((x): Vec2 => [x, mix(p[1], q[1], (x - p[0]) / (q[0] - p[0]))])] : [p]; }), row = rest.map(([x, h]) => s.loop([-edge(x), ...o.lines, edge(x)].map((y): Vec3 => [x, y, h - o.falls(x, y)])));
  for (let i = 0; i + 1 < row.length; i++) s.strip(row[i]!, row[i + 1]!, true);
  const round = [...X.map((x): Vec2 => [x, top(x)]), ...rest.slice(1, -1)];
  for (const e of [1, -1]) {
    const rings = Array.from({ length: o.pieces + 1 }, (_, n) => { const a = (n / o.pieces) * QUARTER, y = (x: number) => e * (edge(x) + o.round * Math.sin(a)); return s.loop((n ? drawnIn(round, o.round * (1 - Math.cos(a))) : round).map(([x, h], i): Vec3 => { const w = y(round[i]![0]); return [x, w, h - o.falls(round[i]![0], w)]; })); });
    for (let n = 0; n + 1 < rings.length; n++) s.strip(rings[n]!, rings[n + 1]!); const end = rings.at(-1)!; s.ladder(end.slice(0, X.length), end.slice(X.length).reverse(), (p) => p[0]);
  }
  return s.solid(k, 40);
}

/** The dashboard's form, which others read who set something on it: how high it lies at a place, and how steep it rises ahead. */
function dash(c: Ctx) {
  const list = c.arr("dash.side") as Corner[], side = rounded(list, true, 0, 0.5), end = list[2]!, half = along(c.arr("dash.half") as Vec2[]), [rear, front] = c.arr("dash.falls") as Vec2, wide = Math.max(...(c.arr("dash.half") as Vec2[]).map((p) => p[1]));
  const deck = side.findIndex((p) => p[0] === end[0] && p[1] === end[1]), top = along(side.slice(0, deck + 1)), x0 = list.at(-1)![0], x1 = end[0], falls = (x: number, y: number) => (y / wide) ** 2 * mix(rear, front, Math.max(0, Math.min(1, (x - x0) / (x1 - x0))));
  const high = (x: number, y: number) => top(x) - falls(x, y), step = (c.arr("dash.cup") as Five)[2], rises = (x: number, y: number) => Math.atan2(high(x + step, y) - high(x - step, y), 2 * step);
  return { side, deck, half, wide, falls, high, rises };
}

/** One padded part, lying: x along it, y across, z up out of it. A roll of padding with rounded edges, hollowed for a person, its middle quilted by seams; and its piping, along both its sides or all round the side that is seen. */
function padded(c: Ctx, key: string, allRound = false): { padding: Mesh; piping: Mesh[] } {
  const k = c.kit, [long, thick, wide] = c.arr(`${key}.size`) as Vec3, [behind, before, below, side, plan] = c.arr(`${key}.rounds`) as Five, [deep, mid, reach] = c.arr(`${key}.dish`) as Vec3, [seam, sw, sd, swell] = c.arr(`${key}.seam`) as Four, pleats = c.arr(`${key}.pleats`) as number[];
  const [gaps, middle, flank, edges, back, front] = c.arr("pad.net") as Six, half = wide / 2, parts = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n), bell = (t: number) => (Math.abs(t) < 1 ? Math.cos(t * QUARTER) ** 2 : 0), notch = (t: number) => Math.max(0, 1 - Math.abs(t));
  // its outline from the side: place, the way out, and how much of the hollow and the seams reaches there
  type Dot = [number, number, number, number, number]; const arc = (x: number, z: number, r: number, from: number, n: number, w: number): Dot[] => parts(n).map((t) => { const a = from - t * QUARTER; return [x + r * Math.cos(a), z + r * Math.sin(a), Math.cos(a), Math.sin(a), w]; });
  const marks = [behind, ...pleats, long - before], flat = marks.slice(1).flatMap((b, i) => { const a = marks[i]! + (i ? sw : 0), e = b - (i < pleats.length ? sw : 0), inner = parts(gaps + 1).slice(i ? 0 : 1, i < pleats.length ? undefined : -1).map((t) => mix(a, e, t)); return i < pleats.length ? [...inner, b] : inner; });
  const outline: Dot[] = [...arc(below, below, below, 3 * QUARTER, 2, 0), ...arc(behind, thick - behind, behind, HALF, back, 0), ...flat.map((x): Dot => [x, thick, 0, 1, 1]), ...arc(long - before, thick - before, before, QUARTER, front, 1), ...arc(long - below, below, below, 0, 2, 0)];
  const height = (x: number, w: number, y: number) => {
    const a = Math.abs(y), inside = a < seam, n = marks.findIndex((m) => m > x), [m0, m1] = [marks[Math.max(0, n - 1)]!, marks[n < 0 ? marks.length - 1 : n]!], puff = (t: number) => Math.max(0, 1 - t * t);
    const seams = Math.max(notch((a - seam) / sw), inside ? Math.max(0, ...pleats.map((p) => notch((x - p) / sw))) : 0) * sd, swells = inside ? (m1 > m0 ? puff((2 * x - m0 - m1) / (m1 - m0)) : 0) : puff((2 * a - seam - half) / (half - seam));
    return w * (swell * swells - seams - deep * bell((x - mid) / reach) * bell(a / half));
  };
  const spot = (y: number, [x, z, nx, nz, w]: Dot, out = 0): Vec3 => {
    const a = Math.abs(y), e = Math.max(0, a - half + side), q = Math.max(0, a - half + plan), by = side - Math.sqrt(Math.max(0, side * side - e * e)), less = 1 - (plan - Math.sqrt(Math.max(0, plan * plan - q * q))) / long, h = height(x, w, y) - by + out; return [x * less + nx * h, y, z + nz * h];
  };
  const rims = parts(edges).map((t) => half - side + side * Math.sin(t * QUARTER)), right = [...parts(middle).map((t) => mix(0, seam - sw, t)).filter((y) => y > 0), seam, ...parts(flank + 1).slice(0, -1).map((t) => mix(seam + sw, half - side, t)), ...rims], lines = [...right.slice().reverse().map((y) => -y), 0, ...right];
  const [r, out, where, off] = c.arr("pad.cord") as Four, run = half - side + side * Math.sin(deg(where)), n = c.p("cabin.cord"), foot = outline.findIndex((d) => d[0] === behind), tip = outline.findLastIndex((d) => d[0] === long - before), low = outline[foot - (back >> 1)]!;
  // all round: up one side, over the upper edge with its round corners, down the other, back along the lower edge
  const swept = parts(2 * front).map((t) => half - plan + plan * Math.cos(t * QUARTER)).map((y, i): Vec2 => [y, i / (2 * front)]).filter(([y]) => y < run - off), tips = [...swept, [0, 1] as Vec2, ...swept.slice().reverse().map(([y, t]): Vec2 => [-y, t])], edge = (t: number): Dot => arc(long - before, thick - before, before, QUARTER * (1 - t / 2), 1, 1)[0]!, up = (y: number) => outline.slice(foot, tip + 1).map((d) => spot(y, d, out));
  const welts = allRound ? [[...sparse(up(run), off), ...tips.map(([y, t]) => spot(y, edge(t), out)), ...sparse(up(-run).reverse(), off), ...[run, ...rims.filter((y) => y < run).reverse(), 0].flatMap((y, i, l) => (i < l.length - 1 ? [-y] : [0, ...l.slice(0, -1).reverse()])).map((y) => spot(y, low, out))]] : [run, -run].map((y) => sparse(outline.slice(1, -1).map((d) => spot(y, d, out)), off));
  return { padding: k.loft(lines.map((y) => outline.map((d) => spot(y, d))), { crease: c.p("cabin.crease") }), piping: welts.map((l) => cord(k, l, r, n, allRound ? UP : LEFT, allRound)) };
}

/** One pedal about its hinge: the barrel on the floor, the arm, and on it a steel plate with a ribbed rubber pad for each of its `pads`. */
function pedal(c: Ctx, pads: Five[]) {
  const k = c.kit, [r, long] = c.arr("pedals.hinge") as Vec2, [w0, w1, t, b] = c.arr("pedals.arm") as Four, [pt, rim, corner] = c.arr("pedals.plate") as Vec3, [rubber, high, wide] = c.arr("pedals.pad") as Vec3, n = c.p("cabin.corner"), end = Math.max(...pads.map((p) => p[1])), leans = (m: Mesh) => k.rotate(m, LEFT, -c.p("pedals.lean"));
  const shape = ([a, e, h0, h1]: Five, by: number): Vec2[] => { const o = rounded([[a - by, -h0 - by, corner], [e + by, -h1 - by, corner], [e + by, h1 + by, corner], [a - by, h0 + by, corner]], true, 0, 1); return o; };
  const arm = k.translate(k.extrude([[0, -w0 / 2], [end - corner, -w1 / 2], [end - corner, w1 / 2], [0, w0 / 2]], t, { bevel: b }), [0, 0, -t / 2]), barrel = k.translate(k.rotate(k.cylinder(r, long, { segments: c.p("cabin.small") + 4, bevel: r / 8 }), AHEAD, -QUARTER), [0, -long / 2, 0]);
  const steel = pads.map((p) => k.translate(k.extrude(shape(p, rim), pt, { bevel: pt / 4 }), [0, 0, t / 2 - pt / 6])), z = t / 2 + pt - pt / 6;
  const soft = pads.map((p) => k.translate(plate(k, shape(p, 0), rubber, rubber / 3, 2), [0, 0, z - pt / 6]));
  const ribs = pads.flatMap(([a, e, h0, h1, many]) => Array.from({ length: many }, (_, i) => { const q = (i + 1 / 2) / many, x = mix(a, e, q), h = mix(h0, h1, q) - corner / 2 - (i === 0 || i === many - 1 ? corner / 4 : 0); return k.translate(k.box(wide, 2 * h, 2 * high), [x, 0, z - pt / 6 + rubber - high]); }));
  return [k.part("alloy", ...[...steel, ...soft].map(leans)), k.part("mat_dark", barrel, ...[arm, ...ribs].map(leans))];
}

export const components: GroupModule["components"] = {
  C_dashboard: (c) => {
    const { kit: k } = c, d = dash(c), n = c.p("cabin.turn"), small = c.p("cabin.small"), five = c.p("cabin.cord"), corner = c.p("cabin.corner"), [many0, pitch, long, near, apart] = c.arr("dash.net") as Five, crease = c.p("cabin.crease");
    const circle = ([x, y]: Vec2, r: number, m: number): Vec2[] => k.circleOutline(r, m).map(([a, b]): Vec2 => [x + a, y + b]), on = (line: Vec2[], up: number): Vec3[] => line.map(([x, y]) => [x, y, d.high(x, y) + up]);
    const [cr, cf, lip, foot, less] = c.arr("dash.cup") as Five, [tr, tf, tl, tt, tn] = c.arr("dash.tray") as Five, [br, bu] = c.arr("dash.ball") as Vec2, cups = c.arr("dash.cups") as Vec2[], balls = c.arr("dash.balls") as Vec2[];
    const [sx, sy, sz] = c.arr("direction.at") as Vec3, [wl, ww, wf] = c.arr("direction.well") as Vec3, [bx, by, ix, iy, bz, bc] = c.arr("direction.bezel") as Six, rise = -c.p("direction.lean");
    const trays = (c.arr("dash.trays") as Four[]).map(([a, b, e, f]) => softRect(a, b, e, f, tr, corner)), lines = Array.from({ length: many0 }, (_, i) => (i - (many0 - 1) / 2) * pitch);
    const body = moulded(k, {
      side: [...d.side.slice(0, d.deck), ...dense([...d.side.slice(d.deck), d.side[0]!], long, true).slice(0, -1)], deck: d.deck, half: d.half, falls: d.falls, round: c.p("dash.round"), pieces: 2, bends: (c.arr("dash.half") as Vec2[]).map((p) => p[0]), lines, near: [near, apart],
      wells: [...cups.map((p) => ({ line: circle(p, cr + lip, n), floor: cf, lip, foot, narrows: less })), ...trays.map((line) => ({ line: k.offsetOutline(line, -tl), floor: tf, lip: tl, foot: tt, narrows: tn })), { line: field(wl, ww, bc / 4, 1).map(([x, y]): Vec2 => [sx + x, sy + y]), floor: wf, lip: tl / 4, foot: tl / 4, narrows: 0 }],
    });
    const [rr, ru] = c.arr("dash.ring") as Vec2, [mr, mu] = c.arr("dash.rim") as Vec2, rims = trays.map((l) => cord(k, on(dense(k.offsetOutline(l, -tl), long / 2), mu), mr, five, UP, true)), rings = cups.map((p) => cord(k, on(circle(p, cr + lip, n), ru), rr, five, UP, true));
    const [mi, mt, mh, mw, mp] = c.arr("dash.mat") as Five, mats = (c.arr("dash.trays") as Four[]).flatMap(([a, b, e, f]) => { const x = (a + e) / 2, y = (b + f) / 2, l = e - a - 2 * mi, w = f - b - 2 * mi, m = Math.floor((w - mw) / mp); return [k.translate(k.extrude(field(l, w, tr - mi, corner), mt, { bevelTop: mt / 3 }), [x, y, tf - mt / 5]), ...Array.from({ length: m + 1 }, (_, i) => k.translate(k.box(l - 2 * mi, mw, 2 * mh), [x, y + (i - m / 2) * mp, tf + mt - mt / 5 - mh]))]; });
    // three balls, each in its ring, tees beside them in their collars
    const white = balls.map(([x, y]) => k.translate(k.sphere(br, { segments: small + 4 }), [x, y, d.high(x, y) + bu])), tees = (c.arr("dash.tees") as Vec2[]).map(([x, y]) => k.translate(k.revolve(c.arr("dash.tee") as Vec2[], { segments: small - 4 }), [x, y, d.high(x, y)])), [t0, t1, th] = c.arr("dash.tee_foot") as Vec3, collars = (c.arr("dash.tees") as Vec2[]).map(([x, y]) => k.translate(k.cylinder(t0, 2 * th, { segments: small - 4, radiusTop: t1 }), [x, y, d.high(x, y) - th]));
    // the frame round the direction switch, and on it an arrow each way
    const deck = (m: Mesh, x: number, y: number, up = 0) => { const a = d.rises(x, y); return onSlope(k, m, [x - up * Math.sin(a), y, d.high(x, y) + up * Math.cos(a)], a); }, flat = (x: number, y: number, h: number): Vec3 => [x, y, h], switched = (m: Mesh) => onSlope(k, m, [sx, sy, sz], rise);
    const bezel = switched(frame(field(bx, by, bc, corner), field(ix, iy, bc / 4, corner), flat, -bz / 2, bz, { crease })), [ax, aw, al, sw, sl, st] = c.arr("direction.arrows") as Six, seats = balls.map(([x, y]) => deck(turned(k, c.arr("dash.ball_ring") as Vec2[], n), x, y));
    const arrow: Vec2[] = [[-(al + sl) / 2, -sw / 2], [(sl - al) / 2, -sw / 2], [(sl - al) / 2, -aw], [(al + sl) / 2, 0], [(sl - al) / 2, aw], [(sl - al) / 2, sw / 2], [-(al + sl) / 2, sw / 2]], arrows = [1, -1].map((g) => switched(k.translate(k.rotate(k.extrude(arrow, 2 * st), UP, g > 0 ? 0 : HALF), [g * ax, 0, bz - st])));
    // the gauge: its housing, a frame, the lit face, its bars and the line under them
    const [gx, gy, gz] = c.arr("gauge.at") as Vec3, [gd, gw, gh, gr] = c.arr("gauge.box") as Four, [fw, fh, fr, fb, fo, fl] = c.arr("gauge.face") as Six, [many, full, barw, step, h1, h0, bt] = c.arr("gauge.bars") as Seven, [lw, ly] = c.arr("gauge.scale") as Vec2;
    const facing = (m: Mesh) => k.translate(k.rotate(m, LEFT, c.p("gauge.lean")), [gx, gy, gz]), shown = (m: Mesh, right: number, up: number, out: number) => facing(k.translate(k.rotate(k.rotate(m, UP, -QUARTER), LEFT, -QUARTER), [-gd / 2 - out, -right, gh / 2 + up]));
    const rim = shown(frame(field(fw + 2 * fb, fh + 2 * fb, fr + fb, corner + 1), field(fw, fh, fr, corner + 1), flat, -fo, fo, { crease }), 0, 0, 0), glass = shown(k.extrude(field(fw, fh, fr, corner + 1), 2 * fl), 0, 0, -fl), first = -(many - 1) / 2 * step;
    const bars = [...Array.from({ length: many }, (_, i) => shown(k.box(barw, i < full ? h1 : h0, 2 * bt), first + i * step, (i < full ? h1 : h0) / 2 - h1 / 2 + lw * 2, fl - bt)), shown(k.box(many * step, lw, 2 * bt), 0, ly, fl - bt)];
    // the key, turned on
    const [kx, ky] = c.arr("key.at") as Vec2, [k0, k1, kh] = c.arr("key.ring") as Vec3, [stem, sh, bowl, boww, bowr, bowt] = c.arr("key.bow") as Six, lock = deck(turned(k, rounded([[k0, -kh], [k1, -kh], [k1, kh, k0 / 8], [k0, kh, k0 / 8]]), small + 4), kx, ky), core = deck(k.cylinder((3 * k0 + k1) / 4, (3 * kh) / 2, { segments: small }), kx, ky, -kh);
    const bow = deck(k.rotate(k.merge(k.cylinder(stem, sh + kh, { segments: small }), k.translate(k.rotate(k.extrude(field(bowl, boww, bowr, corner), bowt, { bevel: bowt / 4 }), LEFT, -QUARTER), [bowt / 2, 0, sh + bowl / 2])), UP, c.p("key.turned")), kx, ky);
    // the passenger's grab handle
    const [hr, hb, hf, ht] = c.arr("handle.size") as Four, path = c.arr("handle.path") as Vec3[], [ex, e0, e1] = c.arr("handle.feet") as Vec3, handle = [k.tubePath(bends(path, hb, 4), hr, { segments: small - 2, crease: 80 }), ...[e0, e1].map((h, i) => k.translate(k.rotate(k.cylinder(hf, 2 * ht, { segments: small + 4, bevel: ht / 2 }), LEFT, -QUARTER), [ex, path[3 * i]![1], h]))];
    // the steering column: its sleeve, the shaft down to its boot on the toe board, two plates and a clamp that hold it
    const lean = c.p("steering.lean"), wheel = c.arr("steering.at") as Vec3, down: Vec3 = [Math.sin(lean), 0, -Math.cos(lean)], rod = (m: Mesh, from = 0) => aim(k, m, add(wheel, mul(down, from)), down), [shaft, s0, s1] = c.arr("column.shaft") as Vec3, [cl, c0, c1] = c.arr("column.clamp") as Vec3, [px, pt] = c.arr("column.plates") as Vec2;
    const [x0, z0, x1, z1, mat] = c.arr("column.toe") as Five, slope = norm([x1 - x0, 0, z1 - z0]), out: Vec3 = [-slope[2], 0, slope[0]], toe = add([x0, wheel[1], z0], mul(out, mat)), way = dot(sub(toe, wheel), out) / dot(down, out), plates = [1, -1].map((g) => across(k, c.arr("column.bracket") as Vec2[], pt, wheel[1] + g * px, pt / 4));
    const column = [rod(k.revolve(c.arr("column.sleeve") as Vec2[], { segments: n, crease: 40 })), rod(k.cylinder(shaft, Math.min(s1, way) - s0 - shaft, { segments: n }), s0), aim(k, k.revolve(c.arr("column.boot") as Vec2[], { segments: small + 4 }), add(wheel, mul(down, way)), out), rod(k.cylinder(cl, c1 - c0, { segments: n, bevel: cl / 8 }), c0), ...plates];
    return [k.part("trim_dark", body, ...rims, facing(softBox(gd, gw, gh, gr, corner)), rim, core, ...collars, ...arrows, ...column), k.part("mat_dark", ...mats, ...handle), k.part("alloy", ...rings, ...seats, bezel, lock, bow), k.part("card_white", ...white, ...bars), k.part("marker_orange", ...tees), k.part("screen_glow", glass)];
  },

  C_direction_switch: (c) => {
    const { kit: k } = c, wide = c.p("direction.wide"), shape = rounded(c.arr("direction.rocker") as Corner[]), [from, to, gw, high, n] = c.arr("direction.grips") as Five;
    const grips = [1, -1].flatMap((g) => Array.from({ length: n }, (_, i) => k.translate(k.box(gw / 2, wide - 3 * gw, gw, { bevel: gw / 8 }), [g * mix(from, to, i / (n - 1)), 0, high - gw + (gw / 2) * (i / (n - 1)) + (i ? 0 : -gw / 8)])));
    return k.part("mat_dark", across(k, shape, wide, 0, gw / 3), ...grips);
  },

  C_steering_wheel: (c) => {
    const { kit: k } = c, [R, a, b] = c.arr("wheel.rim") as Vec3, [n, m] = c.arr("cabin.rim") as Vec2, [reach, thick, bead, share] = c.arr("wheel.grip") as Four;
    const rim = turned(k, Array.from({ length: m }, (_, i): Vec2 => [R + a * Math.cos((i / m) * TAU), b * Math.sin((i / m) * TAU)]), n, { crease: 80 });
    // a grip lies round the rim like a sleeve, corner over corner, so that the two never cross; at each end a bead
    const over = (q: number, d: number): Vec3[] => Array.from({ length: m }, (_, j) => { const i = Math.floor(q), at = (h: number): Vec3 => { const t = (h / n) * TAU, w = R + (a + d) * Math.cos((j / m) * TAU); return [w * Math.cos(t), w * Math.sin(t), (b + d) * Math.sin((j / m) * TAU)]; }; return add(mul(at(i), 1 - q + i), mul(at(i + 1), q - i)); });
    const half: Vec2[] = [[-reach, thick], [-reach + share / 5, bead], [-reach + (4 * share) / 5, bead], [-reach + share, thick]], sleeve = [...half, ...Array.from({ length: 2 * reach - 1 }, (_, i): Vec2 => [i + 1 - reach, thick]), ...half.slice().reverse().map(([q, d]): Vec2 => [-q, d])];
    const grips = [1, 3].map((g) => { const s = new Skin(), rings = sleeve.map(([q, d]) => s.loop(over((g * n) / 4 + q, d))), at = (q: number): Vec3 => mul(over((g * n) / 4 + q, 0).reduce((v, p) => add(v, p)), 1 / m); rings.slice(1).forEach((l, i) => s.strip(rings[i]!, l)); s.fan(rings[0]!, at(-reach)); s.fan(rings.at(-1)!, at(reach)); return s.solid(k, 50); });
    const spoke = k.loft((c.arr("wheel.spoke") as Four[]).map(([x, w, t, z]) => softRect(-w / 2, z - t / 2, w / 2, z + t / 2, t / 3, 1).map(([y, h]): Vec3 => [x, y, h])), { crease: c.p("cabin.crease") });
    return [k.part("trim_dark", rim, k.revolve(c.arr("wheel.hub") as Vec2[], { segments: c.p("cabin.turn") + 4, crease: 40 })), k.part("alloy", ...(c.arr("wheel.spokes") as number[]).map((q) => k.rotate(spoke, UP, q))), k.part("seat_tan", ...grips)];
  },
  C_scorecard_clip: (c) => {
    const { kit: k } = c, [x, long, wide, z, t, r, b] = c.arr("clip.board") as Seven, [fr, fz] = c.arr("clip.foot") as Vec2, [cx, cy, cl, cw, ct] = c.arr("clip.card") as Five, n = c.p("cabin.corner"), small = c.p("cabin.small"), face = z + t, on = (m: Mesh, a: number, y: number, h: number) => k.translate(m, [x + a, y, h]);
    const board = on(k.extrude(field(long, wide, r, n + 1), t, { bevel: b }), 0, 0, z), foot = k.translate(k.cylinder(fr, z - fz + t / 2, { segments: small }), [0, 0, fz]), card = on(k.extrude(field(cl, cw, r / 4, n), 2 * ct), cx, cy, face - ct), top = face + ct;
    const [r0, step, many] = c.arr("clip.rows") as Vec3, [lw, lh, from, band] = c.arr("clip.lines") as Four, columns = c.arr("clip.columns") as number[], end = r0 + (many - 1) * step, line = (l: number, w: number, a: number, y: number) => on(k.box(l, w, 2 * lh), cx + cl / 2 - a, cy + cw / 2 - y, top - lh), left = columns[0]!, right = columns.at(-1)!;
    const print = [line(band, right - left, from + band / 2, (left + right) / 2), ...Array.from({ length: many }, (_, i) => line(lw, right - left, r0 + i * step, (left + right) / 2)), ...columns.map((y) => line(end - r0 + lw, lw, (r0 + end) / 2, y))];
    const [sx, sw, sl, sh, sr] = c.arr("clip.spring") as Five, [vw, vt, vl, vh, vr] = c.arr("clip.lever") as Five, spring = on(plate(k, field(sl, sw, sr, n), sh, sr / 2, 1), sx, cy, face), lever = on(k.rotate(k.extrude(field(vl + sl, vw, vr, n + 1), vt, { bevel: vt / 4 }), LEFT, -Math.atan2(vh, vl + sl)), sx + vl / 2, cy, face + sh + vh / 2);
    const [py, p0, p1, pr, tip, ph] = c.arr("clip.pencil") as Six, laid = (m: Mesh, a: number, up = 0) => on(k.rotate(m, LEFT, QUARTER), a, py, face + ph + up), pencil = laid(k.cylinder(pr, p1 - p0, { segments: 6, crease: 40 }), p0), point = laid(k.cone(pr, tip, { segments: 6, crease: 80 }), p1), lead = laid(k.cone((3 * pr) / 7, (3 * tip) / 8, { segments: 6, crease: 80 }), p1 + (2 * tip) / 3);
    const [h0, h1, hr, hl] = c.arr("clip.holds") as Four, holds = [h0, h1].map((a) => laid(k.translate(k.extrude(k.circleOutline(hr, small - 4), hl, { bevel: hr / 6 }), [0, 0, -hl / 2]), a));
    return [k.part("trim_dark", board, foot, ...print, spring, lever, ...holds, lead), k.part("card_white", card, point), k.part("marker_orange", pencil)];
  },

  C_pedal_accelerator: (c) => pedal(c, c.arr("pedals.accelerator") as Five[]),
  C_pedal_brake: (c) => pedal(c, c.arr("pedals.brake") as Five[]),

  C_seat_cushion: (c) => {
    const { kit: k } = c, [hx, hz] = c.arr("seat.hinge") as Vec2, [x, z] = c.arr("seat.cushion_at") as Vec2, half = (c.arr("seat.across") as Vec2)[0], { padding, piping } = padded(c, "cushion"), both = (m: Mesh) => [half, -half].map((y) => k.translate(m, [x - hx, y, z - hz]));
    // the board under it, which sits inside the body's rim: ribs below, and two hinges in front
    const [x0, x1, wide, low, top, r] = c.arr("base.board") as Six, [rw, rh, n, m] = c.arr("base.ribs") as Four, [pin, long, aside, leaf, reach] = c.arr("base.hinge") as Five, mx = (x0 + x1) / 2 - hx, l = x1 - x0, at = (q: Mesh, a: number, y: number, h: number) => k.translate(q, [a, y, h - hz]);
    const ribs = [...Array.from({ length: n }, (_, i) => at(k.box(l - 4 * r, rw, 2 * rh), mx, (i / (n - 1) - 1 / 2) * 2 * (wide - 3 * r), low - rh)), ...Array.from({ length: m }, (_, i) => at(k.box(rw, 2 * wide - 4 * r, 2 * rh - rw / 6), mx + ((i + 1 / 2) / m - 1 / 2) * l, 0, low - rh + rw / 6))];
    const hinges = [aside, -aside].flatMap((y) => [k.translate(k.rotate(k.cylinder(pin, long, { segments: c.p("cabin.small"), bevel: pin / 6 }), AHEAD, -QUARTER), [0, y - long / 2, 0]), k.translate(k.box(reach, (4 * long) / 5, leaf, { bevel: leaf / 4 }), [-reach / 2 + pin / 2, y, z - hz - leaf / 2])]);
    return [k.part("seat_tan", ...both(padding)), k.part("seat_piping", ...piping.flatMap(both)), k.part("trim_dark", at(plate(k, field(l, 2 * wide, 4 * r, c.p("cabin.corner")), top - low, r, 2, true), mx, 0, low), ...ribs, ...hinges)];
  },
  C_seat: (c) => {
    const { kit: k } = c, [fx, fz] = c.arr("seat.back_foot") as Vec2, lean = c.p("seat.back_lean"), half = (c.arr("seat.across") as Vec2)[1], { padding, piping } = padded(c, "backrest", true), n = c.p("cabin.corner"), small = c.p("cabin.small");
    // what lies is set upright: its length up, its upper side ahead
    const stands = (m: Mesh) => k.translate(k.rotate(k.rotate(m, AHEAD, HALF), LEFT, -QUARTER - lean), [fx, 0, fz]), both = (m: Mesh) => [half, -half].map((y) => stands(k.translate(m, [0, y, 0])));
    const [long, , wide] = c.arr("backrest.size") as Vec3, plan = (c.arr("backrest.rounds") as Five)[4], [rim, thick, into, low, edge] = c.arr("backrest.shell") as Five, o = softRect(-rim, -wide / 2 - rim, long + rim, wide / 2 + rim, [low, plan + rim, plan + rim, low], n + 2), [r0, r1, rw, rh, pitch] = c.arr("backrest.ribs") as Five;
    const shell = k.translate(k.rotate(plate(k, o, thick + into, edge, 3), AHEAD, HALF), [0, 0, into]), ribs = [-1, 0, 1].map((i) => k.translate(k.box(r1 - r0, rw, 2 * rh, { bevel: rh / 2 }), [(r0 + r1) / 2, i * pitch, 0])).map((m) => k.translate(k.rotate(m, AHEAD, HALF), [0, 0, -thick + rh]));
    // clamps round the two bars between the rear posts, each with a web to the shell
    const [ri, ro, cl, web, ww] = c.arr("backrest.clamps") as Five, behind = (h: number) => fx - (h - fz) * Math.tan(lean) - thick / Math.cos(lean), clamps = (c.arr("backrest.rails") as Vec2[]).flatMap(([x, z]) => [half, -half].flatMap((y) => { const to = behind(z) + thick / 4, from = x + (ri + ro) / 2; return [k.translate(k.rotate(k.tube(ro, ri, cl, { segments: small }), AHEAD, QUARTER), [x, y + cl / 2, z]), k.translate(k.box(to - from, ww, web, { bevel: web / 5 }), [(from + to) / 2, y, z - web / 2])]; }));
    // the bent tubes at both sides with their foot plates, and the padded rests on them
    const [tr, bend] = c.arr("armrest.tube") as Vec2, tube = k.tubePath(bends(c.arr("armrest.path") as Vec3[], bend, 3), tr, { segments: small - 3, crease: 80 }), [ax, ay, az, al, ah, at, ar, aq, ad] = c.arr("armrest.foot") as [...Seven, number, number], foot = (m: Mesh) => k.translate(k.rotate(k.rotate(m, AHEAD, -QUARTER - deg(ad)), UP, -deg(aq)), [ax, ay, az]);
    const plates = [foot(plate(k, field(al, ah, ar, n), at, at / 4, 1))], [sr, sl] = c.arr("armrest.saddle") as Vec2, saddles = (c.arr("armrest.saddles") as Vec3[]).map(([x, y, z]) => k.translate(k.rotate(k.cylinder(sr, sl, { segments: small - 3, bevel: sr / 6 }), AHEAD, -QUARTER), [x, y - sl / 2, z]));
    const [px, py, pz, pl, pw, pt, pr, pq] = c.arr("armrest.pad") as [...Seven, number], [cr, share] = c.arr("armrest.piping") as Vec2, rest = (m: Mesh) => k.translate(k.rotate(m, LEFT, deg(pq)), [px, py, pz]), pad = rest(softBox(pl, pw, pt, pr, n)), welt = rest(cord(k, field(pl, pw, pr, n).map(([x, y]): Vec3 => [x, y, pt * share]), cr, c.p("cabin.cord"), UP, true));
    const sides = (m: Mesh) => [m, k.mirrorY(m)];
    return [k.part("seat_tan", ...both(padding), ...sides(pad)), k.part("seat_piping", ...piping.flatMap(both), ...sides(welt)), k.part("frame_dark", ...both(k.merge(shell, ...ribs)), ...clamps, ...[tube, ...plates, ...saddles].flatMap(sides))];
  },

  C_battery: (c) => {
    const { kit: k } = c, [x0, x1, y1, z0, z1, r] = c.arr("battery.case") as Six, mx = (x0 + x1) / 2, l = x1 - x0, w = 2 * y1, n = c.p("cabin.corner"), at = (m: Mesh, z: number) => k.translate(m, [mx, 0, z]), [over, l0, l1, lr] = c.arr("battery.lid") as Four, [inn, n0, n1] = c.arr("battery.neck") as Vec3;
    const [px, py, pl, pw, ph, pr] = c.arr("battery.panel") as Six, [rw, rh, r0, r1, many, few] = c.arr("battery.ribs") as Six, rib = (deep: number) => k.translate(k.box(rw, 2 * deep, r1 - r0), [0, 0, r0]), ends = [1, -1];
    const ribs = [...Array.from({ length: many }, (_, i) => ends.map((g) => k.translate(k.rotate(rib(rh), UP, QUARTER), [mx + (g * l) / 2, ((i + 1 / 2) / many - 1 / 2) * (w - 2 * r), 0]))), ...Array.from({ length: few }, (_, i) => ends.map((g) => k.translate(rib(rh), [mx + ((i + 1 / 2) / few - 1 / 2) * (l - 2 * r), g * y1, 0])))].flat();
    const box = at(k.extrude(field(l, w, r, n), z1 - z0, { bevel: r / 6 }), z0), neck = at(k.extrude(field(l - 2 * inn, w - 2 * inn, r - inn, n), n1 - n0), n0), lid = at(plate(k, field(l + 2 * over, w + 2 * over, r + over, n), l1 - l0, lr, 3), l0), panel = k.translate(plate(k, field(pl, pw, pr, n), 2 * ph, ph / 2, 1), [px, py, l1 - ph]);
    // the tray: a floor with an upright rim
    const [t0, t1, ty, tz, th, tt] = c.arr("battery.tray") as Six, flat = (x: number, y: number, z: number): Vec3 => [x, y, z], tl = t1 - t0, floor = k.translate(k.box(tl - tt, 2 * ty - tt, tt), [(t0 + t1) / 2, 0, tz]), rim = k.translate(frame(field(tl, 2 * ty, r, n), field(tl - 2 * tt, 2 * (ty - tt), r - tt, n), flat, tz, th), [(t0 + t1) / 2, 0, 0]);
    const [hl, ho, hr, hz, hb] = c.arr("battery.handle") as Five, handles = ends.map((g) => k.tubePath(bends([[mx - hl / 2, g * (y1 - hr), hz], [mx - hl / 2, g * (y1 + ho), hz], [mx + hl / 2, g * (y1 + ho), hz], [mx + hl / 2, g * (y1 - hr), hz]], hb, 3), hr, { segments: 6, crease: 80 }));
    const [ql, qw, qh, qr, sl, sw, sz] = c.arr("battery.post") as Seven, posts = (c.arr("battery.posts") as Vec2[]).map(([x, y]) => k.merge(k.translate(softBox(ql, qw, qh + qr, qr, n - 1), [x, y, l1 - qr]), k.translate(k.rotate(k.cylinder(sw / 3, sl, { segments: 10, bevel: sw / 9 }), AHEAD, QUARTER), [x, y, l1 + sz + sw / 6])));
    // plus on the first cover, minus on the second
    const [ma, mb, mt] = c.arr("battery.marks") as Vec3, plus: Vec2[] = [[ma, -mb], [ma, mb], [mb, mb], [mb, ma], [-mb, ma], [-mb, mb], [-ma, mb], [-ma, -mb], [-mb, -mb], [-mb, -ma], [mb, -ma], [mb, -mb]], marks = [plus, [[-mb, -ma], [mb, -ma], [mb, ma], [-mb, ma]] as Vec2[]].map((o, i) => { const [x, y] = (c.arr("battery.posts") as Vec2[])[i]!; return k.translate(k.extrude(o, 2 * mt), [x, y, l1 + qh - mt]); });
    // two straps over the lid and down into the tray, each with its buckle
    const [ow, ot, oy, bw, bl, bh] = c.arr("battery.strap") as Six, side = l / 2 + over, line = (by: number): Corner[] => [[-side - by, tz + tt, 0], [-side - by, l1 + by, lr + by], [side + by, l1 + by, lr + by], [side + by, tz + tt, 0]], outer = rounded(line(ot), false, 0), inner = rounded(line(-ot / 6), false, 0);
    const straps = ends.flatMap((g) => [k.translate(across(k, [...outer, ...inner.slice().reverse()], ow, g * oy), [mx, 0, 0]), k.translate(k.box(bw + bl, ow + bl / 2, 2 * bh - bh / 2, { bevel: bh / 5 }), [mx - l / 5, g * oy, l1 - bh / 2])]);
    return [k.part("battery_grey", box, lid, panel, ...ribs, ...marks), k.part("trim_dark", neck, floor, rim, ...handles, ...posts, ...straps)];
  },

  C_charging_socket: (c) => {
    const { kit: k } = c, n = c.p("cabin.turn"), small = c.p("cabin.small"), [ahead, down] = c.arr("charger.turned") as Vec2, set = (m: Mesh) => k.translate(k.rotate(k.rotate(m, AHEAD, -QUARTER - down), UP, -ahead), c.arr("charger.at") as Vec3), round = (key: string) => turned(k, c.arr(key) as Vec2[], n);
    // drawn lying: x ahead, y down, z out of the body; its round cap is shut, the hinge above, a tab for the finger below
    const [hy, hz, hr, hl, ha] = c.arr("charger.hinge") as Five, pin = k.translate(k.rotate(k.cylinder(hr, hl, { segments: small, bevel: hr / 5 }), LEFT, QUARTER), [-hl / 2, -hy, hz]), arm = k.translate(k.box(ha, 3 * hr, hr), [0, -hy + hr, hz - hr / 2]);
    const ears = [1, -1].map((g) => k.translate(k.box(hr, 3 * hr, hz, { bevel: hr / 6 }), [g * (hl / 2 - hr), -hy + hr / 2, hr / 4])), [ty, tz, tl, tw, tr, tt] = c.arr("charger.tab") as Six, tab = k.translate(k.extrude(field(tw, tl, tr, 3), tt, { bevel: tt / 4 }), [0, ty, tz]);
    return k.part("trim_dark", ...[round("charger.collar"), round("charger.cap"), pin, arm, ...ears, tab].map(set));
  },
};
