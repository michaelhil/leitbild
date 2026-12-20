// The valve below its actuator: cast body, bonnet and yoke (generator/field.ts), wedge, seats, stem, packing and gland. Along x runs the
// pipe, z is the stem. Every part is drawn where it stands when the valve is shut.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { type Vec2, type Vec3, mul } from "../../../generator/math.ts";
import { Skin, TAU, aim, around, hex, polar, ringOf, rounded, turned } from "../../../generator/skin.ts";
import { type Field, behind, block, both, cut, ellipsoid, join, moved, ringed, rod, solidOf, spun, turnedBy, within } from "../../../generator/field.ts";

const BIG = 80, HAND = 40, SMALL = 24, DOWN: Vec3 = [1, 0, 0];      // points round a ring
/** An upright bar, longer across the pipe than along it: `r` is half its width along the pipe, `more` how much further it reaches across. */
const oblong = (r: number, more: number, z0: number, z1: number): Field => (x, y, z) => Math.max(Math.sqrt(x * x + Math.max(Math.abs(y) - more, 0) ** 2) - r, z0 - z, z - z1);
/** A line [radius, height] as a solid about the stem, from height `lo` to `hi` beyond its ends. */
const heap = (line: Vec2[], lo: number, hi: number): Field => spun([[0, lo], [line[0]![0], lo], ...line, [line.at(-1)![0], hi], [0, hi]]);
/** A groove for a ring gasket: round the stem at radius `r`, `half` wide to each side and `deep` to each side of the joint at `z`. */
const groovedAt = (r: number, half: number, z: number, deep: number): Field => spun([[r - half, z - deep], [r + half, z - deep], [r + half, z + deep], [r - half, z + deep]]);
/** A smooth line through a few given points. */
export const through = (p: Vec2[], steps = 5): Vec2[] => [p[0]!, ...p.slice(1).flatMap((b, i) => Array.from({ length: steps }, (_, j) => {
  const a = p[i]!, z = p[i - 1] ?? a, d = p[i + 2] ?? b, s = (j + 1) / steps;
  return [0, 1].map((w) => (2 * a[w]! + (b[w]! - z[w]!) * s + (2 * z[w]! - 5 * a[w]! + 4 * b[w]! - d[w]!) * s * s + (3 * a[w]! - z[w]! - 3 * b[w]! + d[w]!) * s * s * s) / 2) as Vec2;
}))];

/** The faces of a thread between the heights `z0` and `z1`, left hand, `starts` threads side by side: `from` is the radius it has at both ends, `to` the one its
 *  other half lies at (smaller for a bolt, larger for a nut). `base`: a height where one thread begins at angle 0. */
export function thread(s: Skin, from: number, to: number, pitch: number, starts: number, base: number, z0: number, z1: number, n: number) {
  const marks: Vec2[] = [[0, from], [.34, from], [.5, to], [.84, to]], first = Math.floor((z0 - base) / pitch) - starts - 1, last = Math.ceil((z1 - base) / pitch) + starts + 1, turn = starts * marks.length, rows: number[][] = [];
  for (let t = first; t < last; t++) for (const [at, r] of marks) rows.push(Array.from({ length: n }, (_, i) => { const z = base + (t + at - (i / n) * starts) * pitch; return s.add(polar(z <= z0 || z >= z1 ? from : r, (i / n) * TAU, Math.max(z0, Math.min(z1, z)))); }));
  for (let j = turn; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) { const on = (l: number) => i + 1 < n ? rows[l]![i + 1]! : rows[l - turn]![0]!; s.quad(rows[j]![i]!, on(j), on(j + 1), rows[j + 1]![i]!); }
  return { low: s.circle(from, z0, n), high: s.circle(from, z1, n) };
}

export const components: GroupModule["components"] = {
  C_body(c) {
    const k = c.kit, half = c.p("ends.length") / 2, bore = c.p("ends.bore") / 2, [pipe, thin] = c.arr("ends.pipe") as Vec2, [run, t0, t1] = c.arr("ends.run") as Vec3, slope = Math.tan(c.p("ends.bevel")), wall = c.p("body.wall"), [px, pr, pe] = c.arr("body.pocket") as Vec3, [nx, ny, nz] = c.arr("body.neck") as Vec3;
    const [bx, more] = c.arr("body.belly") as Vec2, [f0, f1, f2] = c.arr("body.fillets") as Vec3, [z0, z1, wide, edge] = c.arr("body.flange") as number[] as [number, number, number, number], [rail, deep, r0, r1] = c.arr("body.rails") as number[] as [number, number, number, number], gap = c.p("fits.gap");
    const [so, , sd] = c.arr("seats.ring") as Vec3, lean = c.p("seats.lean"), [, thick] = c.arr("wedge.disc") as Vec2, [circle] = c.arr("joint.studs") as Vec2, hole = c.p("joint.hole") / 2, [ring, gw, gh] = c.arr("joint.ring") as Vec3, joint = (z1 + c.arr("bonnet.flange")[0]) / 2;
    const along = (f: Field) => turnedBy(f, 1, Math.PI / 2), land = thin * .62;
    const tube = both(along(spun([[0, -t0], [run / 2, -t0], [run / 2, t0], [pipe / 2, t1], [pipe / 2, half - (thin - land) * slope], [bore + land, half], [0, half]])), 0);
    const belly = ellipsoid([0, 0, -more / 2], [bx, pr + wall + more / 2, pr + wall + more / 2]), neck = oblong(nx / 2 + wall, (ny - nx) / 2, -more / 2, z0 + edge);      // down to the belly's middle, so that its lower edge stays out of the fillets
    const out = join(f1, join(f0, tube, belly, neck), rod([0, 0, z0], [0, 0, z1], wide / 2, edge));
    const pocket = join(0, rod([-px, 0, 0], [px, 0, 0], pr, pe / 3), block([-px, -pr, 0], [px, pr, nz + pe], pe / 3)), above = oblong(nx / 2, (ny - nx) / 2, nz, z1 * 2);
    const seat = both(rod([0, 0, 0], [Math.cos(lean) * (thick / 2 + sd + gap * 2), 0, -Math.sin(lean) * (thick / 2 + sd + gap * 2)], so / 2 + gap), 0);
    const hollow = join(f2, pocket, above), groove = groovedAt(ring / 2, gw / 2 + gap, joint, gh / 2 + gap), flats = c.arr("joint.nut")[0];
    const rails = both(block([-rail / 2, pr - deep, r0], [rail / 2, pr + wall / 2, r1], rail / 4), 1), holes = ringed(join(0, rod([circle / 2, 0, z0 - wall], [circle / 2, 0, z1 + wall], hole), rod([circle / 2, 0, z0 - wall], [circle / 2, 0, z0], flats * .67)), c.p("joint.count"), Math.PI / c.p("joint.count"));
    const f = join(0, cut(out, 0, hollow, rod([-half * 2, 0, 0], [half * 2, 0, 0], bore), seat, groove, holes), rails);
    return k.part("cast_paint", solidOf(k, f, { min: [-half, -wide / 2, -pr - wall - more], max: [half, wide / 2, z1], cell: thin * .47, fine: c.p("fits.gap") * .8 }));
  },

  C_seat_rings(c) {
    const k = c.kit, [ro, ri, d] = c.arr("seats.ring") as Vec3, [w, t] = c.arr("seats.facing") as Vec2, lean = c.p("seats.lean"), [, thick] = c.arr("wedge.disc") as Vec2, gap = c.p("fits.gap"), e = c.p("fits.edge"), [, raised] = c.arr("wedge.face") as Vec2;
    const n: Vec3 = [Math.cos(lean), 0, -Math.sin(lean)], p: Vec3 = mul(n, thick / 2 + gap), face = ringOf(k, ri / 2 + gap, ri / 2 + w, 0, t, BIG, e / 2), ring = turned(k, rounded([[ri / 2, t, 0], [ri / 2 + w + e, t, 0], [ro / 2, t + w / 2, e], [ro / 2, d - raised, e], [ri / 2, d - raised, e]]), BIG);
    const pair = (m: Mesh) => [1, -1].map((s) => s > 0 ? aim(k, m, p, n) : k.rotate(aim(k, m, p, n), [0, 0, 1], Math.PI));
    return [k.part("hard_facing", ...pair(face)), k.part("forged_steel", ...pair(ring))];
  },

  C_wedge(c) {
    const k = c.kit, [d, thick, slot, hub] = c.arr("wedge.disc") as number[] as [number, number, number, number], [fw, fh] = c.arr("wedge.face") as Vec2, [bx, by, b0, b1] = c.arr("wedge.boss") as number[] as [number, number, number, number], [sw, sn, s0, s1] = c.arr("wedge.slot") as number[] as [number, number, number, number], lean = c.p("seats.lean"), e = c.p("fits.edge"), [, ri] = c.arr("seats.ring") as Vec2;
    const n: Vec3 = [Math.cos(lean), 0, -Math.sin(lean)], back = thick / 2 - fh, R = d / 2;
    const discs = within(e, rod([-R, 0, 0], [R, 0, 0], R), both(behind(mul(n, back), n), 0)), between = cut(block([-slot / 2, -d, -d], [slot / 2, d, d], slot / 5), 0, rod([-d, 0, 0], [d, 0, 0], hub / 2));
    const boss = block([-bx / 2, -by / 2, b0], [bx / 2, by / 2, b1], e * 4), tee = join(0, block([-sw / 2, -d, s0], [sw / 2, d, s1], e), block([-sn / 2, -d, s1 - e * 2], [sn / 2, d, b1 * 2]));
    const dish = both(moved(turnedBy(rod([0, 0, -R], [0, 0, R], ri / 2 - fw - fh), 1, Math.PI / 2 + lean), mul(n, back + R - fh * 2)), 0);      // the middle of each face lies a little deeper
    const body = cut(cut(join(e * 6, discs, boss), e, between), e, tee, dish), span = thick / 2 + R * Math.sin(lean) + fh;
    const ring = aim(k, turned(k, rounded([[ri / 2 - e, -fh * 2], [ri / 2 + fw, -fh * 2], [ri / 2 + fw, 0, e / 2], [ri / 2 - e, 0, e / 2]]), BIG), mul(n, thick / 2), n);
    return [k.part("cast_steel", solidOf(k, body, { min: [-span, -R, -R], max: [span, R, b1], cell: thick / 18, fine: e / 5 })), k.part("hard_facing", ring, k.rotate(ring, [0, 0, 1], Math.PI))];
  },

  C_stem(c) {
    const k = c.kit, [z0, z1, z2, c0, c1, t0, top] = c.arr("stem.heights") as number[] as [number, number, number, number, number, number, number], [head, neck, cone] = c.arr("stem.head") as Vec3, r = c.p("stem.diameter") / 2, e = c.p("fits.edge"), pitch = c.p("stem.pitch"), s = new Skin(), n = SMALL;
    const line: Vec2[] = [[head / 2 - e, z0], [head / 2, z0 + e], [head / 2, z1 - e], [head / 2 - e, z1], [neck / 2, z1], [neck / 2, z2 - e], [r, z2 + e], [r, c0 - e * 2], [cone / 2, c0], [cone / 2, (c0 + c1) / 2], [r, c1 + e * 2]], [low, high] = s.lathe(line, n);
    s.fan(low, [0, 0, z0]); const t = thread(s, r, r - pitch / 2, pitch, Math.round(c.p("stem.lead") / pitch), 0, t0, top - e * 2, n); s.strip(high, t.low); const end = s.circle(r - e * 2, top, n); s.strip(t.high, end); s.fan(end, [0, 0, top]);
    return k.part("stainless", s.solid(k, 35));
  },

  C_gasket(c) {
    const k = c.kit, [d, w, h] = c.arr("joint.ring") as Vec3, z = (c.arr("body.flange")[1] + c.arr("bonnet.flange")[0]) / 2, b = h / 4;
    const oval = Array.from({ length: 10 }, (_, i): Vec2 => { const t = (i / 10) * TAU; return [d / 2 + (w / 2) * Math.cos(t), z + (h / 2 - b / 2) * Math.sin(t) + Math.sign(Math.round(Math.sin(t) * 10)) * b / 2]; });
    return k.part("soft_steel", turned(k, oval, BIG));
  },

  C_bonnet(c) {
    const k = c.kit, [z0, z1] = c.arr("bonnet.flange") as Vec2, [, , wide, edge] = c.arr("body.flange") as number[] as [number, number, number, number], [ro, ri, top] = c.arr("bonnet.throat").map((v: number, i: number) => i < 2 ? v / 2 : v) as Vec3, [b0, b1, bw] = c.arr("bonnet.bushing") as Vec3, [sx, s0, s1, sl, sh] = c.arr("bonnet.shoulders") as number[] as [number, number, number, number, number], [lx, lz, lg, lt, lr] = c.arr("bonnet.lugs") as number[] as [number, number, number, number, number], fil = c.p("bonnet.fillet"), gap = c.p("fits.gap"), e = c.p("fits.edge");
    const [circle] = c.arr("joint.studs") as Vec2, hole = c.p("joint.hole") / 2, [ring, gw, gh] = c.arr("joint.ring") as Vec3, joint = (z0 + c.arr("body.flange")[1]) / 2, dome = through(c.arr("bonnet.dome") as Vec2[]), hollow = through(c.arr("bonnet.hollow") as Vec2[]), count = c.p("joint.count"), r = c.p("stem.diameter") / 2;
    const [fx, fy] = c.arr("yoke.foot_bolts") as Vec2, shoulder = both(both(within(e * 2, block([-sx / 2, 0, z1], [sx / 2, s1, sh], e * 3), behind([0, s1, sl], [0, 1, -1])), 1), 0);
    const cheeks = both(both(join(0, rod([lx, lg, lz], [lx, lg + lt, lz], lr, e), within(e, block([ro - fil, lg, lz - lr * 2], [lx, lg + lt, lz + lr], e), behind([lx, 0, lz - lr], [1, 0, -1]))), 1), 0);
    const turn = c.p("yoke.turn"), casting = join(fil / 2, join(fil, spun([[0, z0], [wide / 2 - edge, z0], [wide / 2, z0 + edge], [wide / 2, z1 - edge], [wide / 2 - edge, z1], [0, z1]]), heap(dome, z0, top), turnedBy(shoulder, 2, turn)), turnedBy(cheeks, 2, turn));      // shoulders and lugs turn with the yoke and the gland
    const room = heap(hollow, z0 - wide, hollow.at(-1)![1]), groove = groovedAt(ring / 2, gw / 2 + gap, joint, gh / 2 + gap);
    const tapped = both(both(rod([fx, fy, sh - sl + z1], [fx, fy, sh * 2], c.arr("yoke.foot_bolts")[2] / 3), 1), 0);
    const f = cut(casting, 0, room, rod([0, 0, z0], [0, 0, top * 2], ri), rod([0, 0, z0], [0, 0, b0 + (b1 - b0) / 5], bw / 2 + gap), groove, ringed(rod([circle / 2, 0, 0], [circle / 2, 0, z1 * 2], hole), count, Math.PI / count), turnedBy(tapped, 2, turn));
    const bush = turned(k, rounded([[r + gap * 2, b0 + e * 2, 0], [cone(c) + e, b0, 0], [bw / 2, b0, e], [bw / 2, b0 + (b1 - b0) / 5 - gap, 0], [ri - gap, b0 + (b1 - b0) / 5 - gap, 0], [ri - gap, b1, e], [r + gap * 2, b1, e]]), HAND);
    const pin = around(k, aim(k, k.merge(...[1, -1].map((s) => k.translate(k.cylinder(lr / 2, lt / 3, { segments: 14 }), [0, 0, s * (lg + lt + gap) - (s < 0 ? lt / 3 : 0)]))), [lx, 0, lz], [0, 1, 0]), 2);
    return [k.part("cast_paint", solidOf(k, f, { min: [-wide / 2, -wide / 2, z0], max: [wide / 2, wide / 2, top], cell: wide / 88, fine: gap * .8 })), k.part("trim_steel", bush), k.part("stud_steel", k.rotate(pin, [0, 0, 1], turn))];
  },

  C_bonnet_studs(c) {
    const [circle, d, z0, z1] = c.arr("joint.studs") as number[] as [number, number, number, number], [flats, high] = c.arr("joint.nut") as Vec2, seat = c.arr("bonnet.flange")[1] + c.p("fits.gap"), n = c.p("joint.count");
    return c.kit.part("stud_steel", around(c.kit, c.kit.translate(bolt(c, d / 2, z0, z1, flats, high, seat), [circle / 2, 0, 0]), n, Math.PI / n));
  },
  C_lower_nuts(c) {
    const k = c.kit, [circle, d] = c.arr("joint.studs") as Vec2, [flats, high] = c.arr("joint.nut") as Vec2, under = c.arr("body.flange")[0] - c.p("fits.gap"), n = c.p("joint.count"), s = new Skin(), e = c.p("fits.edge");
    const at = (f: number, z: number) => s.loop(Array.from({ length: 6 }, (_, i) => polar(f / Math.sqrt(3), (i / 6) * TAU, z))), hole = [under, under - high].map((z) => s.circle(d / 2 + c.p("fits.gap"), z, 12)), L = [at(flats, under), at(flats, under - high + c.p("joint.chamfer")), at(flats - e * 4, under - high)];
    s.zip(hole[0]!, L[0]!); s.strip(L[0]!, L[1]!); s.strip(L[1]!, L[2]!); s.zip(hole[1]!, L[2]!); s.strip(hole[0]!, hole[1]!);
    return k.part("stud_steel", around(k, k.translate(s.solid(k), [circle / 2, 0, 0]), n, Math.PI / n));
  },

  C_packing(c) {
    const k = c.kit, [n, braided] = c.arr("packing.rings") as Vec2, [h, z] = c.arr("packing.size") as Vec2, ro = c.arr("bonnet.throat")[1] / 2 - c.p("fits.gap"), ri = c.p("stem.diameter") / 2 + c.p("fits.gap"), e = c.p("fits.edge");
    const rings = Array.from({ length: n }, (_, i) => ringOf(k, ri, ro, z + i * h + c.p("fits.gap") / 2, z + (i + 1) * h - c.p("fits.gap") / 2, HAND, e)), soft = (i: number) => i < braided || i >= n - braided;
    return [k.part("graphite_braid", ...rings.filter((_, i) => soft(i))), k.part("graphite", ...rings.filter((_, i) => !soft(i)))];
  },

  C_gland(c) {
    const k = c.kit, [z0, z1, cw, z2] = c.arr("gland.tube") as number[] as [number, number, number, number], [fl, fw, f0, f1, fh] = c.arr("gland.flange") as number[] as [number, number, number, number, number], [bd, slot, eye, top, flats, high] = c.arr("gland.bolts") as number[] as [number, number, number, number, number, number], [lx, lz, lg] = c.arr("bonnet.lugs") as Vec3, ri = c.p("stem.diameter") / 2 + c.p("fits.slide") / 2, ro = c.arr("bonnet.throat")[1] / 2 - c.p("fits.gap"), gap = c.p("fits.gap"), e = c.p("fits.edge");
    const tube = turned(k, rounded([[ri, z0, 0], [ro, z0, e], [ro, z1, 0], [cw / 2, z1, e], [cw / 2, z2 - gap, e], [ri, z2 - gap, e]]), HAND);
    const plan = join(fw / 4, rod([0, 0, f0], [0, 0, f1], fw / 2, e * 2), both(rod([lx, 0, f0], [lx, 0, f1], fl / 2 - lx, e * 2), 0), block([-lx, -(fl / 2 - lx), f0], [lx, fl / 2 - lx, f1], e * 2));
    const slots = both(join(0, rod([lx, 0, 0], [lx, 0, f1 * 2], slot / 2), block([lx, -slot / 2, 0], [fl, slot / 2, f1 * 2])), 0);
    const plate = solidOf(k, cut(within(0, plan, block([-fl, -fl, f0], [fl, fl, f1])), e, rod([0, 0, 0], [0, 0, f1 * 2], fh / 2), slots), { min: [-fl / 2, -fw / 2, f0], max: [fl / 2, fw / 2, f1], cell: (f1 - f0) / 8, fine: gap });
    const one = (): Mesh => { const shank = bolt(c, bd / 2, lz + eye * .8, top, flats, high, f1 + gap * 4), washer = ringOf(k, bd / 2 + gap, flats * .62, f1 + gap, f1 + gap * 4, SMALL), ring = aim(k, turned(k, rounded([[0, -lg + gap * 2], [eye, -lg + gap * 2, e], [eye, lg - gap * 2, e], [0, lg - gap * 2]]), SMALL), [0, 0, lz], [0, 1, 0]); return k.merge(shank, washer, ring); };
    return [k.part("trim_steel", tube), k.part("forged_steel", plate), k.part("stud_steel", around(k, k.translate(one(), [lx, 0, 0]), 2))];
  },

  C_yoke(c) {
    const k = c.kit, [y0, y1, ax, web] = c.arr("yoke.arms") as number[] as [number, number, number, number], [f0, f1, fx] = c.arr("yoke.feet") as Vec3, [bx, by, flats, high] = c.arr("yoke.foot_bolts") as number[] as [number, number, number, number], [p0, p1, pd, ph] = c.arr("yoke.plate") as number[] as [number, number, number, number], [rd, deep] = c.arr("yoke.recess") as Vec2, [circle, bd, bf, bh] = c.arr("yoke.plate_bolts") as number[] as [number, number, number, number], n = c.p("yoke.plate_bolt_count"), e = c.p("fits.edge"), gap = c.p("fits.gap"), r = c.p("bonnet.fillet"), [, , s1] = c.arr("bonnet.shoulders") as Vec3;
    const arm = cut(block([-ax / 2, y0, f0], [ax / 2, y1, p1 - e], e * 4), e * 2, block([-ax / 2 + web / 2, y0 + web, f1 + r], [ax / 2 - web / 2, y1 * 2, p0 - r], e * 4));      // an open section: two edges and a web
    const body = within(0, join(r, both(join(r, arm, block([-fx / 2, y0 - e, f0], [fx / 2, s1, f1], e * 2)), 1), rod([0, 0, p0], [0, 0, p1 * 2], pd / 2)), block([-pd, -pd, f0], [pd, pd, p1]));
    const foot = both(both(rod([bx, by, 0], [bx, by, p0], flats / 3), 1), 0), spot = both(both(rod([bx, by, f1 - e / 2], [bx, by, f1 + high * 2], flats * .68), 1), 0);
    const bolted = ringed(rod([circle / 2, 0, p0 - deep * 4], [circle / 2, 0, p1 * 2], bd / 2 + e / 3), n, Math.PI / n), under = ringed(rod([circle / 2, 0, p0 - bh * 2], [circle / 2, 0, p0], bf * .6), n, Math.PI / n);      // level with the plate: it takes away only the fillet of the arms, for the heads
    const f = cut(body, 0, rod([0, 0, p0 / 2], [0, 0, p1 * 2], ph / 2), spun([[0, p1 - deep], [rd / 2, p1 - deep], [rd / 2, p1 - e * 2], [rd / 2 + e * 2, p1], [rd / 2 + e * 2, p1 * 2], [0, p1 * 2]]), foot, spot, bolted, under);
    const bolts = k.merge(...[1, -1].flatMap((s) => [1, -1].map((t) => k.translate(k.merge(k.translate(hex(k, flats, high), [0, 0, f1 - e / 2 + gap]), k.translate(k.cylinder(flats / 3 - gap, f1 - f0, { segments: 14 }), [0, 0, f0 + gap - e / 2])), [s * bx, t * by, 0]))));
    const plate = around(k, k.translate(k.merge(k.translate(k.rotate(hex(k, bf, bh), DOWN, Math.PI), [0, 0, p0 - gap]), k.translate(k.cylinder(bd / 2, p1 - p0 - e, { segments: 12 }), [0, 0, p0 - gap])), [circle / 2, 0, 0]), n, Math.PI / n);
    return [k.part("cast_paint", solidOf(k, f, { min: [-pd / 2, -s1 - e, f0], max: [pd / 2, s1 + e, p1], cell: c.p("yoke.cell"), fine: gap * .7 })), k.part("stud_steel", bolts, plate)];
  },
};

const cone = (c: Ctx) => c.arr("stem.head")[2] / 2;
/** A threaded bar with one nut on it, sitting on the height `seat`. */
function bolt(c: Ctx, r: number, z0: number, z1: number, flats: number, high: number, seat: number): Mesh {
  const s = new Skin(), n = 14, e = c.p("fits.edge"), at = (f: number, z: number) => s.loop(Array.from({ length: 6 }, (_, i) => polar(f / Math.sqrt(3), (i / 6) * TAU, z)));
  const low = s.lathe([[r - e, z0], [r, z0 + e], [r, seat]], n), up = s.lathe([[r, seat + high], [r, z1 - e], [r - e, z1]], n), L = [at(flats, seat), at(flats, seat + high - c.p("joint.chamfer")), at(flats - e * 4, seat + high)];
  s.fan(low[0], [0, 0, z0]); s.zip(low[1], L[0]!); s.strip(L[0]!, L[1]!); s.strip(L[1]!, L[2]!); s.zip(L[2]!, up[0]); s.fan(up[1], [0, 0, z1]);
  return s.solid(c.kit);
}
