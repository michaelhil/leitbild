// What stands round the heater: the pipe to the steam generators, the steam valve, the water in the channel and at the bottom of the shell, two arrows and two pieces of floor.
// Nothing here is a part of the heater. Sizes: params/around.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, bends, pipe as hollow } from "../../../generator/skin.ts";
import { web } from "../../../generator/lattice.ts";
import { along, arc, lathe, look, slab } from "./lib/shapes.ts";

/** The line of the pipe, cut into so many pieces of the same length. */
function pieces(c: Ctx): Vec3[][] {
  const { g, axis } = look(c), [z, back, r, end] = c.arr("pipe.path") as number[], [x, , , , up] = c.arr("channel.feed") as number[], n = c.p("pipe.pieces");
  const line = bends([[x!, 0, axis + up! + g], [x!, 0, z!], [x!, back!, z!], [end!, back!, z!]], r!), far = (a: Vec3, b: Vec3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), whole = line.slice(1).reduce((s, p, i) => s + far(line[i]!, p), 0), out: Vec3[][] = [[line[0]!]]; let gone = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!, b = line[i]!, d = far(a, b);
    for (let next = out.length * whole / n; out.length < n && next < gone + d; next = out.length * whole / n) { const t = (next - gone) / d, p = a.map((v, q) => v + (b[q]! - v) * t) as Vec3; out.at(-1)!.push(p); out.push([p]); }
    gone += d; if (far(out.at(-1)!.at(-1)!, b) > g) out.at(-1)!.push(b);
  }
  return out;
}

export const components: GroupModule["components"] = {
  /** Ten pieces, each a colour of its own in the run. */
  C_pipe(c) { const { k, hand } = look(c), [ro, ri] = c.arr("pipe.size") as Vec2; return pieces(c).map((line, i) => k.part(`pipe_${i + 1}`, hollow(k, line, ro, ri, hand / 2))); },
  C_steam_valve(c) {
    const { k, g, e, axis, hand, small } = look(c), [r0, r1, low, high, shoulder, top, neck] = c.arr("steam_valve.body") as number[], [bore, room, under, seat, floor, roof, hole] = c.arr("steam_valve.room") as number[], [po, pi, z, end] = c.arr("steam_valve.pipe") as number[], [x, wide, , , up] = c.arr("shell.steam") as number[], foot = axis + up! + g;
    return [k.part("valve_steel", k.translate(lathe(k, [[hole!, roof!], [room!, roof!], [room!, floor!], [bore!, floor!], [bore!, seat!], [wide!, under!], [wide!, foot], [r0!, foot], [r0!, low!], [r1!, high!], [r1!, shoulder!], [neck!, top!, e], [hole!, top!]], hand), [x!, 0, 0])), k.part("steam_steel", hollow(k, [[x!, r1! + e, z!], [x!, end!, z!]], po!, pi!, small * 2))];
  },
  /** Drawn shut; the joint lifts it. */
  C_steam_valve_plug(c) {
    const { k, g, e, hand, small } = look(c), [r, t, stem, end] = c.arr("steam_valve.plug") as number[], [hr, ht] = c.arr("steam_valve.head") as Vec2, floor = (c.arr("steam_valve.room") as number[])[4]! + g, [x] = c.arr("shell.steam") as number[];
    return k.part("mark_orange", k.translate(lathe(k, [[0, floor], [r!, floor, e], [r!, floor + t!, e], [stem!, floor + t!], [stem!, end!], [hr, end!, e], [hr, end! + ht, e], [0, end! + ht]], hand + small), [x!, 0, 0]));
  },
  C_water_in(c) {
    const [from, to] = c.arr("water.sheet") as Vec2, gap = c.p("water.gap"), { k, axis } = look(c), r = c.p("body.across") / 2 - c.p("channel.wall") - gap, [x0, t] = c.arr("wall.flat") as Vec2, [x1] = c.arr("plate.from_to") as Vec2, [x, bore, , , end] = c.arr("channel.feed") as number[], b = bore! - gap;
    const shape: Vec2[] = [[x0 + t + gap, -t / 2 - gap], [x0 + t + gap, -r], [x! - b, -r], [x! - b, -end!], [x! + b, -end!], [x! + b, -r], [x1 - gap, -r], [x1 - gap, -t / 2 - gap]];
    return k.part("water_in", k.translate(web(shape, to - from), [0, (from + to) / 2, axis]));
  },
  C_water_out(c) {
    const [from, to] = c.arr("water.sheet") as Vec2, gap = c.p("water.gap"), { k, axis, small } = look(c), full = c.p("body.across") / 2 - c.p("channel.wall") - gap, back = c.p("water.back"), r = Math.sqrt(full * full - (back + to) ** 2), [x0, t] = c.arr("wall.flat") as Vec2, [ball, x1] = c.arr("channel.from_to") as Vec2, [face, , ni] = c.arr("channel.neck") as Vec3, neck = Math.sqrt((ni - gap) ** 2 - (back + to) ** 2), [x, bore, , , end] = c.arr("channel.feed") as number[], b = bore! - gap;
    const [, , thick] = c.arr("wall.cover") as Vec3, high = (c.arr("wall.bolts") as number[])[3]!, left = x0 - thick - high - gap, a = Math.acos(neck / r), round = (s: 1 | -1): Vec2[] => arc(r, 0, a, small).map(([y, z]): Vec2 => [ball - z, s * y]);
    const shape: Vec2[] = [[x1 - gap, t / 2 + gap], [x0 + gap, t / 2 + gap], [x0 + gap, r], [x! - b, r], [x! - b, end!], [x! + b, end!], [x! + b, r], [x1 - gap, r]], room: Vec2[] = [[left, -r], ...round(-1), [face, -neck], [face, neck], ...round(1).reverse(), [left, r]];
    // before the wall it lies further back, so that the small door comes out in front of it
    return k.part("water_out", k.translate(web(shape, to - from), [0, (from + to) / 2, axis]), k.translate(web(room, to - from), [0, back + (to - from) / 2, axis]));
  },
  /** The condensed steam, behind the cut. */
  C_drain_water(c) {
    const { k, axis, small, g } = look(c), [r, level, y] = c.arr("water.level") as Vec3, [x0, x1] = c.arr("shell.from_to") as Vec2, half = Math.sqrt(r * r - level * level), a = Math.asin(y / r), b = Math.asin(half / r);
    return k.part("water_drain", along(k, [[y, -level], ...Array.from({ length: small + 1 }, (_, i): Vec2 => { const q = a + (b - a) * i / small; return [r * Math.sin(q), -r * Math.cos(q)]; })], x0 + g * 2, x1, axis));
  },
  C_arrows(c) {
    const { k, hand } = look(c), [r, long, x] = c.arr("arrows.out") as Vec3, [z, back] = c.arr("pipe.path") as Vec2, [ir, il, iz] = c.arr("arrows.in") as Vec3, [fx] = c.arr("channel.feed") as number[], cone = (q: number, l: number) => k.cylinder(q, l, { segments: hand, radiusTop: q / hand });
    return k.part("ink", k.translate(k.rotate(cone(r, long), [0, 1, 0], TAU / 4), [x, back, z]), k.translate(cone(ir, il), [fx!, 0, iz]));
  },
  C_ground(c) { const { k, g, soft } = look(c), [wide, long, t] = c.arr("ground.size") as Vec3; return k.part("concrete", ...(c.arr("saddle.at") as Vec2).map((x) => slab(k, [x - long / 2, -wide / 2, -t - g], [x + long / 2, wide / 2, -g], soft))); },
};
