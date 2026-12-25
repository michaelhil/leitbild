// The way of the steam: pipe with its pot, drain, trip valve (outline), governor valve, lever, rod and governor, and the beads that show what comes. Sizes from params/steam.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Field, block, cut, ellipsoid, join, rod, slab, solidOf } from "../../../generator/field.ts";
import { aim, bends, pierced, pipe, turned } from "../../../generator/skin.ts";
import { BACK, DOWN, FRONT, X, Y, Z, collar, handWheel, heads } from "./lib/shapes.ts";
import { neckFlange } from "../../../generator/machine-dress.ts";

const nums = (c: Ctx, key: string) => c.arr(key) as number[], points = (c: Ctx, key: string) => c.arr(key) as unknown as Vec3[];
/** A fork whose pin stands at height `z` above x: two cheeks on a base, the pin through them; as a field, the rod it sits on left to the caller. */
function fork(c: Ctx, x: number, z: number): { f: Field; base: number; min: Vec3; max: Vec3 } {
  const [y0, y1, w, down, foot, out] = nums(c, "lever.fork"), r = nums(c, "lever.pins")[1]!, e = c.arr("fits.edge")[0] as number, low = z - down!;
  const cheek = (s: number) => block([x - w!, s > 0 ? y0! : -y1!, low], [x + w!, s > 0 ? y1! : -y0!, z + w!], e);
  return { f: join(0, cheek(1), cheek(-1), block([x - w!, -y1!, low - foot!], [x + w!, y1!, low + e], e), rod([x, -out!, z], [x, out!, z], r)), base: low - foot!, min: [x - w!, -out!, low - foot!], max: [x + w!, out!, z + w!] };
}
const forkMesh = (c: Ctx, x: number, z: number) => { const { f, min, max } = fork(c, x, z), [cell, fine] = nums(c, "lever.cell"); return solidOf(c.kit, f, { min, max, cell: cell!, fine: fine! }); };
const beads = (c: Ctx, at: Vec3, d: Vec3, n: number): Mesh => { const k: Kit = c.kit, gap = c.p("beads.apart"), one = k.sphere(c.p("beads.size"), { segments: nums(c, "fits.facets")[3]! }); return k.merge(Array.from({ length: n }, (_, i) => k.translate(one, [at[0] + d[0] * gap * i, at[1] + d[1] * gap * i, at[2] + d[2] * gap * i]))); };

export const components: GroupModule["components"] = {
  C_steam_pipe(c) {
    const k = c.kit, h = c.p("line.height"), [ro, ri] = nums(c, "line.pipe") as Vec2, [fr, ft] = nums(c, "line.flange") as Vec2, [so, si] = nums(c, "line.small") as Vec2, [sr, st] = nums(c, "line.small_flange") as Vec2;
    const [x0, x1, x2, x3] = nums(c, "line.ends") as [number, number, number, number], [px, pr, pi, pz, pb] = nums(c, "line.pot") as [number, number, number, number, number], [cell, fine] = nums(c, "line.cell"), [big] = nums(c, "fits.facets") as Vec2, n = c.p("line.bolt_count"), e = c.arr("fits.edge")[1] as number, drain = nums(c, "drain.pipe")[1]!;
    const tee = x1 - ft * 3, f = cut(join(e, rod([x0, 0, h], [tee, 0, h], ro), rod([px, 0, pz], [px, 0, h], pr)), 0, rod([x0 - ft, 0, h], [x1 + ft, 0, h], ri), rod([px, 0, pz + pb], [px, 0, h], pi), rod([px, 0, pz - pb], [px, 0, h], drain));
    const first = solidOf(k, f, { min: [x0, -ro, pz], max: [tee, ro, h + ro], cell: cell!, fine: fine! }), end = aim(k, turned(k, [[ri, 0], [ro, 0], [ro, ft * 2], [fr, ft * 2], [fr, ft * 3], [ri, ft * 3]], big), [tee, 0, h], X);
    const second = aim(k, turned(k, [[ri, 0], [fr, 0], [fr, ft], [ro, ft], [ro, x3 - x2 - ft], [fr, x3 - x2 - ft], [fr, x3 - x2], [ri, x3 - x2]], big), [x2, 0, h], X);
    const down = points(c, "line.down"), [a, , b] = down as [Vec3, Vec3, Vec3], third = pipe(k, bends(down, c.p("line.bend")), so, si, big);
    const bolt = nums(c, "line.bolts"), sbolt = nums(c, "line.small_bolts"), [neck, hub, hole] = nums(c, "line.end_flange") as [number, number, number], e0 = c.arr("fits.edge")[0] as number;
    // the drawn piece begins with a flange round the pipe, its face level with the pipe's end
    const begin = aim(k, neckFlange(k, { bore: ro - e0, pipe: ro, hub, rim: fr, thick: ft, neck, edge: e0, holes: { count: n, pitch: bolt[0]!, radius: hole } }), [x0, 0, h], BACK);
    return [k.part("pipe_steel", first, end, second, third, begin, collar(k, so, sr, st, a, DOWN, big), collar(k, so, sr, st, b, BACK, big)),
      k.part("fastener", heads(k, n, bolt, [x1 - ft, 0, h], BACK), heads(k, n, bolt, [x2 + ft, 0, h], X), heads(k, n, bolt, [x3 - ft, 0, h], BACK), heads(k, n, sbolt, [a[0], 0, a[2] - st], DOWN), heads(k, n, sbolt, [b[0] - st, 0, b[2]], BACK))];
  },
  C_steam_drain(c) {
    const k = c.kit, x = nums(c, "line.pot")[0]!, top = nums(c, "line.pot")[3]!, [ro, ri] = nums(c, "drain.pipe") as Vec2, [branch, v0, v1, back, end] = nums(c, "drain.heights") as [number, number, number, number, number], [tx, tr, t0, t1] = nums(c, "drain.trap") as [number, number, number, number], [vr, nr, nout] = nums(c, "drain.valve") as [number, number, number], [, hand, small] = nums(c, "fits.facets") as [number, number, number], e = c.arr("fits.edge")[0] as number, stem = nums(c, "drain.wheel")[3]! + (c.arr("fits.play")[1] as number);
    const tube = (...p: Vec3[]) => pipe(k, bends(p, ro * 2), ro, ri, small), vm = (v0 + v1) / 2;
    const [cell, fine] = nums(c, "lever.cell") as Vec2, valve = solidOf(k, cut(join(e, rod([x, 0, v1], [x, 0, v0], vr, e), rod([x, 0, vm], [x, -nout, vm], nr, e)), 0, rod([x, 0, v1 - e], [x, 0, v0 + e], ri), rod([x, -nout - e, vm], [x, -vr, vm], stem)), { min: [x - vr, -nout, v1], max: [x + vr, vr, v0], cell, fine });
    const trap = k.translate(turned(k, [[0, t0], [tr - e, t0], [tr, t0 + e], [tr, t1 - e], [tr - e, t1], [0, t1]], hand), [tx, 0, 0]);
    return k.part("pipe_steel", tube([x, 0, top], [x, 0, v0]), tube([x, 0, v1], [x, 0, end]), tube([x + ro, 0, branch], [tx, 0, branch], [tx, 0, t1]), tube([tx, 0, t0], [tx, 0, back], [x + ro, 0, back]), valve, trap);
  },
  C_drain_wheel(c) {
    const k = c.kit, [r, t, out, stem] = nums(c, "drain.wheel") as [number, number, number, number], vr = nums(c, "drain.valve")[0]!, [, hand, , small] = nums(c, "fits.facets") as [number, number, number, number], e = c.arr("fits.edge")[0] as number;
    return [k.part("wheel_paint", aim(k, handWheel(k, r, t, t * 2, stem, 4, hand, small), [0, -out, 0], FRONT)), k.part("bright_steel", aim(k, k.cylinder(stem, out - vr + t - e, { segments: small }), [0, -vr - e, 0], FRONT))];
  },
  C_trip_valve(c) {
    const k = c.kit, x = c.p("trip.at"), h = c.p("line.height"), g = c.p("line.gasket"), x1 = nums(c, "line.ends")[1]! + g, x2 = nums(c, "line.ends")[2]! - g, [fr, ft] = nums(c, "line.flange") as Vec2, [bx, by, bz, mid] = nums(c, "trip.body") as [number, number, number, number], neck = c.p("trip.neck"), [i0, i1] = points(c, "trip.in") as [Vec3, Vec3], [o0, o1] = points(c, "trip.out") as [Vec3, Vec3];
    const [way, seat, room] = nums(c, "trip.bore") as [number, number, number], [floor, sz, ceil, b0, b1] = nums(c, "trip.levels") as [number, number, number, number, number], [nr, br] = nums(c, "trip.bonnet") as Vec2, [px, pr, h0, h1, s0, s1] = nums(c, "trip.posts") as [number, number, number, number, number, number], [mr, m0, m1] = nums(c, "trip.motor") as [number, number, number], [wr, wt, wz, screw, hub] = nums(c, "trip.wheel") as [number, number, number, number, number], [pw, p0, p1] = nums(c, "trip.pad") as [number, number, number];
    const [, e, fil] = c.arr("fits.edge") as unknown as [number, number, number], stem = nums(c, "trip.stem")[1]! + (c.arr("fits.play")[1] as number), [cell, fine] = nums(c, "line.cell") as Vec2, [, hand, , small] = nums(c, "fits.facets") as [number, number, number, number];
    const out = join(fil, ellipsoid([x, 0, mid], [bx, by, bz]), rod([x1, 0, h], [x2, 0, h], neck), rod([x1, 0, h], [x1 + ft, 0, h], fr, e / 2), rod([x2 - ft, 0, h], [x2, 0, h], fr, e / 2), rod([x, 0, mid], [x, 0, b0 + e], nr), rod([x, 0, b0], [x, 0, b1], br, e / 2), block([x - pw, -pw, p0], [x + pw, pw, p1], e / 2));
    const top = join(e, ...[1, -1].map((s) => rod([x + s * px, 0, b1 - e], [x + s * px, 0, h1 - e], pr)), block([x - px - pr * 2, -pr * 3, h0], [x + px + pr * 2, pr * 3, h1], e / 2), block([x - px, -pr * 2, s0], [x + px, pr * 2, s1], e / 2), rod([x, 0, s1 - e], [x, 0, h0 + e], screw), rod([x, m0 - pr * 3, (h0 + h1) / 2], [x, m0 + e, (h0 + h1) / 2], pr * 2), rod([x, m0, (h0 + h1) / 2], [x, m1, (h0 + h1) / 2], mr, e));
    const body = cut(join(0, out, top), 0, rod(i0, i1, way), rod([x, 0, floor], [x, 0, sz - e * 4], way), rod([x, 0, floor], [x, 0, sz + e], seat), rod([x, 0, sz], [x, 0, ceil], room), rod(o0, o1, way), rod([x, 0, ceil - e], [x, 0, b1 + e], stem), rod([x, 0, s0 - e], [x, 0, nums(c, "trip.stem")[2]! + c.p("trip.stroke") + e], stem));
    const mesh = solidOf(k, body, { min: [x1, -fr, p0], max: [x2, m1, (h0 + h1) / 2 + mr], cell, fine });
    // the stem runs up through a sleeve into the box of the screw, where the screw of the hand wheel takes it along
    const [jr, j0] = nums(c, "trip.sleeve") as Vec2, break_ = c.arr("fits.edge")[0] as number, sleeve = k.translate(turned(k, [[stem, j0], [jr - break_, j0], [jr, j0 + break_], [jr, s0], [stem, s0]], hand), [x, 0, 0]);
    return [k.part("outline_grey", mesh, sleeve, k.translate(k.cylinder(screw, wz - h1 + wt * 2, { segments: hand / 2 }), [x, 0, h1])), k.part("wheel_paint", k.translate(handWheel(k, wr, wt, hub, screw, 4, hand, small), [x, 0, wz]))];
  },
  C_trip_stem(c) {
    const k = c.kit, x = c.p("trip.at"), [r, s, top] = nums(c, "trip.stem") as [number, number, number], z = nums(c, "trip.levels")[1]!, seat = nums(c, "trip.bore")[1]!, [cr, c0, c1] = nums(c, "trip.collar") as [number, number, number], [, hand, small] = nums(c, "fits.facets") as [number, number, number], e = c.arr("fits.edge")[1] as number;
    return [k.part("bright_steel", k.translate(turned(k, [[0, z], [seat - e / 4, z], [r, z + e], [r, z + e * 2], [s, z + e * 4], [s, top], [0, top]], hand), [x, 0, 0])), k.part("lever_paint", collar(k, s, cr, c1 - c0, [x, 0, c0], Z, small))];
  },
  C_governor_valve(c) {
    const k = c.kit, x = c.p("governor_valve.at"), h = c.p("line.height"), g = c.p("line.gasket"), x3 = nums(c, "line.ends")[3]! + g, [fr, ft] = nums(c, "line.flange") as Vec2, sr = nums(c, "line.small_flange")[0]!, low = points(c, "line.down")[0]![2] + g, [r, ir, , top] = nums(c, "governor_valve.body") as [number, number, number, number], [cr, c0, c1] = nums(c, "governor_valve.chamber") as [number, number, number], [bore, seat, s0] = nums(c, "governor_valve.bores") as [number, number, number], [br, b1, gr, g1] = nums(c, "governor_valve.bonnet") as [number, number, number, number];
    const [, e, fil] = c.arr("fits.edge") as unknown as [number, number, number], stem = c.p("governor_valve.stem") + (c.arr("fits.play")[2] as number), [cell, fine] = nums(c, "line.cell") as Vec2, [y0, y1] = nums(c, "governor_valve.arm") as Vec2, arm = c.arr("governor_valve.arm_outline") as unknown as Vec2[], [lx, lz] = nums(c, "lever.at") as Vec2, pin = nums(c, "lever.pins")[0]!, half = nums(c, "lever.shape")[3]!, small = nums(c, "fits.facets")[2]!;
    const out = join(fil, rod([x, 0, low], [x, 0, top + e / 2], r), rod([x3, 0, h], [x, 0, h], ir)), plates = join(e / 2, rod([x3, 0, h], [x3 + ft, 0, h], fr, e / 2), rod([x, 0, low], [x, 0, low + ft], sr, e / 2), rod([x, 0, top], [x, 0, b1], br, e / 2), rod([x, 0, b1 - e], [x, 0, g1], gr, e / 2), slab(arm, 1, y0, y1));
    const f = cut(join(e / 2, out, plates), 0, rod([x3 - e, 0, h], [x, 0, h], bore), rod([x, 0, c0], [x, 0, c1], cr), rod([x, 0, low - e], [x, 0, s0], bore), rod([x, 0, s0 - e], [x, 0, c0 + e], seat), rod([x, 0, c1 - e], [x, 0, g1 + e], stem));
    const mesh = solidOf(k, f, { min: [x3, -fr, low], max: [Math.max(...arm.map((p) => p[1])), fr, Math.max(...arm.map((p) => p[0]))], cell, fine });
    const bolt = aim(k, turned(k, [[0, -half - e], [pin * 2, -half - e], [pin * 2, -half - e / 4], [pin, -half - e / 4], [pin, y0 - c.p("lever.side")], [0, y0 - c.p("lever.side")]], small), [lx, c.p("lever.side"), lz], Y);
    return [k.part("cast_steel", mesh), k.part("bright_steel", bolt)];
  },
  C_governor_stem(c) {
    const k = c.kit, x = c.p("governor_valve.at"), [r, nose, z, t] = nums(c, "governor_valve.plug") as [number, number, number, number], s = c.p("governor_valve.stem"), pin = c.arr("lever.at")[1] as number, closed = pin - c.p("governor_valve.stroke") / 2, [, hand] = nums(c, "fits.facets") as Vec2, { base } = fork(c, x, closed), top = base + nums(c, "lever.fork")[4]!;
    return k.part("bright_steel", k.translate(turned(k, [[0, z - t / 2], [nose - t / 8, z - t / 2], [nose, z], [r, z + t / 4], [r, z + t], [s, z + t * 3 / 2], [s, top], [0, top]], hand), [x, 0, 0]), k.translate(forkMesh(c, x, closed), [0, c.p("lever.side"), 0]));
  },
  C_governor_rod(c) {
    const k = c.kit, x = nums(c, "governor.servo")[0]!, [r, low] = nums(c, "governor.rod") as Vec2, z = (c.arr("lever.at")[1] as number) - c.p("governor_valve.stroke") / 2, small = nums(c, "fits.facets")[2]!, { base } = fork(c, x, z);
    return k.part("bright_steel", k.translate(k.merge(k.translate(k.cylinder(r, base - low, { segments: small }), [x, 0, low]), forkMesh(c, x, z)), [0, c.p("lever.side"), 0]));
  },
  C_governor_lever(c) {
    const k = c.kit, reach = c.p("lever.reach"), [L, mid, end, t] = nums(c, "lever.shape") as [number, number, number, number], [r, pr, sl] = nums(c, "lever.pins") as [number, number, number], play = c.arr("fits.play")[0] as number, small = nums(c, "fits.facets")[2]!, far = reach / Math.cos(c.p("lever.tilt"));
    const outline: Vec2[] = [[0, -mid], [L - end, -end], [L, -end / 2], [L, end / 2], [L - end, end], [0, mid], [end - L, end], [-L, end / 2], [-L, -end / 2], [end - L, -end]];
    const slot = (x: number): Vec2[] => k.obroundOutline(sl * 2, (pr + play) * 2, small / 2).map(([a, b]): Vec2 => [a + x, b]);
    return k.part("lever_paint", k.translate(k.rotate(pierced(k, outline, [k.circleOutline(r + play, small), slot(far), slot(-far)], t * 2, t / 4), X, Math.PI / 2), [0, t + c.p("lever.side"), 0]));
  },
  C_governor(c) {
    const k = c.kit, [a, b] = points(c, "governor.box") as [Vec3, Vec3], [nr, face] = nums(c, "governor.neck") as Vec2, [sx, sr, top, hole, deep] = nums(c, "governor.servo") as [number, number, number, number, number], [kx, kz, kr, out] = nums(c, "governor.knob") as [number, number, number, number], [, e, fil] = c.arr("fits.edge") as unknown as [number, number, number], [cell, fine] = nums(c, "line.cell") as Vec2, small = nums(c, "fits.facets")[2]!, side = c.p("lever.side");
    const f = cut(join(fil / 2, block(a, b, e), rod([b[0] - fil, 0, 0], [face, 0, 0], nr), rod([sx, side, b[2] - fil], [sx, side, top], sr, e / 2)), 0, rod([sx, side, deep], [sx, side, top + e], hole));
    return [k.part("governor_paint", solidOf(k, f, { min: a, max: [face, b[1], top], cell, fine })), k.part("bright_steel", aim(k, k.cylinder(kr, out, { segments: small, bevel: e / 4 }), [kx, a[1], kz], FRONT))];
  },
  C_steam_line(c) { const h = c.p("line.height"), at = nums(c, "beads.starts"), n = nums(c, "beads.counts"); return c.kit.part("steam", beads(c, [at[0]!, c.p("beads.side"), h], X, n[0]!), beads(c, [at[1]!, c.p("beads.side"), h], X, n[1]!)); },
  C_steam_down(c) { return c.kit.part("steam", beads(c, [c.p("governor_valve.at"), c.p("beads.side"), nums(c, "beads.starts")[2]!], DOWN, nums(c, "beads.counts")[2]!)); },
  C_steam_under(c) { return c.kit.part("steam", beads(c, [nums(c, "beads.starts")[3]!, c.p("beads.side"), points(c, "line.down")[2]![2]], X, nums(c, "beads.counts")[3]!)); },
};
