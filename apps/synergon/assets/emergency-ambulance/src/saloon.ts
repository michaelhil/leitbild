// The patient compartment: lining, floor, partition, cabinets, seats.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { lattice } from "../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { frame, softRect } from "../../../generator/panels.ts";
import { Skin } from "../../../generator/skin.ts";
import { cabinets } from "./lib/saloon-cabinets.ts";
import { block, board, bothSides, tube, type Span } from "./lib/saloon-joinery.ts";
import { room } from "./lib/saloon-room.ts";
import { seat } from "./lib/saloon-seat.ts";

/** Wall and ceiling as one closed sheet with openings for the wheel housings and the side door. */
function sheet(c: Ctx) {
  const r = room(c), t = c.p("lining.thickness"), gap = c.p("lining.door_gap"), [hx, , hz] = r.housing, [door0, , , high, round0] = c.arr("body.side_door") as [number, number, number, number, number], door = door0 - gap, round = round0 + gap, top = high + gap;
  const start = (c.arr("layout.compartment") as number[])[0]!, xs = [...new Set([start, -hx, hx, door, ...(c.arr("lining.door_steps") as number[]).map((s) => door + s * round), r.front, ...(c.arr("lining.stations") as number[])])].sort((a, b) => a - b), low = [r.floor, hz, ...(c.arr("lining.rows") as number[])];
  const rise = (x: number) => { const e = x - door; return top - (e >= round ? 0 : round - Math.sqrt(round ** 2 - (round - Math.max(0, e)) ** 2)); };
  const lines = xs.map((x) => r.section(x, [...low, rise(x)])), n = lines[0]!.length, rows = 2 * n - 2, last = low.length;
  const at = (i: number, j: number, s: 0 | 1): Vec3 => {
    const right = j >= n, k = right ? rows - j : j, line = lines[i]!, p = line[k]!, a = line[Math.max(0, k - 1)]!, b = line[Math.min(n - 1, k + 1)]!, l = Math.hypot(b[1] - a[1], b[2] - a[2]), out: Vec2 = k === n - 1 ? [0, 1] : [(b[2] - a[2]) / l, (a[1] - b[1]) / l];
    return [p[0], (right ? -1 : 1) * (p[1] + (s ? t * out[0] : 0)), p[2] + (s ? t * out[1] : 0)];
  };
  return lattice(xs.length - 1, rows, at, { open: (i, j) => { const x = (xs[i]! + xs[i + 1]!) / 2, k = j >= n - 1 ? rows - 1 - j : j; return (Math.abs(x) < hx && k < 1) || (x > door && j >= n - 1 && k < last); } });
}

export const components: GroupModule["components"] = {
  C_lining(c) {
    const k = c.kit, r = room(c), [y, w, d, x0, x1, b] = c.arr("lining.lights") as [number, number, number, number, number, number], [ry, rz, rr, a0, a1, bend] = c.arr("lining.rail") as [number, number, number, number, number, number], z = r.ceiling(x0, y);
    const lights = bothSides(board("z", softRect(x0, y - w / 2, x1, y + w / 2, w / 2, 4), [z - d, z])), frames = bothSides(board("z", softRect(x0 - b, y - w / 2 - b, x1 + b, y + w / 2 + b, w / 2 + b, 4), [z - d / 2, z]));
    const up = r.ceiling(a0, ry), rail = [tube([[a0, ry, up], [a0, ry, rz + bend], [a0 + bend, ry, rz], [a1 - bend, ry, rz], [a1, ry, rz + bend], [a1, ry, up]], rr, 10), ...(c.arr("lining.rail_posts") as number[]).map((x) => tube([[x, ry, rz], [x, ry, up]], rr / 2, 8))];
    const [gx, g0, g1, off, gr] = c.arr("lining.handle") as [number, number, number, number, number], handle = tube([[gx, -r.wall(gx, g0), g0], [gx, off - r.wall(gx, g0), g0 + gr], [gx, off - r.wall(gx, g1), g1 - gr], [gx, -r.wall(gx, g1), g1]], gr, 8);
    const [hr, hw, hd, hu, hp] = c.arr("lining.hook") as [number, number, number, number, number], hooks = (c.arr("lining.hooks") as Vec2[]).flatMap(([x, hy]) => { const t0 = r.ceiling(x, hy); return [k.place(k.cylinder(hp, hr, { segments: 16 }), [x, hy, t0 - hr]), tube([[x, hy - hw, t0], [x, hy - hw, t0 - hd], [x + hu, hy - hw, t0 - hd - hu], [x + 2 * hu, hy - hw, t0 - hd], [x + 2 * hu, hy + hw, t0 - hd], [x + hu, hy + hw, t0 - hd - hu], [x, hy + hw, t0 - hd], [x, hy + hw, t0]], hr, 6)]; });
    const flat = c.arr("lining.vent") as number[], cut = Array.from({ length: flat.length / 2 }, (_, i): Vec2 => [flat[2 * i]!, -flat[2 * i + 1]!]), vents = (c.arr("lining.vents") as Vec2[]).map(([x, vy]) => k.place(k.revolve([...cut, [0, 0]], { segments: 16 }), [x, vy, r.ceiling(x, vy)]));
    return [k.part("lining_white", sheet(c), ...frames, ...vents), k.part("light_strip", ...lights), k.part("alloy", ...rail, handle, ...hooks)];
  },
  C_floor(c) {
    const k = c.kit, r = room(c), [hx, hy] = r.housing, under = c.p("floor.under"), [sill, edge, side, ribs, groove] = c.arr("floor.sill") as [number, number, number, number, number], [door0, door1] = c.arr("body.side_door") as [number, number], d0 = door0 + side, d1 = door1 - side, x0 = r.rear(r.floor), half = r.wall(x0, r.floor);
    const left: Vec2[] = [[r.front, half], [hx, half], [hx, hy], [-hx, hy], [-hx, half], [x0 + edge, half]], right: Vec2[] = [[x0 + edge, -half], [-hx, -half], [-hx, -hy], [hx, -hy], [hx, -half], [d0, -half], [d0, edge - sill], [d1, edge - sill], [d1, -half], [r.front, -half]];
    /** A rubber edge to step on, ribbed along: its section from a to a + edge. */
    const ribbed = (a: number): Vec2[] => [[a + edge, under], ...Array.from({ length: 4 * ribs }, (_, i): Vec2 => [a + edge * (1 - i / (4 * ribs - 1)), r.floor - (i % 4 === 1 || i % 4 === 2 ? groove : 0)]), [a, under]];
    // the covering turns up at the wall and at the wheel housing
    const [up, round, thin] = c.arr("floor.cove") as Vec3, hollow = [[0, 0], [round, 0], ...[1, 2].map((i) => { const a = (i * Math.PI) / 6; return [round - (round - thin) * Math.sin(a), round - round * Math.cos(a)]; }), [thin, round], [thin, up], [0, up]] as Vec2[], locker = (c.arr("layout.right_sections") as Span[])[0]!;
    const wall = (x: Span, y: number) => board("x", hollow.map(([a, b]): Vec2 => [a - y, r.floor + b]), x), coves = [wall([locker[1], hx], hy), wall([hx, door0 - c.p("lining.door_gap")], half)];
    return [k.part("floor_grey", board("z", [...left, ...right], [under, r.floor]), ...coves, board("y", ribbed(x0), [-half, half]), board("x", ribbed(-sill), [d0, d1]))];
  },
  C_partition(c) {
    const k = c.kit, x = c.arr("layout.partition") as Span, r = room(c), side = r.section(r.front, [c.p("floor.under"), ...(c.arr("lining.rows") as number[])]).map(([, y, z]): Vec2 => [y, z]), outline = [...side, ...side.slice(0, -1).reverse().map(([y, z]): Vec2 => [-y, z])];
    const [w, h, wy, wz] = c.arr("partition.window") as [number, number, number, number], [fw, fh, step, bar] = c.arr("partition.edge") as [number, number, number, number], hole = (g: number, y0 = wy - w / 2, y1 = wy + w / 2) => softRect(y0 - g, wz - h / 2 - g, y1 + g, wz + h / 2 + g, fw, 3), both = (out: number): Span => [x[0] - out, x[1] + out];
    // a small window whose one pane slides behind the other; the same on the side of the cab
    const joint = frame(hole(fw + step), hole(fw), (y, z, d) => [d, y, z], ...both(step)), rail = both(fh + step).map((e, i) => board("x", softRect(wy - w / 2, wz - h / 2 - bar / 2, wy + w / 2, wz - h / 2, 0), i ? [x[1], e] : [e, x[0]]));
    const ring = frame(hole(fw), hole(0), (y, z, d) => [d, y, z], ...both(fh)), post = board("x", softRect(wy - bar / 2, wz - h / 2, wy + bar / 2, wz + h / 2, 0), both(3 * step)), pull = board("x", softRect(wy - w / 2 + bar, wz - h / 6, wy - w / 2 + 2 * bar, wz + h / 6, bar / 3, 2), both(fh));
    // two clear panes in the middle of the wall, a pane's thickness apart; their edges run into the frame, and they overlap behind the bar
    const mid = (x[0] + x[1]) / 2, pane = (y0: number, y1: number, d: number) => board("x", softRect(y0, wz - h / 2 - fw / 2, y1, wz + h / 2 + fw / 2, fw / 2, 3), [mid + d - step / 2, mid + d + step / 2]);
    const panes = [pane(wy - w / 2 - fw / 2, wy + bar, -step), pane(wy - bar, wy + w / 2 + fw / 2, step)];
    // the wall itself with the opening cut through it, its edge hidden in the frame
    const s = new Skin(), at = (o: Vec2[], d: number) => s.loop(o.map(([y, z]): Vec3 => [d, y, z])), turn = (p: Vec3) => Math.atan2(p[2] - wz, p[1] - wy), [y0, z0, y1, z1] = [wy - w / 2 - fw / 2, wz - h / 2 - fw / 2, wy + w / 2 + fw / 2, wz + h / 2 + fw / 2];
    const cut: Vec2[] = [[y0, z0], [y1, z0], [y1, z1], [y0, z1]], o0 = at(outline, x[0]), o1 = at(outline, x[1]), h0 = at(cut, x[0]), h1 = at(cut, x[1]); s.strip(o0, o1); s.zip(h0, o0, turn); s.zip(h1, o1, turn); s.strip(h0, h1);
    return [k.part("lining_white", s.solid(k), ring, post, pull, ...rail), k.part("glass_dark", joint), k.part("glass_clear", ...panes)];
  },
  C_cabinets: cabinets,
  C_attendant_seat_head(c) { const k = c.kit, s = seat(c, 0), turn = (m: typeof s.pads[number]) => k.rotate(m, [0, 0, 1], Math.PI); return [k.part("seat_blue", ...s.pads.map(turn)), k.part("trim_dark", ...s.frame.map(turn))]; },
  C_attendant_seat_side(c) { const k = c.kit, s = seat(c, c.p("seat.side_foot")); return [k.part("seat_blue", ...s.pads), k.part("trim_dark", ...s.frame)]; },
};
