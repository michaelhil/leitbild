// A steam generator of LD-01 in outline: coolant in thin tubes below, steam at the top. Numbers: params/body.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
export const components: GroupModule["components"] = {
  C_shell: (c) => { const k = c.kit, r = c.p("body.lower"), R = c.p("body.upper"), [z0, z1] = c.arr("body.cone") as Vec2, top = c.p("body.height"), [sr, sz, st] = c.arr("body.sheet") as Vec3, n = 9, d = R * 0.6, bowl = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = i / n * Math.PI / 2; return [r * Math.sin(a), r - r * Math.cos(a)]; }), dome = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = i / n * Math.PI / 2; return [R * Math.cos(a), top - d + d * Math.sin(a)]; }); return [k.part("lagging", k.revolve([...bowl, [r, z0], [R, z1], ...dome], { segments: 40 })), k.part("steel", k.translate(k.tube(sr, r - 0.05, st, { segments: 40 }), [0, 0, sz]))]; },
  C_nozzles: (c) => { const k = c.kit, [sr, sh] = c.arr("body.steam") as Vec2, [fr, fz, out] = c.arr("body.feed") as Vec3, R = c.p("body.upper"); return k.part("steel", k.translate(k.cylinder(sr, sh + 0.3, { segments: 24 }), [0, 0, c.p("body.height") - 0.3]), k.translate(k.rotate(k.cylinder(fr, out + 0.3, { segments: 20 }), [1, 0, 0], -Math.PI / 2), [0, R - 0.3, fz])); },
};
