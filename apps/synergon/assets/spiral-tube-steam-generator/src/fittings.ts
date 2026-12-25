// What is screwed on the steam generator: bolts, seal, caps, the thermometer, and the plugs that only the job brings. Sizes: params/unit.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TAU, aim, around, polar, turned } from "../../../generator/skin.ts";
import { heads, lathe, look, ring } from "./lib/shapes.ts";
import { winding } from "./lib/spiral.ts";
import { round, seg } from "./unit.ts";

/** A cap that stands on the end of a feed pipe: closed above. */
function cap(c: Ctx, at: number): Mesh {
  const { k, e } = look(c), [r, z0, z1, bore, up] = c.arr("feed.cap") as number[], soft = e * 3;
  return k.translate(turned(k, [[0, up!], [bore!, up!], [bore!, z0!], [r! - e, z0!], [r!, z0! + e], [r!, z1! - soft], [r! - soft, z1!], [0, z1!]], seg(c)[1]), polar(c.p("feed.pipe_at"), at, 0));
}

export const components: GroupModule["components"] = {
  C_head_bolts(c) {
    const { k } = look(c), [r, d, flats, high, washer] = c.arr("head.bolts") as number[], n = c.p("head.bolt_count"), top = (c.arr("head.plate") as Vec2)[1], g = c.p("look.gap"), under = high! / 4, a0 = TAU / n / 2;
    const one = [k.translate(k.cylinder(washer!, under - g, { segments: seg(c)[2] }), [r!, 0, top + g]), k.translate(k.cylinder(d! / 2, top + under - 4 * g, { segments: seg(c)[2] / 2 }), [r!, 0, 4 * g])];
    return k.part("fastener", around(k, k.merge(...one), n, a0), heads(k, n, r!, flats!, high!, top + under, a0));
  },
  C_head_gasket(c) { const { k } = look(c), [r0, r1, t] = c.arr("head.gasket") as Vec3, g = c.p("look.gap"); return k.part("gasket", ring(k, r0, r1, g / 2, t, g, seg(c)[0])); },
  C_collector_cap(c) {
    const { k, e, soft } = look(c), g = c.p("look.gap"), [r, z0, z1, lip, deep] = c.arr("collector.cap") as number[], [pitch, flats, high] = c.arr("collector.cap_bolts") as Vec3, [eo, ei, up] = c.arr("collector.cap_eye") as Vec3;
    const eye = k.translate(k.rotate(lathe(k, [[ei, -ei / 2, e], [eo, -ei / 2, e], [eo, ei / 2, e], [ei, ei / 2, e]], seg(c)[2]), [1, 0, 0], TAU / 4), [0, 0, z1! + up - eo - soft * 2]);
    return [k.part("cap_steel", turned(k, [[0, deep!], [lip! - e, deep!], [lip!, deep! + e], [lip!, z0!], [r! - e, z0!], [r!, z0! + e], [r!, z1! - soft], [r! - soft, z1!], [0, z1!]], seg(c)[1]), eye), k.part("fastener", heads(k, c.p("collector.cap_bolt_count"), pitch, flats, high, z1! + g))];
  },
  C_group_cap: (c) => c.kit.part("cap_red", cap(c, (c.arr("tubes.group_at") as number[])[0]!)),
  C_feed_caps: (c) => c.kit.part("cap_steel", ...(c.arr("tubes.group_at") as number[]).slice(1).map((a) => cap(c, a))),
  C_outlet_thermometer(c) {
    const { k, e } = look(c), [ro, ri, low, top] = c.arr("thermometer.sleeve") as number[], [r, z0, z1] = c.arr("thermometer.head") as Vec3, at = polar(c.p("feed.pipe_at"), c.p("thermometer.at"), 0), g = c.p("look.gap");
    return [k.part("gauge_steel", k.translate(turned(k, [[0, low!], [ro!, low!], [ro!, top! - g], [ri!, top! - g], [ri!, low! + ro!], [0, low! + ro!]], seg(c)[2]), at)), k.part("gauge_blue", k.translate(k.translate(k.cylinder(r, z1 - z0, { segments: seg(c)[2] * 2, bevel: e }), [0, 0, z0]), at))];
  },
  /** Only the job brings them. They are drawn where they end: ten in the mouths of one group's tubes, */
  C_plugs(c) {
    const k = c.kit, w = winding(c), [r, from, to] = c.arr("plugs.small") as Vec3, one = k.cylinder(r, to - from, { segments: seg(c)[2] }), groups = (c.arr("tubes.group_at") as number[]).length;
    return k.part("plug_yellow", ...Array.from({ length: w.count / groups }, (_, i) => { const a = w.mouth(0); return aim(k, one, polar(from, a, w.height(i * groups)), polar(1, a, 0)); }));
  },
  /** and one in its feed pipe. */
  C_feed_plug(c) { const k = c.kit, [r, from, to] = c.arr("plugs.large") as Vec3; return k.part("plug_yellow", k.translate(k.cylinder(r, to - from, { segments: seg(c)[2] }), polar(c.p("feed.pipe_at"), (c.arr("tubes.group_at") as number[])[0]!, from))); },
};
