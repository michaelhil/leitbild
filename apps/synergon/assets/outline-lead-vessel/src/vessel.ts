// The reactor vessel in outline. Numbers: params/vessel.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";

/** A closed profile [radius, height] turned round the axis from one angle to another, closed at both ends. */
const sector = (c: Ctx, profile: Vec2[], from: number, to: number, segments = 60): Mesh => c.kit.loft(Array.from({ length: segments + 1 }, (_, i) => { const a = from + ((to - from) * i) / segments; return profile.map(([r, z]) => [r * Math.cos(a), r * Math.sin(a), z] as Vec3); }), { crease: 35 });
const rest = (c: Ctx): [number, number] => { const [a, b] = c.arr("vessel.open") as number[]; return [b!, a! + 2 * Math.PI]; };
/** A pot with a dished bottom: its section as a closed line; `deep` is its lowest point outside. */
function pot(r: number, t: number, deep: number, rim: number, under: number): Vec2[] {
  const dish = (R: number, z: number): Vec2[] => Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * (Math.PI / 2); return [Math.max(0.01, R * Math.sin(a)), z + R * 0.27 * (1 - Math.cos(a))]; });
  const out = dish(r + t, deep), inn = dish(r, deep + t);
  return [...out, [r + t, under], [rim, under], [rim, under + 0.12], [r, under + 0.12], ...inn.reverse()];
}
export const components: GroupModule["components"] = {
  C_vessel: (c) => { const [r, t, z] = c.arr("vessel.wall") as number[], [rim, , under] = c.arr("vessel.rims") as number[]; return c.kit.part("vessel_steel", sector(c, pot(r!, t!, z! - t!, rim!, under!), ...rest(c))); },
  C_guard: (c) => { const [r, t, z] = c.arr("vessel.guard") as number[], [, rim, , under] = c.arr("vessel.rims") as number[]; return c.kit.part("guard_steel", sector(c, pot(r!, t!, z!, rim!, under!), ...rest(c))); },
  C_support: (c) => { const [r0, r1, z0, z1] = c.arr("vessel.ring") as number[], [, rim, , under] = c.arr("vessel.rims") as number[]; return c.kit.part("guard_steel", sector(c, [[rim! - 0.2, z1! - 0.2], [r0!, z1! - 0.2], [r0!, z0!], [r1!, z0!], [r1!, z1!], [rim! - 0.2, under!]], ...rest(c))); },
  C_lid: (c) => {
    const k = c.kit, [r, d, bolts] = c.arr("vessel.lid") as number[], [plug, h] = c.arr("drive.plug") as number[], [ra, rb, f, high] = c.arr("drive.small") as number[], n = 48;
    return [k.part("lid_steel", k.translate(k.cylinder(r!, d!, { segments: 96, bevel: 0.03 }), [0, 0, -d!]), k.cylinder(plug!, h!, { segments: 72, bevel: 0.02 })),
      k.part("drive_steel", Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return k.translate(k.cylinder(0.045, 0.09, { segments: 6 }), [bolts! * Math.cos(a), bolts! * Math.sin(a), 0]); }),
        Array.from({ length: 16 }, (_, i) => { const a = (22.5 + 45 * (i >> 1)) * Math.PI / 180, q = i % 2 ? rb! : ra!; return [k.translate(k.cylinder(f!, 0.07, { segments: 20, bevel: 0.01 }), [q * Math.cos(a), q * Math.sin(a), 0]), k.translate(k.cylinder(f! * 0.55, high!, { segments: 16, bevel: 0.01 }), [q * Math.cos(a), q * Math.sin(a), 0])]; }).flat())];
  },
  C_drives: (c) => {
    const k = c.kit, [r, h, step] = c.arr("drive.rods") as number[], [, base] = c.arr("drive.plug") as number[], at: Vec2[] = [[0, 0]];
    for (const [ring, count, turn] of [[2.05, 6, 30], [4.4, 9, 10]] as const) for (let i = 0; i < count; i++) { const a = (turn + (360 / count) * i) * Math.PI / 180; at.push([ring * step! * Math.cos(a), ring * step! * Math.sin(a)]); }
    return k.part("drive_steel", at.flatMap(([x, y]) => [k.translate(k.cylinder(r!, 0.5, { segments: 20, bevel: 0.02 }), [x, y, base!]), k.translate(k.cylinder(r! * 0.62, h! - base! - 0.5, { segments: 20, bevel: 0.02 }), [x, y, base! + 0.5])]));
  },
  C_core: (c) => { const k = c.kit, [r, z0, z1, f0, f1] = c.arr("vessel.core") as number[], hex = (h: number, z: number, R: number) => k.translate(k.cylinder(R, h, { segments: 12, crease: 10 }), [0, 0, z]); return [k.part("vessel_steel", hex(f0! - z0!, z0!, r!), hex(z1! - f1!, f1!, r!)), k.part("fuel", hex(f1! - f0!, f0!, r!))]; },
  C_barrel: (c) => { const [r0, r1, z0, z1] = c.arr("vessel.barrel") as number[]; return c.kit.part("vessel_steel", sector(c, [[r0!, z0!], [r1!, z0!], [r1!, z1!], [r0!, z1!]], ...rest(c))); },
  C_lead_hot: (c) => { const [r] = c.arr("vessel.barrel") as number[], [, , z0] = c.arr("vessel.core") as number[], [z1] = c.arr("vessel.lead") as number[]; return c.kit.part("lead_hot", sector(c, [[0.01, z0! + 0.01], [r! - 0.004, z0! + 0.01], [r! - 0.004, z1!], [0.01, z1!]], ...rest(c))); },
  C_lead_cold: (c) => { const [R, t, deep] = c.arr("vessel.wall") as number[], [, r] = c.arr("vessel.barrel") as number[], [, z1] = c.arr("vessel.lead") as number[], z0 = deep! + 0.62; return c.kit.part("lead_cold", sector(c, [[r! + 0.004, deep! + 0.2], [R! * 0.72, deep! + 0.26], [R! - 0.02, z0 + 0.2], [R! - 0.004, z1!], [r! + 0.004, z1!]], ...rest(c))); },
};
