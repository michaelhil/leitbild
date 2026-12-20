// The six wheels: one wheel, drawn once, its outer face to the left; the right ones stand turned round.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { aim, pictured } from "../../../generator/skin.ts";
import { rim, tyre } from "../../../generator/wheel.ts";

function wheel(c: Ctx): Part[] {
  const k = c.kit, out = (m: Mesh) => k.rotate(m, [1, 0, 0], -Math.PI / 2), two = (key: string) => c.arr(key) as Vec2, three = (key: string) => c.arr(key) as Vec3, bead = two("tyre.bead"), [round, corners] = two("rim.corners"), [high, foot, top, past, down, fade] = c.arr("tyre.bar") as [number, number, number, number, number, number];
  const rubber = tyre(k, { radius: c.p("wheels.radius"), width: c.p("tyre.width"), bead, side: two("tyre.side"), tread: two("tyre.tread"), bars: { count: c.p("tyre.bars"), high, foot, top, past, down, fade, lean: c.p("tyre.lean") }, corners: round });
  const steel = rim(k, { lip: two("rim.lip"), bead, dish: two("rim.dish"), well: two("rim.well"), hub: three("rim.hub"), nuts: three("rim.nuts"), count: c.p("rim.count"), axle: two("rim.axle"), corners });
  const [at, r, long] = three("rim.valve"), valve = aim(k, k.cylinder(r, long, { segments: corners / 4 }), [0, at, two("rim.dish")[0]], [0, 0, 1]);
  // in its picture: half way round the axle and back, and from the tread in to the axle
  const R = c.p("wheels.radius"), soiled = (m: Mesh) => pictured(m, ([a, , b]) => [Math.abs(Math.atan2(b, a)) / Math.PI, 1 - Math.hypot(a, b) / R]);
  return [k.part("wheel_used", soiled(out(rubber)), soiled(out(steel[0]!))), k.part("steel_dull", ...steel.slice(1).map(out), out(valve))];
}

export const components: GroupModule["components"] = Object.fromEntries(["front", "middle", "rear"].flatMap((at) => ["left", "right"].map((side) => [`C_wheel_${at}_${side}`, wheel])));
