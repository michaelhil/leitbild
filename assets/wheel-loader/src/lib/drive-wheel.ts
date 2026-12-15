// A wheel, turned about Z with its outside up: the tyre as one closed skin whose tread is cut block by block, the rim with its bowl, bolts and hub.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh } from "../../../../generator/kit.ts";
import { Skin, TAU, around, polar, rounded, type Corner, type Loop } from "../../../../generator/skin.ts";
import type { Vec2, Vec3 } from "../../../../shared/math.ts";

/** Height of a line of [aside, radius] at a distance aside; the same on both sides. */
const along = (line: Vec2[]) => (v: number) => { const a = Math.abs(v), i = Math.max(1, line.findIndex((p) => p[0] >= a)), j = line.at(-1)![0] < a ? line.length - 1 : i, [p, q] = [line[j - 1]!, line[j]!]; return p[1] + (q[1] - p[1]) * (a - p[0]) / (q[0] - p[0]); };
/** A flat outline divided into triangles, long thin ones exchanged for better ones where two of them allow it. */
function divided(c: Ctx, o: Vec2[]): [number, number, number][] {
  const flat = c.kit.earclip(o), T = Array.from({ length: flat.length / 3 }, (_, i) => flat.slice(3 * i, 3 * i + 3) as [number, number, number]), turn = (a: number, b: number, d: number) => (o[b]![0] - o[a]![0]) * (o[d]![1] - o[a]![1]) - (o[b]![1] - o[a]![1]) * (o[d]![0] - o[a]![0]), far = (a: number, b: number) => Math.hypot(o[a]![0] - o[b]![0], o[a]![1] - o[b]![1]);
  for (let again = true, round = 0; again && round < T.length; round++) {
    again = false;
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) for (let e = 0; e < 3; e++) {
      const [a, b, p] = [T[i]![e]!, T[i]![(e + 1) % 3]!, T[i]![(e + 2) % 3]!], k = T[j]!.indexOf(b); if (k < 0 || T[j]![(k + 1) % 3] !== a) continue;
      const q = T[j]![(k + 2) % 3]!, way = Math.sign(turn(a, b, p)); if (far(p, q) >= far(a, b) - 1e-9 || turn(p, q, b) * way <= 1e-9 || turn(q, p, a) * way <= 1e-9) continue;
      T[i] = [p, a, q]; T[j] = [q, b, p]; again = true; break;
    }
  }
  return T;
}

/** The tyre. Its tread is the same when it is turned round, so that one tyre serves all four wheels. */
export function tyre(c: Ctx): Mesh {
  const s = new Skin(), n = c.p("tread.blocks"), crown = along(c.arr("tread.crown") as Vec2[]), floor = along(c.arr("tread.floor") as Vec2[]), R = (c.arr("tread.crown") as Vec2[])[0]![1], step = TAU / n, draft = c.p("tread.draft");
  const half = c.arr("tread.middle_block") as Corner[], middle = rounded([...half, ...half.map(([v, a, r]): Corner => [-v, -a, r])], true, 1), shoulder = rounded(c.arr("tread.shoulder_block") as Corner[], true, 1), wide = (o: Vec2[]) => c.kit.offsetOutline(o, -draft), side = c.arr("tyre.side") as Vec2[], liner = c.arr("tyre.inside") as Vec2[];
  const edge = Math.max(...shoulder.map((p) => p[0])), first = shoulder.findIndex((p) => p[0] === edge), outer = [first, (first + 1) % shoulder.length];   // the two corners on the outer edge, then inward round the block
  const round = shoulder.map((_, i) => shoulder[(outer[1]! + i) % shoulder.length]!), sunk = wide(round), low = c.arr("tread.floor") as Vec2[], rim = low.at(-1)![0];
  sunk[0] = [rim, sunk[0]![1]]; sunk[sunk.length - 1] = [rim, sunk.at(-1)![1]];
  const at = (k: number, way: number, level: (v: number) => number) => ([v, a]: Vec2) => s.add(polar(level(v), k * step + (way * a) / R, way * v)), known = new Map<string, [number, number, number][]>(), face = (name: string, o: Vec2[], L: Loop) => { if (!known.has(name)) known.set(name, divided(c, o)); for (const t of known.get(name)!) s.tri(L[t[0]]!, L[t[1]]!, L[t[2]]!); };   // every block is like the first
  const cells = Array.from({ length: n }, (_, k) => {
    const top = middle.map(at(k, 1, crown)), foot = wide(middle).map(at(k, 1, floor)); face("middle", middle, top); s.strip(top, foot);
    const sides = [1, -1].map((way) => {
      const t = round.map(at(k, way, crown)), f = sunk.map(at(k, way, floor)), end = [round.at(-1)!, round[0]!].map(([, a], i) => s.add(polar(side[0]![0], k * step + (way * (a + (i ? 1 : -1) * draft)) / R, way * side[0]![1])));
      face("shoulder", round, t); s.strip(t, f, true); s.quad(t.at(-1)!, t[0]!, end[1]!, end[0]!); s.tri(t[0]!, f[0]!, end[1]!); s.tri(t.at(-1)!, f.at(-1)!, end[0]!); return { f, end };
    });
    return { foot, sides };
  });
  // the floor between one row of blocks and the next: one outline round everything that stands on it
  const m = middle.length / 2, plan = wide(middle), moved = (o: Vec2[], way: number, back: number) => o.map(([v, a]): Vec2 => [way * v, way * a - back * step * R]);
  cells.forEach((now, k) => {
    const was = cells[(k + n - 1) % n]!, [r, l] = now.sides, [r0, l0] = was.sides, o = [...moved(sunk.slice(0, 2), -1, 0), ...plan.slice(0, m + 1), ...moved(sunk.slice(1), 1, 0), ...moved(sunk.slice(0, 2), 1, 1), ...moved([...plan.slice(m), plan[0]!], 1, 1), ...moved(sunk.slice(1), -1, 1)];
    face("floor", o, [l!.f[0]!, l!.f[1]!, ...now.foot.slice(0, m + 1), ...r!.f.slice(1), r0!.f[0]!, r0!.f[1]!, ...was.foot.slice(m), was.foot[0]!, ...l0!.f.slice(1)]);
    s.quad(r!.f.at(-1)!, r0!.f[0]!, r0!.end[1]!, r!.end[0]!); s.quad(l!.f[0]!, l0!.f.at(-1)!, l0!.end[0]!, l!.end[1]!);
  });
  // the side walls: as many corners as the blocks have where they stand on it, fewer toward the rim and inside
  const corners = c.arr("tyre.side_corners") as number[], ends = [1, -1].map((way, i) => {
    let last: Loop = cells.flatMap((x) => way > 0 ? x.sides[i]!.end : x.sides[i]!.end.slice().reverse()); const all = last;
    const on = (next: Loop) => { if (next.length === last.length) s.strip(last, next); else s.zip(next, last); last = next; };
    side.slice(1).forEach(([r, v], j) => on(corners[j] ? s.circle(r!, way * v!, corners[j]!) : s.loop(all.map((q) => { const p = s.pts[q]!; return polar(r!, Math.atan2(p[1], p[0]), way * v!); }))));
    liner.forEach(([r, v]) => on(s.circle(r!, way * v!, corners.at(-1)!)));
    return last;
  });
  s.strip(ends[0]!, ends[1]!);
  return s.solid(c.kit, c.p("tyre.crease") * 360 / TAU);
}

/** A round-headed bolt standing on a height, at the angle 0; its sides shade round. */
const stud = (c: Ctx, [pitch, z, r, h, flat, n]: number[]): Mesh => { const ring = (q: number, at: number) => Array.from({ length: n! }, (_, i) => polar(q, (i / n!) * TAU, at)); return c.kit.translate(c.kit.loft([ring(r!, 0), ring(flat!, h!)], { crease: c.p("rim.crease") * 360 / TAU }), [pitch!, 0, z!]); };
/** A piece of a ring with a square section: from one angle to another. */
function piece(c: Ctx, [r0, r1, z0, z1]: number[], from: number, to: number, steps: number): Mesh {
  const ring = (a: number): Vec3[] => [polar(r0!, a, z0!), polar(r1!, a, z0!), polar(r1!, a, z1!), polar(r0!, a, z1!)]; return c.kit.loft(Array.from({ length: steps + 1 }, (_, i) => ring(from + (to - from) * i / steps)), { crease: c.p("tyre.crease") * 360 / TAU });
}
/** A turned part whose rings have a number of corners each: many where the edge is seen, few where nobody looks. */
function ringed(c: Ctx, profile: Vec2[], corners: number[], crease: number): Mesh {
  const s = new Skin(), n = profile.length, L = profile.map(([r, z], i) => (r < 1e-9 ? null : s.circle(r, z, corners[i]!)));
  profile.forEach(([, z], i) => { const j = (i + 1) % n, a = L[i], b = L[j]; if (a && b) { if (a.length === b.length) s.strip(a, b); else s.zip(a, b); } else if (b) s.fan(b, [0, 0, z]); else if (a) s.fan(a, [0, 0, profile[j]![1]]); });
  return s.solid(c.kit, crease);
}
/** The rim of a front or a rear wheel with what is seen in its bowl. */
export function rim(c: Ctx, front: boolean, way: number): Mesh[] {
  const k = c.kit, lay = (key: string) => c.arr(key) as Vec2[], [bolts, claw] = c.arr("rim.faces") as Vec2, from = front ? "hub_front" : "hub_rear", lugs = c.arr("hub_front.claws") as number[], [w, gap] = c.arr("hub_front.claw_turn") as Vec2, nuts = c.arr("hub_rear.bosses") as number[], count = c.p("hub_rear.boss_count");
  const valve = c.arr("rim.valve") as Vec3[], [vr, apart] = c.arr("rim.valve_size") as Vec2, stem = (a: number) => k.rotate(k.tubePath(valve, vr, { segments: 5 }), [0, 0, 1], -way * c.p("rim.valve_at") + a);
  return [ringed(c, lay("rim.profile"), c.arr("rim.corners") as number[], c.p("rim.edge") * 360 / TAU), around(k, stud(c, [...c.arr("rim.bolt") as number[], bolts]), c.p("rim.bolt_count")), ringed(c, lay(`${from}.profile`), c.arr(`${from}.corners`) as number[], c.p("tyre.crease") * 360 / TAU), stem(0), stem(apart / valve[0]![0]!),
    ...(front ? [0, 1, 2].map((i) => piece(c, lugs, gap / 2 + i * TAU / 3, gap / 2 + i * TAU / 3 + w, claw)) : [around(k, stud(c, [...nuts, bolts]), count)])];
}
