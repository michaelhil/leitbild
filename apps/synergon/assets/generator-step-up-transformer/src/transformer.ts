// The transformer from its beams to its terminals, hollow where it is hollow, with the pit and the fire wall it needs. Sizes are in params/transformer.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import { rectangle, walls } from "../../../generator/hall.ts";
import { evenly } from "../../../generator/control-room.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { drum, insulator, ribs, ringAt } from "../../../generator/yard.ts";

export const block = (c: Ctx, a: Vec3, b: Vec3, bevel = 0): Mesh => c.kit.translate(c.kit.box(b[0] - a[0], b[1] - a[1], b[2] - a[2], { bevel }), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]);
/** A bushing standing on z = 0: flange, porcelain, terminal. */
export function bushing(c: Ctx, name: "high" | "low" | "neutral", sides: number): Part[] {
  const k = c.kit, [core, shed] = c.arr(name + ".radii") as Vec2, long = c.p(name + ".long"), [cr, ch] = c.arr(name + ".cap") as Vec2, [fr, fh] = c.arr(name + ".foot") as Vec2;
  return [k.part("tank_grey", k.cylinder(fr, fh, { segments: sides })), k.part("porcelain", k.translate(insulator(k, { core, shed, sheds: c.p(name + ".sheds"), sides }, long - fh), [0, 0, fh])), k.part("bright_metal", k.translate(k.cylinder(cr, ch, { segments: sides }), [0, 0, long]))];
}

/** The four coolers on the left side, each with its pipes to the tank and its fans. */
function coolers(c: Ctx): Part[] {
  const k = c.kit, [long, deep, high] = c.arr("cooler.size") as Vec3, z = c.p("cooler.low"), n = c.p("cooler.fins"), [ft, fd] = c.arr("cooler.fin") as Vec2, [fo, fi, fz] = c.arr("cooler.fan") as Vec3, [hub, blades] = c.arr("cooler.hub") as Vec2, pipe = c.p("cooler.pipe"), h = c.p("tank.half"), y = h + c.arr("tank.rib")[1]! + c.p("cooler.gap");
  const [x0, x1] = c.arr("tank.ends") as Vec2, xs = evenly(4, c.p("cooler.step"), (x0 + x1) / 2), face = y + deep, zs = evenly(c.p("cooler.fans"), high / 2, z + high / 2), on = (m: Mesh, x: number, up: number) => k.translate(k.rotate(m, [1, 0, 0], -Math.PI / 2), [x, face, up]);
  const blocks = xs.map((x) => block(c, [x - long / 2, y, z], [x + long / 2, face, z + high])), fins = xs.flatMap((x) => evenly(n, long / n, x).map((u) => block(c, [u - ft / 2, y - fd, z], [u + ft / 2, y, z + high])));
  const rings = xs.flatMap((x) => zs.map((up) => on(k.tube(fo, fi, fz, { segments: 28 }), x, up))), hubs = xs.flatMap((x) => zs.flatMap((up) => [on(k.cylinder(hub, fz * 3 / 4, { segments: 12 }), x, up), ...Array.from({ length: blades }, (_, i) => on(k.rotate(k.translate(k.box(fi - hub, hub, ft / 2), [(fi + hub) / 2, 0, fz / 2]), [0, 0, 1], i * 2 * Math.PI / blades), x, up))]));
  const pipes = xs.flatMap((x) => [z + 2 * pipe, z + high - 2 * pipe].map((up) => k.tubePath([[x, h, up], [x, y, up]], pipe, { segments: 12 })));
  return [k.part("cooler_grey", ...blocks, ...fins), k.part("tank_grey", ...pipes), k.part("dark_metal", ...rings, ...hubs)];
}

/** The flat cover with the bolts round its edge. */
export function lid(c: Ctx): Part[] {
  const k = c.kit, [x0, x1] = c.arr("tank.ends") as Vec2, h = c.p("tank.half"), out = c.arr("tank.rim")[0]!, top = c.p("cover.top"), t = c.p("cover.thick"), [n, size, up] = c.arr("cover.bolts") as Vec3, long = x1 - x0 + out, wide = 2 * h + out, round = 2 * (long + wide), bolt = k.cylinder(size, up, { segments: 6 });
  const bolts = Array.from({ length: n }, (_, i): Vec3 => { const u = (i + 1 / 2) * round / n; return u < long ? [u - long / 2, -wide / 2, top] : u < long + wide ? [long / 2, u - long - wide / 2, top] : u < 2 * long + wide ? [long * 3 / 2 + wide - u, wide / 2, top] : [-long / 2, 2 * long + wide * 3 / 2 - u, top]; });
  return [k.part("tank_grey", block(c, [x0 - out, -h - out, top - t], [x1 + out, h + out, top])), k.part("dark_metal", ...bolts.map((p) => k.translate(bolt, [p[0] + (x0 + x1) / 2, p[1], p[2]])))];
}

export const components: GroupModule["components"] = {
  C_tank(c) {
    const k = c.kit, [x0, x1] = c.arr("tank.ends") as Vec2, h = c.p("tank.half"), [z0, z1] = c.arr("tank.heights") as Vec2, t = c.p("tank.thick"), rib = c.arr("tank.rib") as Vec2, [out, rim] = c.arr("tank.rim") as Vec2, [bw, by] = c.arr("tank.beams") as Vec2;
    const flange = walls(k, rectangle([x0 - out, x1 + out], [-h - out, h + out]), out + t, z1 - rim, z1), body = walls(k, rectangle([x0, x1], [-h, h]), t, z0 + t, z1 - rim);
    return [k.part("tank_grey", body, flange, block(c, [x0, -h, z0], [x1, h, z0 + t])),
      k.part("rib_grey", ...ribs(k, [x0, -h, z0], [x1, h, z1 - rim], c.p("tank.ribs"), rib)), k.part("dark_metal", ...[-by, by].flatMap((y) => { const low = c.arr("pit.edge")[1]! / 2; return [block(c, [x0, y - bw / 2, low], [x1, y + bw / 2, low + rim]), block(c, [x0, y - rib[0] / 2, low + rim], [x1, y + rib[0] / 2, z0 - rim]), block(c, [x0, y - bw / 2, z0 - rim], [x1, y + bw / 2, z0])]; }))];
  },
  C_cover(c) {
    const k = c.kit, top = c.p("cover.top"), [r, wall, high] = c.arr("cover.neck") as Vec3, at = c.arr("high.at") as Vec2;
    return [...lid(c), k.part("tank_grey", k.translate(k.tube(r, r - wall, high - wall, { segments: 32 }), [at[0], at[1], top]), k.translate(k.cylinder(r, wall, { segments: 32 }), [at[0], at[1], top + high - wall]))];
  },
  C_core_and_windings(c) {
    const k = c.kit, xs = c.arr("core.limbs") as number[], [r, high] = c.arr("core.coil") as Vec2, [lr, gap] = c.arr("core.limb") as Vec2, [yl, yw, yh] = c.arr("core.yoke") as Vec3, low = c.p("core.low"), [n, bh, bd] = c.arr("core.bands") as Vec3, base = low + yh + gap, coil = k.cylinder(r, high, { segments: 40 });
    return [k.part("winding_copper", ...xs.map((x) => k.translate(coil, [x, 0, base]))), k.part("cabinet_light", ...xs.flatMap((x) => evenly(n, high / n, base + high / 2).map((z) => k.translate(k.tube(r + bd, r, bh, { segments: 40 }), [x, 0, z - bh / 2])))),
      k.part("core_iron", ...[low, base + high + gap].map((z) => k.translate(k.box(yl, yw, yh), [0, 0, z])), ...xs.flatMap((x) => [base - gap, base + high].map((z) => k.translate(k.cylinder(lr, gap, { segments: 24 }), [x, 0, z]))))];
  },
  C_high_voltage_bushing(c) { const k = c.kit, [r, thin] = c.arr("high.ring") as Vec2, long = c.p("high.long"); return [...bushing(c, "high", 20), k.part("dark_metal", ringAt(k, r, thin, long, 24), ...[0, 1].map((i) => k.rotate(k.translate(k.box(2 * r, thin / 2, thin / 2), [0, 0, long + i * thin / 2]), [0, 0, 1], i * Math.PI / 2)))]; },
  C_low_voltage_bushings: (c) => { const y = c.arr("low.at")[1]!; return [-y, y].flatMap((v) => c.kit.mapParts(bushing(c, "low", 20), (m) => c.kit.translate(m, [0, v, 0]))); },
  C_neutral_bushing: (c) => bushing(c, "neutral", 16),
  C_conservator(c) {
    const k = c.kit, [r, long, wall] = c.arr("conservator.drum") as Vec3, at = c.arr("conservator.at") as Vec3, [t, apart] = c.arr("conservator.legs") as Vec2, top = c.p("cover.top"), pipe = c.p("conservator.pipe"), under = at[2] - r, end = at[0] + long / 2;
    return [k.part("tank_grey", k.translate(drum(k, r, long, wall, 32), at)), k.part("dark_metal", ...[-apart, apart].flatMap((x) => [-r / 2, r / 2].map((y) => block(c, [at[0] + x - t / 2, at[1] + y - t / 2, top], [at[0] + x + t / 2, at[1] + y + t / 2, under + r / 8]))), k.tubePath([[end - r, at[1], under], [end - r, at[1], under - r / 2], [end, at[1], under - r / 2], [end, at[1], top]], pipe, { segments: 12 }))];
  },
  C_coolers_left: (c) => coolers(c), C_coolers_right: (c) => c.kit.mapParts(coolers(c), (m) => c.kit.mirrorY(m)),
  C_cabinet(c) { const k = c.kit, [l, w, h] = c.arr("cabinet.size") as Vec3, [x, y, z] = c.arr("cabinet.at") as Vec3, x1 = c.arr("tank.ends")[1]!, t = c.arr("tank.rib")[0]!; return [k.part("cabinet_light", block(c, [x - l / 2, y - w / 2, z], [x + l / 2, y + w / 2, z + h], t / 4)), k.part("dark_metal", ...[z + h / 4, z + h * 3 / 4].map((u) => block(c, [x1, y - w / 3, u], [x - l / 2, y + w / 3, u + t])), block(c, [x + l / 2, y - t / 8, z + t], [x + l / 2 + t / 8, y + t / 8, z + h - t]))]; },
  C_pit(c) {
    const k = c.kit, [l, w] = c.arr("pit.size") as Vec2, [t, up] = c.arr("pit.edge") as Vec2, deep = c.p("pit.deep"), [bw] = c.arr("pit.beam") as Vec2, by = c.arr("tank.beams")[1]!, low = -c.p("pit.stones"), edge = [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([a, b]) => a ? block(c, [a * (l + t) / 2 - t / 2, -w / 2 - t, -deep], [a * (l + t) / 2 + t / 2, w / 2 + t, up]) : block(c, [-l / 2, b! * (w + t) / 2 - t / 2, -deep], [l / 2, b! * (w + t) / 2 + t / 2, up]));
    const runs: Vec2[] = [[-w / 2, -by - bw / 2], [-by + bw / 2, by - bw / 2], [by + bw / 2, w / 2]];
    return [k.part("concrete", ...edge, ...[-by, by].map((y) => block(c, [-l / 2, y - bw / 2, -deep], [l / 2, y + bw / 2, up / 2]))), k.part("stones", ...runs.map(([a, b]) => block(c, [-l / 2, a, -deep], [l / 2, b, low])))];
  },
  C_fire_wall(c) {
    const k = c.kit, [l, t] = c.arr("wall.size") as Vec2, y = c.p("wall.spacing") / 2, high = c.p("wall.high"), [n, pw, pd] = c.arr("wall.posts") as Vec3, xs = evenly(n, (l - pw) / (n - 1));
    return k.part("concrete", ...xs.map((x) => block(c, [x - pw / 2, y - pd / 2, 0], [x + pw / 2, y + pd / 2, high])), ...xs.slice(1).map((x, i) => block(c, [xs[i]! + pw / 2, y - t / 2, 0], [x - pw / 2, y + t / 2, high])));
  },
};
