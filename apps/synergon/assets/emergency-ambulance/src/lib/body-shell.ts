// The body shell as closed solids of sheet with its openings: the shell proper, with wheel arches, side door, windscreen and cab windows, and the rear
// frame that the rear doors close. The shell is a grid of stations from the rear corner to the lower lip, each a line from the sill (or
// the edge of a wheel arch) up the side, round the corner, across and down again.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { lattice } from "../../../../generator/lattice.ts";
import { lerp, type Vec2, type Vec3 } from "../../../../generator/math.ts";
import { dense, drawnIn, softRect, type Surface } from "../../../../generator/panels.ts";
import { facing, polished, type Facing } from "./body-laid.ts";
import { eased, holeCorners, type BodySkin } from "./body-skin.ts";

type Has = Pick<Ctx, "p" | "arr">;

/** Without what is hidden (body.hidden), a solid laid on the body is only its outer face. */
export const outerFace = (c: Has): { face?: 1 } => (c.p("body.hidden") ? {} : { face: 1 });

interface Station { u: number; b: Vec2; /** How much of the rear face's lean it follows. */ w: number }
/** The shell; its rear edge from the left sill over the roof to the right one; how many rows of that go up the side and round the corner. */
export interface Shell { mesh: Mesh; rim: Facing[]; up: number; round: number }

/** The hole behind the cab windows of one side, x and z: its lower and its upper edge from the rear. */
export interface Hole { low: Vec2[]; high: Vec2[] }

export function bodyShell(c: Has, skin: BodySkin, screen: Vec2, hole: Hole): Shell {
  const sheet = c.p("body.sheet"), sill = c.p("body.sill"), [[R, hub], [Q, axis]] = c.arr("body.arch") as unknown as [Vec2, Vec2], [coarse, fine, nSide, nRound, nAcross] = c.arr("body.grid") as [number, number, number, number, number];
  const [dx0, dx1, dz0, dz1, dr] = c.arr("body.side_door") as [number, number, number, number, number], from = skin.rear + c.p("body.rear_corner"), steps = c.arr("body.arch_steps") as number[];
  const foot = (r: number, z: number) => Math.sqrt(r * r - (sill - z) ** 2), reach = foot(Q, axis), low = (x: number) => Math.abs(x) < reach ? Math.max(sill, axis + Math.sqrt(Math.max(0, Q * Q - x * x))) : sill, last = skin.axle - foot(R, hub);
  // along the straight part: the ends, the rear arch in even angles, the door with its rounded corners, then as dense as the roof bends
  const keep = [from, last, dx0, dx1, skin.point(screen[0]).p[0], ...(c.arr("body.corner_steps") as number[]).flatMap((q) => [dx0 + dr * q, dx1 - dr * q]), -reach, reach, ...steps.map((a) => Q * Math.cos(a)).filter((x) => Math.abs(x) < reach)], soft = skin.axle - c.p("body.dome_from");
  const xs = [...new Set(keep)].sort((a, b) => a - b).flatMap((x, i, all) => { const y = all[i + 1]; if (y === undefined) return [x]; const n = Math.max(1, Math.ceil((y - x) / (x >= soft - coarse ? fine : coarse) - 1e-6)); return Array.from({ length: n }, (_, k) => x + ((y - x) * k) / n); });
  const straight = (x: number): Station => { const w = Math.max(0, (x + reach) / (from + reach)), p = skin.point(skin.over(x)); return { u: skin.over(x + w * (skin.tail(p.p[1] - p.crown - p.corner) - skin.rear)), b: [x, low(x)], w }; }, stations = xs.map(straight);
  // in front of the arch's rear edge the lines fan out round the arch, so that they run level at the nose
  const u0 = stations.at(-1)!.u, dip = Math.asin((sill - hub) / R), angle = eased([[u0, Math.PI - dip], ...(c.arr("body.arch_fan") as number[][]).map(([k, a]) => [skin.mark(k!), (a! * Math.PI) / 180]), [skin.length, dip]]);
  const bend = c.p("body.foot_bend"), stops = [u0, ...screen, skin.mark(4) - bend, skin.mark(4) + bend, skin.length].sort((a, b) => a - b), us = stops.flatMap((u, i) => { const v = stops[i + 1]; if (v === undefined) return [u]; const n = Math.ceil((v - u) / fine); return Array.from({ length: n }, (_, k) => u + ((v - u) * k) / n); }).filter((u) => u > u0 + 1e-6);
  const fan = (u: number): Station => { const a = angle(u); return { u, b: [skin.axle + R * Math.cos(a), hub + R * Math.sin(a)], w: 0 }; }; stations.push(...us.map(fan));
  const side = (i: number) => { const { u, b, w } = stations[i]!, { p, n, corner, crown } = skin.point(u), m = corner + crown; return { b, w, s: [p[0] - n[0] * m - w * (skin.tail(p[1] - n[1] * m) - skin.rear), p[1] - n[1] * m] as Vec2 }; };
  // the cab windows' hole: its rear and front edge (x at a height), its lower and upper edge (z at an x); it reaches from the station nearest its rear edge to the one nearest its front edge, halfway up them
  const through = (p: Vec2, q: Vec2) => (z: number) => p[0] + ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]), rear = through(hole.low[0]!, hole.high[0]!), fore = through(hole.low.at(-1)!, hole.high.at(-1)!), [zr, zf] = [0, hole.low.length - 1].map((k) => (hole.low[k]![1] + hole.high[k]![1]) / 2) as Vec2;
  const crossing = (line: Vec2[]) => (x: number) => { const f = line.findIndex((p) => p[0] > x), k = f < 0 ? line.length - 1 : Math.max(1, f), [p, q] = [line[k - 1]!, line[k]!]; return p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]); }, lower = crossing(hole.low), upper = crossing(hole.high);
  const column = (i: number, z: number) => { const { b, s } = side(i); return lerp(b[0], s[0], (z - b[1]) / (s[1] - b[1])); }, nearest = (at: (z: number) => number, z: number) => stations.reduce((best, q, i) => Math.abs(column(i, z) - at(z)) < Math.abs(column(stations.indexOf(best), z) - at(z)) ? q : best).u, [ur, uf] = [nearest(rear, zr), nearest(fore, zf)];
  const opening = (i: number) => { const u = (stations[i]!.u + stations[i + 1]!.u) / 2, x = (stations[i]!.b[0] + stations[i + 1]!.b[0]) / 2; return [u > screen[0] && u < screen[1] && "glass", x > dx0 && x < dx1 && "door", u > ur && u < uf && "cab"].filter(Boolean).join(" "); };
  // the inside has half the facets: an even number of cells in every run between the edges of door, windscreen and cab windows
  for (let i = 0; i + 1 < stations.length; ) { let j = i; while (j + 1 < stations.length && opening(j) === opening(i)) j++; if ((j - i) % 2) { const size = (k: number) => stations[k + 1]!.u - stations[k]!.u, k = Array.from({ length: j - i }, (_, n) => i + n).reduce((a, b) => (size(b) > size(a) ? b : a)), [p, q] = [stations[k]!, stations[k + 1]!]; stations.splice(k + 1, 0, q.u <= u0 ? straight((p.b[0] + q.b[0]) / 2) : fan((p.u + q.u) / 2)); j++; } i = j; }
  const cab = stations.slice(0, -1).map((_, i) => opening(i).includes("cab")), holeFrom = cab.indexOf(true), holeTo = cab.lastIndexOf(true) + 1;
  /** Where a station meets the hole's lower or upper edge: at a corner for the two edges, else where its line crosses that edge. */
  const meets = (i: number, at: (x: number) => number, k: number) => { if (i === holeFrom || i === holeTo) return (k ? hole.high : hole.low)[i === holeFrom ? 0 : hole.low.length - 1]![1]; let z = at(column(i, zr)); for (let n = 0; n < 3; n++) z = at(column(i, z)); return z; };
  // rows up the side by their height over the straight sill; from the shoulder's lower to its upper edge they keep it wherever the line starts and ends, and two run along the door's edges, two along the cab windows'
  const top = side(0).s[1], [belt0, belt1] = c.arr("body.shoulder") as [number, number], [under, over] = c.arr("body.belt_rows") as [number, number], cells = c.p("body.belt_cells"), zs = [sill, dz0, ...Array.from({ length: cells + 1 }, (_, k) => lerp(belt0, belt1, k / cells)), dz1, top].flatMap((z, k, all) => { const v = all[k + 1]; if (v === undefined) return [z]; const n = Math.max(1, Math.round(((v - z) / (top - sill)) * nSide)); return Array.from({ length: n }, (_, q) => z + ((v - z) * q) / n); }), j0 = zs.indexOf(dz0), j1 = zs.indexOf(dz1), [hb, ht] = (c.arr("body.window_rows") as Vec2).map((n) => zs.indexOf(belt1) + n) as Vec2;
  const upTo = (i: number, j: number, spare: number) => {   // how far up the side a row is at a station
    const { b, s } = side(i), x = b[0], z = zs[j]!, e = Math.min(x - dx0, dx1 - x), cut = e < 0 ? 0 : e < dr ? dr - Math.sqrt(dr * dr - (dr - e) ** 2) : 0, low = Math.min(belt0, b[1] + (s[1] - b[1]) * under), high = Math.min(belt1, b[1] + (s[1] - b[1]) * over), door = e > -1e-6;
    const stops: Vec2[] = [[sill, b[1]], ...(door ? [[dz0, dz0 + cut - spare] as Vec2] : []), [belt0, low], [belt1, high], ...(i >= holeFrom && i <= holeTo ? [[zs[hb]!, meets(i, lower, 0)], [zs[ht]!, meets(i, upper, 1)]] as Vec2[] : []), ...(door ? [[dz1, dz1 - cut + spare] as Vec2] : []), [top, s[1]]], k = Math.max(1, stops.findIndex((q) => q[0] >= z - 1e-9)), [p, q] = [stops[k - 1]!, stops[k]!];
    return (p[1] + ((q[1] - p[1]) * (z - p[0])) / (q[0] - p[0]) - b[1]) / (s[1] - b[1]);
  };
  const nUp = zs.length - 1, half = nUp + nRound, rows = 2 * half + nAcross, edge = c.p("body.roof_edge"), left = skin.side(1), right = skin.side(-1);
  /** A point of the grid as a place on the skin. */
  const place = (i: number, j: number, spare = 0): [Surface, number, number] => {
    const over = j > half + nAcross, k = over ? rows - j : j, sign = over ? -1 : 1, { u } = stations[i]!;
    if (k < nUp) { const { b, s, w } = side(i), t = upTo(i, k, spare), z = lerp(b[1], s[1], t), upright = b[0] > dx0 - 1e-6 && b[0] < dx1 + 1e-6, along = k >= hb && k <= ht ? (i === holeFrom ? rear : i === holeTo ? fore : undefined) : undefined; return [over ? right : left, along ? along(z) : upright ? lerp(b[0] + (b[0] < dx0 + 1e-6 ? -spare : b[0] > dx1 - 1e-6 ? spare : 0), s[0], Math.max(0, (z - dz1) / (s[1] - dz1))) : lerp(b[0], s[0], t) + w * (skin.tail(z) - skin.rear), z]; }
    const { corner, flat } = skin.point(u), q = j - half, n = nAcross - 2; if (k <= half) return [skin.wrap, u, sign * (flat + (corner * Math.PI * (half - k)) / nRound / 2)];
    return [skin.wrap, u, q === 0 ? flat : q === nAcross ? -flat : (flat - edge) * (1 - (2 * (q - 1)) / n)];
  };
  const look = (i: number, j: number): Facing => { const [at, a, b] = place(i, j); return facing(at, a, b, 0, c.p("body.profile_ease")); }, net = stations.map((_, i) => Array.from({ length: rows + 1 }, (_, j) => look(i, j)));
  const open = (i: number, j: number) => { const kind = opening(i); return (kind.includes("glass") && j > half && j < half + nAcross - 1) || (kind.includes("door") && rows - 1 - j >= j0 && rows - 1 - j < j1) || (kind.includes("cab") && [j, rows - 1 - j].some((k) => k >= hb && k < ht)); };
  // the inside has half the rows up the sides and round the corners too: the others lie on the line between their neighbours, and the lattice leaves them out
  const within = (i: number, j: number): Vec3 => { const [at, a, b] = place(i, j, c.p("body.hole_spare")); return at(a, b, -sheet); }, b0 = zs.indexOf(belt0), b1 = zs.indexOf(belt1), held = Array.from({ length: half + 1 }, (_, k) => k).filter((k) => [0, j0, b0, b1, hb, ht, j1, nUp, half].includes(k) || (k > b1 && (k - (k > nUp ? nUp : b1)) % 2 === 0));
  const inner = (i: number, j: number): Vec3 => { const over = j > half + nAcross, k = over ? rows - j : j, n = held.findIndex((q) => q >= k); if (n < 0 || held[n] === k) return within(i, j); const [p, q] = [held[n - 1]!, held[n]!], [f, g] = [p, q].map((r) => within(i, over ? rows - r : r)); return f!.map((v, m) => lerp(v, g![m]!, (k - p) / (q - p))) as Vec3; };
  return { mesh: polished(lattice(stations.length - 1, rows, (i, j, s) => s ? net[i]![j]!.p : inner(i, j), { open, coarse: 2, ...outerFace(c) }), net.flat()), rim: net[0]!, up: nUp, round: nRound };
}

/** The rear frame: from the shell's edge round the corner to the hole of the rear doors, down its wall and in to the clear opening. */
export function rearFrame(c: Has, skin: BodySkin, shell: Shell): Mesh {
  const R = c.p("body.rear_corner"), deep = c.p("rear_doors.thickness"), thick = c.p("body.frame"), sheet = c.p("body.sheet"), b = c.p("body.frame_edge"), e = c.p("body.profile_ease"), [nFoot, turn] = c.arr("body.frame_grid") as Vec2, [half] = c.arr("body.hole_steps") as Vec2, fine = half / 2;
  // the shell's edge, its lowest rows cut finer for the hole's lower corners, then along the sill back to the left
  const cut = (a: Facing, q: Facing, n: number): Facing[] => Array.from({ length: n }, (_, k) => ({ p: a.p.map((v, i) => lerp(v, q.p[i]!, k / n)) as Vec3, n: a.n })), last = shell.rim.length - 1;
  const rim = [...shell.rim.slice(0, -1).flatMap((q, k) => cut(q, shell.rim[k + 1]!, k < 2 || k >= last - 2 ? fine : 1)), ...cut(shell.rim[last]!, shell.rim[0]!, nFoot).map((q, k) => k ? { ...q, p: [skin.tail(q.p[2]) + deep + thick, q.p[1], q.p[2]] as Vec3 } : q)], n = rim.length, up = shell.up - 2 + half, across = last - 2 * (shell.up + shell.round);
  // an outline with one point for each of the rim's: half width at the foot and at the top, lower and upper edge, corner
  const loop = (o: number[]): Vec2[] => {
    const [low, high] = holeCorners(c, o, [half, shell.round]), [a, b] = [low.at(-1)!, high[0]!], left = [...low, ...rim.slice(half + 1, up).map((q): Vec2 => { const t = Math.max(0, Math.min(1, (q.p[2] - a[1]) / (b[1] - a[1]))); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; }), ...high], top = high.at(-1)!, foot = low[0]!;
    return [...left, ...Array.from({ length: across - 1 }, (_, k): Vec2 => [top[0] * (1 - (2 * (k + 1)) / across), top[1]]), ...left.map((p): Vec2 => [-p[0], p[1]]).reverse(), ...Array.from({ length: nFoot - 1 }, (_, k): Vec2 => [foot[0] * ((2 * (k + 1)) / nFoot - 1), foot[1]])];
  };
  const hole = loop(c.arr("body.rear_opening")), clear = loop(c.arr("body.rear_clear")), eased = loop((c.arr("body.rear_opening") as number[]).map((v, i) => v + [b, b, -b, b, b][i]!)), bent = (y: number, z: number) => skin.back(y, z, 0)[0] - skin.tail(z);
  const outer = rim.map((q, i): Facing[] => {
    const [y, z] = [q.p[1], q.p[2]], to = eased[i]!, at = (t: number): Vec2 => [lerp(y, to[0], t), lerp(z, to[1], t)];
    // even angles round the corner, from the rim to the flat face, or to the hole's edge where that lies in the rounding
    const end = Math.acos(Math.min(1, 1 - bent(...to) / R)), round = Array.from({ length: turn }, (_, k) => { const goal = R * (1 - Math.cos(lerp(Math.PI / 2, end, (k + 1) / turn))) + e * e; let lo = 0, hi = 1; for (let m = 0; m < 30; m++) { const t = (lo + hi) / 2; if (bent(...at(t)) > goal) lo = t; else hi = t; } return facing(skin.back, ...at(hi), 0, e); });
    const wall = (o: Vec2, d: number): Facing => ({ p: skin.back(o[0], o[1], -d), n: [0, 0, 0] });
    return [q, ...round, facing(skin.back, to[0], to[1], 0, e), wall(hole[i]!, b), wall(hole[i]!, deep), wall(clear[i]!, deep)];
  }), m = outer[0]!.length;
  const inner = (i: number, j: number): Vec3 => { const { p, n: to } = rim[i]!, y = p[1] - to[1] * sheet, z = p[2] - to[2] * sheet, t = j / (m - 1), [cy, cz] = clear[i]!, at: Vec2 = [lerp(y, cy, t), lerp(z, cz, t)]; return j ? [skin.tail(at[1]) + deep + thick, ...at] : [p[0], y, z]; };
  return polished(lattice(n, m - 1, (i, j, s) => s ? outer[i]![j]!.p : inner(i, j), { wrap: true, ...outerFace(c) }), outer.flatMap((q) => q.slice(0, turn + 2)));
}

/** The frame of the side door: a stop round the hole behind the shut door, then in as far as the lining. */
export function sideFrame(c: Has, skin: BodySkin): Mesh {
  const [x0, x1, z0, z1, r] = c.arr("body.side_door") as [number, number, number, number, number], [stop, deep, over, gap, front, edge] = c.arr("body.side_frame") as [number, number, number, number, number, number], belt = (c.arr("layout.compartment") as number[])[2]!, inside = c.p("layout.lining");
  const [facets, step] = c.arr("body.side_frame_steps") as Vec2, hole = dense(softRect(x0, z0, x1, z1, r, facets), step), wide = drawnIn(hole, -over), floor = (c.arr("body.rear_clear") as number[])[2]!, clear = drawnIn(hole, stop).map(([x, z]): Vec2 => [x, z < floor + stop / 2 ? floor : z]), rows: [Vec2[], Vec2[], number][] = [[drawnIn(hole, -edge), hole, front], [wide, hole, deep], [wide, clear, deep], [wide, clear, 0]];
  return lattice(hole.length, rows.length - 1, (i, j, s) => { const [x, z] = rows[j]![s]![i]!, y = skin.half(x, z); return [x, -(j === rows.length - 1 ? Math.min(belt, y - inside) + gap : y - rows[j]![2] - (j === 2 && !s ? over : 0)), z]; }, { wrap: true });
}
