// What is screwed on the heater: the cover of the channel with its nuts and seal, two valves, the bolts of the sliding foot; and the plugs that only the job brings.
// Sizes: params/fittings.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, bends, pipe as hollow, polar, turned } from "../../../generator/skin.ts";
import { bar } from "../../../generator/lattice.ts";
import { heads, lathe, look, lying, ring, slab } from "./lib/shapes.ts";
import { rows } from "./lib/tubes.ts";

export const components: GroupModule["components"] = {
  C_channel_cover(c) {
    const { k, e, hand, small } = look(c), [a, b] = c.arr("cover.face") as Vec2, R = (c.arr("channel.neck") as Vec3)[1], [pitch] = c.arr("channel.studs") as Vec3, n = c.p("channel.stud_count"), [inner] = c.arr("cover.gasket") as number[];
    return k.part("cap_steel", lying(c, k.rotate(turned(k, [[0, a], [inner!, a], [R - e, a], [R, a + e], [R, b - e], [R - e, b], [inner!, b], [0, b]], n * hand / 10, { holes: { count: n, pitch, radius: c.p("cover.hole"), sides: small } }), [0, 0, 1], TAU / 2 / n)));
  },
  C_cover_nuts(c) {
    const { k, g, small } = look(c), [flats, to] = c.arr("cover.nuts") as Vec2, [a] = c.arr("cover.face") as Vec2, [pitch, thick] = c.arr("channel.studs") as Vec3, n = c.p("channel.stud_count"), [end] = c.arr("body.ends") as Vec2, start = TAU / 2 / n;
    return k.part("fastener", lying(c, heads(k, n, pitch, flats, a - g - to, to, start)), lying(c, k.merge(Array.from({ length: n }, (_, i) => k.translate(bar(thick, to - end, small), polar(pitch, start + i / n * TAU, end))))));
  },
  C_cover_gasket(c) { const { k, hand } = look(c), [r0, r1, a, b] = c.arr("cover.gasket") as number[]; return k.part("gasket", lying(c, ring(k, r0!, r1!, a!, b!, (b! - a!) / 8, hand * 2))); },
  C_vent_valve(c) {
    const { k, g, e, axis, hand, small } = look(c), [r, bore, top] = c.arr("vent.body") as Vec3, [x, , , , up] = c.arr("shell.vent") as number[], [sr, reach, high] = c.arr("vent.stem") as Vec3, [wheel, rim] = c.arr("vent.wheel") as Vec2, front = (m: ReturnType<typeof bar>, y: number) => k.translate(k.rotate(m, [1, 0, 0], TAU / 4), [x!, y, high]);
    return [k.part("valve_steel", k.translate(ring(k, bore, r, axis + up! + g, top, e, hand), [x!, 0, 0])), k.part("cap_steel", front(bar(sr, reach - r + e, small), e - r), front(ring(k, wheel - rim * 2, wheel, 0, rim, e / 2, hand), rim * 2 - reach), front(k.box(wheel * 2 - rim * 2, rim, rim), rim * 2 - reach))];
  },
  /** A bend, the valve with a disc that turns in it, and a piece of pipe. The drive stands on top. */
  C_drain_valve(c) {
    const { k, g, e, soft, axis, hand, small } = look(c), [z, r, x0, x1, end] = c.arr("drain.path") as number[], R = c.p("drain.body"), [dr, dt] = c.arr("drain.disc") as Vec2, [sr, a, b, long, wide] = c.arr("drain.drive") as number[], [x, bore, out, , down] = c.arr("shell.drain") as number[], mid = (x0! + x1!) / 2, flat = (m: ReturnType<typeof bar>) => k.rotate(m, [0, 1, 0], TAU / 4);
    const pipe = (...p: Vec3[]) => hollow(k, p.length > 2 ? bends(p, r!, small / 2) : p, out!, bore!, hand / 2 + small / 4);
    return [k.part("valve_steel", pipe([x!, 0, axis - down! - g], [x!, 0, z!], [x0!, 0, z!]), k.translate(flat(lathe(k, [[bore!, x1!], [R - soft * 2, x1!, e], [R, x1! + soft * 4, e], [R, x0! - soft * 4, e], [R - soft * 2, x0!, e], [bore!, x0!]], hand)), [0, 0, z!]), pipe([x1!, 0, z!], [end!, 0, z!])),
      k.part("cap_steel", k.translate(k.rotate(k.translate(k.cylinder(dr, dt, { segments: hand }), [0, 0, -dt / 2]), [0, 1, 0], TAU / 4 - c.p("drain.disc_at")), [mid, 0, z!]), k.translate(bar(sr!, a! - z! - R + e, small), [mid, 0, z! + R - e])),
      k.part("drive_blue", slab(k, [mid - long! / 2, -wide! / 2, a!], [mid + long! / 2, wide! / 2, b!], soft))];
  },
  C_foot_bolts(c) {
    const { k, g, small } = look(c), [r, flats, high, more] = c.arr("foot_bolts.size") as number[], [, , t] = c.arr("saddle.foot") as Vec3, [side, off] = c.arr("saddle.slots") as number[], x = (c.arr("saddle.at") as Vec2)[1];
    return k.part("fastener", ...[-1, 1].flatMap((a) => [-1, 1].map((b) => k.translate(k.merge(k.translate(bar(r!, t + g + high! + more! - g, small), [0, 0, g]), heads(k, 1, 0, flats!, high!, t + g)), [x + a * off!, b * side!, 0]))));
  },
  /** Only the job brings them: one for each end of the same tube. Drawn where they end. */
  C_plugs(c) {
    const { k, axis, small } = look(c), [r, long, out] = c.arr("plugs.size") as Vec3, z = rows(c)[0]!.radii[c.p("plugs.row")]!, [x] = c.arr("plate.from_to") as Vec2;
    return k.part("plug_yellow", ...[-1, 1].map((s) => k.translate(k.rotate(bar(r, long, small), [0, 1, 0], TAU / 4), [x - out, 0, axis + s * z])));
  },
};
