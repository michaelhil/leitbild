// The pump below the motor: casing, internals, seals, coupling, stand, small pipes, supports. Heights come from params/stack.toml,
// every other size from params/pump.toml. Every part is made of closed solids that touch their neighbours or keep a small gap.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { type Vec2, type Vec3, add, mul, norm } from "../../../generator/math.ts";
import { type Corner, type Holes, Skin, TAU, aim, around, bends, bezier, bolts, cellPlate, eyePlate, hex, holeWalls, holedRing, mix, pipe, polar, ringOf, rounded, smooth, turned } from "../../../generator/skin.ts";
import { blockBranch, cast, roundBranch } from "../../../generator/casting.ts";
import { bladeRow } from "../../../generator/blades.ts";
import { drum } from "../../../generator/drum.ts";

const BIG = 80, MID = 56, HAND = 44, SMALL = 36, INSIDE = 32;   // points round a ring: the large ones (a multiple of twice the 20 studs), the wide internals, seals and coupling, the shaft, rings hidden in a housing
const span = (c: Ctx, key: string) => c.arr(`stack.${key}`) as Vec2;
const studHoles = (c: Ctx, radius: number, depth?: number): Holes => ({ count: c.p("studs.count"), pitch: c.p("studs.circle") / 2, radius, depth, sides: 10 });
const line = (c: Ctx, key: string, size: number) => (c.arr(key) as Vec2[]).map(([r, z]): Vec2 => [r * size, z * size]);
const onCurve = (p: Vec2[]) => (t: number): Vec2 => { const s = 1 - t, w = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t]; return [w.reduce((v, q, i) => v + q * p[i][0], 0), w.reduce((v, q, i) => v + q * p[i][1], 0)]; };
/** Height of the impeller hub's lower face, where its nut comes. */
const hubFoot = (c: Ctx) => span(c, "impeller")[0] + (c.arr("impeller.hub_line") as Vec2[])[0][1] * (c.p("impeller.diameter") / 2) - c.p("fits.edge");
/** Radius of the shaft at a height above the suction end, on its upper and lower tapers. */
const shaftAt = (c: Ctx, which: "lower" | "upper", z: number) => {
  const [a, b] = c.arr(`shaft.${which}_taper`) as Vec2, [from, to] = which === "lower" ? [hubFoot(c), span(c, "impeller")[1]] : [span(c, "coupling_half")[0], span(c, "shaft")[1]];
  return mix(a, b, (z - from) / (to - from));
};

/** One half of the coupling guard, a half turn from the other. It hangs from a ring on rods under the motor's lower bearing, so that nothing
 *  stands in the way when it is taken out sideways. */
function guardHalf(c: Ctx, turn: number) {
  const k = c.kit, R = c.p("guard.radius"), t = c.p("guard.sheet"), [z0, z1] = c.arr("guard.heights") as Vec2, [slots, tiers] = c.arr("guard.slots") as Vec2, [slat, rail] = c.arr("guard.bars") as Vec2, bar = c.p("guard.rolled"), [lip, gap] = c.arr("guard.joint") as Vec2, [off, at, , tab, thick, flats] = c.arr("guard.hangers") as number[], fit = c.p("fits.slide");
  const cols = 2 * slots + 1, rows = 2 * tiers + 1, half = Math.PI / 2 - gap / R, way = 2 * half * R, slot = (way - (slots + 1) * slat) / slots, tall = (z1 - z0 - (tiers + 1) * rail) / tiers;
  const a = (i: number) => -half + (Math.ceil(i / 2) * slat + Math.floor(i / 2) * slot) / R, z = (j: number) => z0 + Math.ceil(j / 2) * rail + Math.floor(j / 2) * tall;
  const sheet = cellPlate(k, cols, rows, (i, j) => i % 2 === 0 || j % 2 === 0, (i, j, d) => polar(R + d * (j && j < rows ? t : t + bar), a(i), z(j)));   // rolled outward at both ends
  // the two long edges have a lip
  const edge = (sg: number) => { const m = k.place(k.box(lip, t, z1 - z0 - 2 * rail), [R + t + fit + lip / 2, 0, z0 + rail]); return k.rotate(k.translate(m, [0, -sg * t, 0]), [0, 0, 1], sg * (half + fit)); };
  // two lugs at its upper end, each with the nut of its rod under it
  const lug = k.merge(k.place(k.box(tab, tab, thick), [R + t + bar + fit + tab / 2, 0, z1 - thick]), k.place(hex(k, flats, flats / 2), [at, 0, z1 - thick - flats / 2])), one = k.merge(sheet, edge(1), edge(-1), ...[-off, off].map((q) => k.rotate(lug, [0, 0, 1], q)));
  return k.part("paint_guard", k.rotate(one, [0, 0, 1], c.p("guard.azimuth") + turn));
}

/** The small pipes leave the stand by two openings opposite each other: the two with cooling water by one, the injected water and the
 *  leak-off by the other. */
function smallPipes(c: Ctx, which: "cooling" | "seal water") {
  const k = c.kit, zf = c.p("stack.flange_top"), [high, side, valveAt, end] = c.arr("pipes.run") as number[], level = high - zf, e = c.p("fits.edge"), fit = c.p("fits.slide"), bend = c.p("pipes.bend"), [leak, start] = c.arr("pipes.rise") as Vec2, tall = leak - zf, pipes: Mesh[] = [], flanges: Mesh[] = [], dark: Mesh[] = [];
  /** A flange with its bolts round a pipe of radius r, its face at p looking along d. */
  const flange = (p: Vec3, d: Vec3, r: number, n: number) => { const [wide, t] = (c.arr("pipes.flange") as Vec2), R = r * wide; return aim(k, k.translate(k.merge(ringOf(k, r + fit, R, 0, t, n ? 18 : 12), ...(n ? [bolts(k, n, (R + r) / 2, 0, r * 0.5, t / 2, { down: true, start: Math.PI / n })] : [])), [0, 0, -t]), p, d); };
  /** A small valve round the pipe at p: body, bonnet, stem and hand wheel, the stem along `up`. */
  const valve = (p: Vec3, d: Vec3, up: Vec3, r: number) => {
    const [len, wide, body, neck, stem, wheel, bonnet, low, high] = (c.arr("pipes.valve") as number[]).map((v) => v * r), y = norm(up), x = norm(d), z: Vec3 = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    dark.push(aim(k, turned(k, rounded([[r + fit, -len / 2], [wide, -len / 2], [wide, -len / 3], [body, -len / 4, e], [body, len / 4, e], [wide, len / 3], [wide, len / 2], [r + fit, len / 2]]), 16), p, d));
    const s = new Skin(), at = (q: number, a: number, h: number): Vec3 => add(p, add(add(mul(x, q * Math.cos(a)), mul(z, q * Math.sin(a))), mul(y, h))), rim = 12, round = (q: number, h: number | null) => s.loop(Array.from({ length: rim }, (_, i) => { const a = (i / rim) * TAU; return at(q, a, h ?? Math.sqrt(body * body - (q * Math.sin(a)) ** 2) + fit * 4); }));
    const L = [round(neck, null), round(neck, low), round(bonnet, low), round(bonnet, high), round(neck / 2, high), round(neck / 2, stem)]; L.forEach((l, i) => { if (i) s.strip(L[i - 1], l); });
    s.fan(L[0], at(0, 0, body + fit * 4)); s.fan(L.at(-1)!, at(0, 0, stem)); dark.push(s.solid(k));
    const tr = wheel / 9, hr = wheel / 4, torus = turned(k, Array.from({ length: 6 }, (_, i): Vec2 => [wheel + tr * Math.cos((i / 6) * TAU), tr * Math.sin((i / 6) * TAU)]), 18, { crease: 80 }), hub = k.cylinder(hr, tr * 2, { segments: 8 }), spoke = k.place(k.box(wheel - tr - hr, tr, tr), [(wheel - tr + hr) / 2, 0, -tr / 2]);
    dark.push(aim(k, k.merge(torus, k.translate(hub, [0, 0, -tr]), around(k, spoke, 3)), at(0, 0, stem + tr), y));
  };
  const run = (name: string, dir: number, sg: number, first: Vec3[], face: Vec3) => {   // dir: the side of the opening it leaves by; sg: the corner
    const [r, wall] = c.arr(`pipes.${name}`) as Vec2, x = sg * side, far: Vec3 = [x, dir * end, level], path = bends([...first, [x, first.at(-1)![1], level], far], bend, 4), up = norm([sg, 0, 1]);
    pipes.push(pipe(k, path, r, r - wall, 10)); flanges.push(flange(first[0], face, r, 0), flange(far, [0, dir, 0], r, 4)); valve([x, dir * valveAt, level], [0, dir, 0], up, r);
  };
  const y = Math.sqrt(start * start - side * side), down: Vec3 = [0, 0, -1];
  if (which === "cooling") { run("cooling", 1, 1, [[side, y, 0]], down); run("cooling", 1, -1, [[-side, y, 0]], down); return [k.part("pipe_steel", pipes, flanges), k.part("dark_fitting", dark)]; }
  run("injection", -1, 1, [[side, -y, 0]], down);
  const R = c.p("seals.housing") / 2, a = Math.atan2(-y, -side), n: Vec3 = [Math.cos(a), Math.sin(a), 0];   // the leak-off starts on the side of the first seal's housing
  run("leak_off", -1, -1, [add(mul(n, R + fit * 2), [0, 0, tall]), add(mul(n, start), [0, 0, tall])], mul(n, -1));
  return [k.part("pipe_steel", pipes, flanges), k.part("dark_fitting", dark)];
}

export const components: GroupModule["components"] = {
  C_casing(c) {
    const s = new Skin(), zt = c.p("stack.casing_top"), [reach, zc] = span(c, "discharge"), e = c.p("casing.edge"), R = c.p("casing.width") / 2, Ri = c.p("casing.cavity_width") / 2, bore = c.p("casing.bore") / 2;
    const [rn, hn] = c.arr("casing.neck") as Vec2, zn = zt - hn, [ease0, ease1] = c.arr("casing.shoulder_ease") as Vec2, deep = c.p("casing.bowl_depth"), [blendN, blendF, blendC] = c.arr("casing.blends") as Vec3;
    const ri = c.p("casing.suction_bore") / 2, di = c.p("casing.discharge_bore") / 2, [ws, wd] = c.arr("casing.nozzle_walls") as Vec2, thick = c.p("casing.nozzle_root"), [land, bevel] = c.arr("casing.weld_end") as Vec2;
    const [rootS, taperS, hs] = c.arr("casing.suction_steps") as Vec3, [rootD, taperD] = c.arr("casing.discharge_steps") as Vec2, low = c.p("casing.bowl_to_nozzle") * R;
    // outside, from the top edge down: neck, shoulder, lower half of the bowl, then into the suction nozzle
    const NECK = 2, SHOULDER = 6, BOWL = 8, seg = 6 * c.p("studs.count");
    const upper: Vec2[] = [[rn - e, zt], ...Array.from({ length: NECK + 1 }, (_, i): Vec2 => [rn, mix(zt - e, zn, i / NECK)]), ...bezier([[rn, zn], [rn, mix(zn, zc, ease0)], [R, mix(zc, zn, ease1)], [R, zc]], SHOULDER).slice(1)];
    const a1 = Math.acos(low / R), bowl = Array.from({ length: BOWL }, (_, i): Vec2 => { const a = ((i + 1) / BOWL) * a1; return [R * Math.cos(a), zc - deep * Math.sin(a)]; });
    const end = bowl.at(-1)!, dir = norm([-R * Math.sin(a1), -deep * Math.cos(a1), 0]), l = Math.hypot(end[0] - ri - ws - thick, end[1] - rootS) / 2, ro = ri + ws;
    const into = bezier([end, [end[0] + dir[0] * l, end[1] + dir[1] * l], [ro + thick, rootS + l], [ro + thick, rootS]], 6).slice(1), profile = [...upper, ...bowl], equator = upper.length - 1;
    const waist = (u: number) => di + wd + thick * (1 - smooth(rootD, taperD, u)), nozzle = roundBranch(0, zc, waist, [...[3, 4, 5].map((i): Vec2 => { const u = mix(rootD, taperD, i / 5); return [u, waist(u)]; }), [reach - bevel, di + wd], [reach, di + land]], { half: seg / 10, rows: [NECK, profile.length - 1], blend: blendN, between: 4 });
    const [fw, fh, haunch, gap, fc] = c.arr("casing.foot") as number[], fr = c.p("casing.foot_reach"), top = zt - gap, [h0, h1] = c.arr("casing.haunch") as Vec2;
    const feet = (c.arr("casing.foot_angles") as number[]).map((a) => blockBranch(a, fw, top, (u) => top - fh - haunch * (1 - smooth(h0, h1, u)), fc, [[h1, 0], [fr - e, 0], [fr, e], [fr, fc]], { half: 5, rows: [1, equator - 1], blend: blendF, between: 4 }));
    const out = cast(s, profile, seg, [nozzle, ...feet], { body: [...profile, ...into, [ro + thick, 0]] });
    const half = seg / 2, stem = s.lathe([...into, [ro + thick, taperS], [ro, hs], [ro, bevel], [ri + land, 0]], half);
    s.zip(out.last, stem[0]);
    out.ends.slice(1).forEach((L) => s.fan(L, mul(L.reduce((v, i) => add(v, s.pts[i]), [0, 0, 0] as Vec3), 1 / L.length)));
    // inside, from the bore down: roof and floor of the cavity are two half ellipses; the diffuser's bell stands in the seat
    const [up, down] = c.arr("casing.cavity_heights") as Vec2, [seatR, seat0, seat1] = c.arr("casing.seat") as Vec3, ROOF = 5, FLOOR = 7;
    const b0 = Math.acos((bore + e * 2) / Ri), b1 = Math.acos((seatR + e) / Ri), cavity = [...Array.from({ length: ROOF }, (_, i): Vec2 => { const a = b0 * (1 - i / ROOF); return [Ri * Math.cos(a), zc + up * Math.sin(a)]; }), ...Array.from({ length: FLOOR + 1 }, (_, i): Vec2 => { const a = (b1 * i) / FLOOR; return [Ri * Math.cos(a), zc - down * Math.sin(a)]; })];
    const roof: Vec2 = [bore, cavity[0][1] + e * 2], inner = [roof, ...cavity];
    const hole = roundBranch(0, zc, () => di, [[Ri + blendC, di], [reach, di]], { half: 5, rows: [1, inner.length - 2], blend: blendC, between: 3 });
    const hollow = cast(s, inner, half, [hole], { body: [[bore, zt], ...inner] });
    const throat = s.lathe([[seatR, seat1 - e], [seatR, seat0], [ri, seat0], [ri, 0]], half), mouth = s.lathe([[bore + e / 2, zt], [bore, zt - e / 2], roof], half);
    s.strip(hollow.last, throat[0]); s.strip(throat[1], stem[1]);
    s.zip(out.ends[0], hollow.ends[0], (p) => Math.atan2(p[2] - zc, p[1]));
    // the top face with the threaded holes of the main studs
    const ring = s.circle(bore + e * 2, zt, seg); s.zip(mouth[0], ring);
    holeWalls(s, holedRing(s, ring, out.first, zt, studHoles(c, c.p("studs.size") / 2 + c.p("fits.thread"))), null, zt - span(c, "studs")[0] + e / 2);
    return c.kit.part("cast_stainless", s.solid(c.kit));
  },

  C_supports(c) {
    const k = c.kit, H = c.p("stack.casing_top") - (c.arr("casing.foot") as number[])[3] - (c.arr("casing.foot") as number[])[1] - c.p("stack.floor"), [plate, tp, pr, ph] = c.arr("supports.base") as number[], [lug, tl, tongue, gap] = c.arr("supports.eyes") as number[];
    const [ro, wall, neck] = c.arr("supports.column") as Vec3, [flats, nut] = c.arr("supports.bolts") as Vec2, fit = c.p("fits.slide"), arc = (sg: number) => Array.from({ length: 8 }, (_, i): Vec2 => [sg * (lug / 2) * Math.cos((i / 7) * Math.PI), sg * (lug / 2) * Math.sin((i / 7) * Math.PI)]);
    // one hinge with its pin at the origin, base plate below, the column's eye above
    const upright = (m: Mesh, y: number) => k.translate(k.rotate(m, [1, 0, 0], Math.PI / 2), [0, y, 0]), eye = (o: Vec2[], t: number, y: number) => upright(eyePlate(k, o, [0, 0], pr + fit, t, 12), y + t / 2);
    const fork = tongue / 2 + gap + tl / 2, foot: Vec2[] = [[-lug / 2, tp - ph], [lug / 2, tp - ph], ...arc(1)], head: Vec2[] = [[lug / 2, neck - tp], [-lug / 2, neck - tp], ...arc(-1)];
    const corner = plate / 2 - flats, pins = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => k.translate(hex(k, flats, nut), [x * corner, y * corner, tp - ph]));
    const hinge = (nuts: Mesh[], bevel: number) => k.merge(k.translate(k.box(plate, plate, tp, { bevel }), [0, 0, -ph]), ...nuts, eye(foot, tl, fork), eye(foot, tl, -fork), eye(head, tongue, 0), upright(k.cylinder(pr, 2 * (fork + tl), { segments: 12 }), fork + tl), k.translate(k.cylinder(ro + tp / 4, tp, { segments: 18 }), [0, 0, neck - tp]));
    const [ns, nh, rw, tw, rs, up] = c.arr("supports.foot_nut") as number[], z0 = ph + neck, one = k.merge(k.translate(hinge(pins, tp / 8), [0, 0, ph]), k.translate(k.rotate(hinge([], 0), [1, 0, 0], Math.PI), [0, 0, H - ph]), k.translate(k.tube(ro, ro - wall, H - 2 * z0, { segments: 24 }), [0, 0, z0]),
      k.translate(k.merge(k.cylinder(rw, tw, { segments: 20 }), k.translate(hex(k, ns, nh), [0, 0, tw]), k.translate(k.cylinder(rs, up, { segments: 12, bevel: up / 6 }), [0, 0, tw + nh])), [0, 0, H + (c.arr("casing.foot") as number[])[1]]));
    return k.part("paint_stand", (c.arr("casing.foot_angles") as number[]).map((a) => k.rotate(k.translate(one, [c.p("supports.radius"), 0, 0]), [0, 0, 1], a)));
  },

  C_impeller(c) {
    const s = new Skin(), D = c.p("impeller.diameter") / 2, [z0, z1] = span(c, "impeller"), h = z1 - z0, hub = line(c, "impeller.hub_line", D), tip = line(c, "impeller.tip_line", D), [boss, rise, rim] = c.arr("impeller.boss") as Vec3, e = c.p("fits.edge"), fit = c.p("fits.slide");
    const row = bladeRow(s, { count: c.p("impeller.blades"), low: onCurve(hub), high: onCurve(tip), angles: c.arr("impeller.blade_angles") as [Vec2, Vec2], turn: -1, thickness: c.p("impeller.blade_thickness"), along: 12, across: 3, between: 10, free: true });
    const [r0, n0] = hub[0], zf = hubFoot(c) - z0, bore = shaftAt(c, "lower", z0 + zf) + fit, face = s.lathe([[r0, zf + e / 2], [r0 - e / 2, zf], [bore, zf]], MID);
    s.zip(row.low[0], face[0]);
    // the nut that holds it on the taper is the rounded nose under the hub
    const thread = c.p("impeller.nut") + fit, end = span(c, "shaft")[0] - z0 - fit, cap = (c.arr("impeller.nose") as Vec2[]).map(([r, z]): Vec2 => [r * r0, z * n0]);
    const nut = turned(c.kit, [[0, cap.at(-1)![1] - e / 2], ...cap.toReversed(), [cap[0][0], zf - fit], [thread, zf - fit], [thread, end], [0, end]], SMALL);
    const [r1, n1] = hub[3], wide = Math.max(D, r1) - e / 2;
    const back = s.lathe(rounded([[mix(r1, wide, 0.5), n1 + e], [wide, n1 + 2 * e, e], [wide, n1 + rim, e], [boss, n1 + rim + e, rise], [boss, h, e], [shaftAt(c, "lower", z1) + fit, h]], false), MID);
    s.zip(row.low[1], back[0]); s.strip(back[1], face[1]);
    return [c.kit.part("cast_stainless", s.solid(c.kit, 42)), c.kit.part("machined_steel", nut)];
  },

  C_diffuser(c) {
    const s = new Skin(), R = c.p("casing.bore") / 2, z0 = span(c, "impeller")[0], low = line(c, "diffuser.low_line", R), high = line(c, "diffuser.high_line", R), e = c.p("fits.edge"), run = c.p("impeller.clearance"), D = c.p("impeller.diameter") / 2, tip = onCurve(line(c, "impeller.tip_line", D));
    const row = bladeRow(s, { count: c.p("diffuser.vanes"), low: onCurve(low), high: onCurve(high), angles: [c.arr("diffuser.vane_angles") as Vec2, c.arr("diffuser.vane_angles") as Vec2], turn: 1, thickness: c.p("diffuser.vane_thickness"), along: 8, across: 1, between: 4, free: false });
    const ro = R - c.p("fits.bore"), top = span(c, "barrier")[0] - z0, [seatR, seat0] = c.arr("casing.seat") as Vec3, ri = c.p("casing.suction_bore") / 2, bottom = seat0 - z0 + e, inner = D + run + e / 4, wall = c.p("diffuser.wall");
    const [lip0, lip1] = c.arr("diffuser.lips") as Vec2, bell = (c.arr("diffuser.bell") as Vec2[]).map(([r, z]): Vec2 => [mix(tip(0)[0] + run, ri, r), z * bottom]), skirt = (c.arr("diffuser.outside") as Corner[]).map(([r, z, f]): Corner => [r * R, z * R, f]);
    const ring = s.lathe([[inner + e / 4, lip0 + e / 2], ...[3, 2, 1, 0].map((i): Vec2 => { const p = tip(i / 3); return [p[0] + run, p[1]]; }), ...bell, [ri, bottom], [seatR - run, bottom], ...rounded(skirt, false, undefined, Math.PI / 6), [ro - e, low[3][1] - wall], [ro, low[3][1] - wall + e], [ro, low[3][1] - e / 2]], MID);
    s.zip(row.low[0], ring[0]); s.zip(row.low[1], ring[1]);
    const plate = s.lathe([[inner + e / 4, lip1 - e / 2], [inner, lip1], [inner, top - e], [inner + e, top], [ro - e, top], [ro, top - e], [ro, high[3][1] + e / 2]], MID);
    s.zip(row.high![0], plate[0]); s.zip(row.high![1], plate[1]);
    return c.kit.part("cast_stainless", s.solid(c.kit));
  },

  C_thermal_barrier(c) {
    const k = c.kit, [z0, z1] = span(c, "barrier"), h = z1 - z0, rs = (c.arr("shaft.journals") as Vec3)[0], bore = rs + c.p("fits.running"), [tf, sleeve, rp, tp] = c.arr("barrier.body") as number[], e = c.p("fits.edge"), [lip] = c.arr("shaft.backseat") as Vec2, ro = c.p("casing.bore") / 2 - c.p("fits.bore");
    const plates = [ringOf(k, bore, ro, 0, tf, MID, e), turned(k, rounded([[bore, h - tp], [rp, h - tp, e], [rp, h, e], [lip + e, h], [bore, h - (lip + e - bore)]]), MID)];
    // the sleeve between the plates, with openings low and high
    const [n, every, wide, off, high] = c.arr("barrier.openings") as number[], z = [tf, tf + off, tf + off + high, h - tp - off - high, h - tp - off, h - tp];
    const body = [...plates, cellPlate(k, n, z.length - 1, (i, j) => j % 2 === 0 || i % every >= wide, (i, j, d) => polar(d ? sleeve : bore, (i / n) * TAU, z[j]), true)];
    const [turns, rc, curl] = c.arr("barrier.coil") as Vec3, from = tf + rc * 2, to = h - tp - rc * 2, coils = (c.arr("barrier.coil_radii") as number[]).map((r, q) => {
      const n = q ? 10 : 20, path = Array.from({ length: turns * n + 1 }, (_, i): Vec3 => polar(r, (i / n) * TAU, mix(from, to, i / (turns * n))));
      const up = bends([path.at(-2)!, path.at(-1)!, [r, 0, h - tp]], curl, 2), down = bends([[r, 0, tf], path[0], path[1]], curl, 2);
      return k.tubePath([...down, ...path.slice(2, -2), ...up], rc, { segments: q ? 5 : 6, crease: 80 });   // both ends go into the plates
    });
    return [k.part("forged_steel", body), k.part("pipe_steel", coils)];
  },

  C_pump_bearing(c) {
    const k = c.kit, [z0, z1] = span(c, "bearing"), h = z1 - z0, r = (c.arr("shaft.journals") as Vec3)[1] + c.p("fits.running") / 2, [liner, ball, ro] = c.arr("bearing.rings") as Vec3, fit = c.p("fits.slide"), e = c.p("fits.edge") / 2;
    const arc = (q: number): Vec2[] => Array.from({ length: 5 }, (_, i) => { const z = (i / 4) * h; return [Math.sqrt(q * q - (z - h / 2) ** 2), z]; });   // the ball seat, centred at half height
    return [k.part("seal_face", ringOf(k, r, liner, 0, h, 32)), k.part("forged_steel", turned(k, [[liner + fit, 0], ...arc(ball), [liner + fit, h]], 32), turned(k, [...arc(ball + fit * 2), [ro, h], [ro, 0]], 32))];
  },

  C_main_flange(c) {
    const z0 = c.p("stack.casing_top"), h = c.p("stack.flange_top") - z0, H = c.p("stack.flange_rim") - z0, R = c.p("flange.diameter") / 2, low = c.p("flange.lower"), [well, round] = c.arr("flange.well") as Vec2, [b0, b1] = span(c, "barrier"), e = c.p("fits.edge"), chamfer = c.p("flange.edge"), [ri, lip] = c.arr("flange.bore") as Vec2, inside = c.p("flange.spigot_bore"), ro = c.p("casing.bore") / 2 - c.p("fits.bore") / 2, seat = span(c, "bearing")[0] - z0, foot = b0 + (c.arr("barrier.body") as number[])[0] - z0;
    const profile = rounded([[low, 0, e], [low, h], [R, h, chamfer], [R, H, chamfer], [well, H, chamfer], [well, h, round], [ri, h, e], [ri, seat], [lip, seat], [lip, b1 - z0 + e], [inside, b1 - z0 + e], [inside, foot, e], [ro, foot, e], [ro, 0]]);
    return c.kit.part("forged_steel", turned(c.kit, profile, BIG, { holes: studHoles(c, c.p("flange.stud_hole") / 2) }));
  },

  C_main_studs(c) {
    const k = c.kit, [z0, z1] = span(c, "studs"), r = c.p("studs.size") / 2, zn = c.p("stack.stand_foot") - z0, [flats, high] = c.arr("studs.nut") as Vec2, e = c.p("fits.edge"), n = 12, s = new Skin();
    const hexLoop = (f: number, z: number) => s.loop(Array.from({ length: 6 }, (_, i) => polar(f / Math.sqrt(3), (i / 6) * TAU, z))), t = zn, top = t + high, chamfer = flats / 14;
    const low = s.lathe([[r, 0], [r, zn]], n), a = hexLoop(flats, t), b = hexLoop(flats, top - chamfer), d = hexLoop(flats - 3 * chamfer, top), up = s.lathe([[r, top], [r, z1 - z0 - e], [r - e, z1 - z0]], n);
    s.fan(low[0], [0, 0, 0]); s.zip(low[1], a); s.strip(a, b); s.strip(b, d); s.zip(d, up[0]); s.fan(up[1], [0, 0, z1 - z0]);
    return k.part("machined_steel", around(k, k.translate(s.solid(k), [c.p("studs.circle") / 2, 0, 0]), c.p("studs.count")));
  },

  C_pump_shaft(c) {
    const [z0, z1] = span(c, "shaft"), z = (v: number) => v - z0, hub = span(c, "impeller")[1], [r0, r1, r2] = c.arr("shaft.journals") as Vec3, [collar, drop] = c.arr("shaft.backseat") as Vec2, seat = span(c, "barrier")[1], brg = span(c, "bearing"), e = c.p("fits.edge"), [t0, t1] = c.arr("shaft.lower_taper") as Vec2, [t2, t3] = c.arr("shaft.upper_taper") as Vec2;
    const foot = hubFoot(c) + e / 2, thread = c.p("impeller.nut"), under = seat + drop - (collar - r0);   // the cone stands `drop` above the seat it comes down on when the shaft is lowered
    return c.kit.part("machined_steel", turned(c.kit, rounded([[0, 0], [thread, 0, e], [thread, z(foot)], [t0, z(foot)], [t1, z(hub)], [r0, z(hub), e], [r0, z(under)], [collar, z(seat + drop)], [collar, z(brg[0] - e)], [r1, z(brg[0] - e)], [r1, z(brg[1] + e), e], [r2, z(brg[1] + e * 2)], [r2, z(span(c, "cartridge")[1] + e * 4), e], [t2, z(span(c, "coupling_half")[0] - e)], [t3, z(z1), e], [0, z(z1)]], false), SMALL));
  },

  C_stage_1(c) {
    const k = c.kit, h = span(c, "cartridge")[0] - c.p("stack.flange_top"), shaft = (c.arr("shaft.journals") as Vec3)[2], run = c.p("fits.running"), fit = c.p("fits.slide"), e = c.p("fits.edge"), R = c.p("seals.housing") / 2, [rf, tf, pitch] = c.arr("seals.first_flange") as Vec3, [rc, floor, lid] = c.arr("seals.first_cavity") as Vec3, gland = shaft + run * 2;
    const [ringIn, ringOut, face] = c.arr("seals.first_rings") as Vec3, [from, seat, hold] = c.arr("seals.first_heights") as Vec3, [n, flats, high] = c.arr("seals.first_bolts") as Vec3, zl = h - lid;
    const housing = turned(k, rounded([[gland, 0], [rf, 0, e], [rf, tf, e], [R, tf, e * 3], [R, h, e], [rc, h], [rc, floor, e], [gland, floor]]), HAND), cover = ringOf(k, gland, rc - fit, zl, h, INSIDE);
    const runner = turned(k, rounded([[shaft + run, floor + e], [ringIn - fit, floor + e], [ringIn - fit, from], [ringOut + e, from], [ringOut + e, seat - face], [ringIn - fit, seat - face], [ringIn - fit, seat + face], [shaft + run, seat + face]]), INSIDE);   // sleeve and collar, turn with the shaft
    const faces = [ringOf(k, ringIn, ringOut, seat - face, seat, INSIDE), ringOf(k, ringIn + fit * 2, ringOut - e / 2, seat, seat + face, INSIDE)], holder = turned(k, rounded([[ringIn + fit * 2, seat + face], [ringOut, seat + face], [ringOut, hold], [rc - e / 2, hold], [rc - e / 2, zl], [ringIn + fit * 2, zl]]), INSIDE);
    return [k.part("seal_steel", housing, cover, holder), k.part("machined_steel", runner, bolts(k, n, pitch, tf, flats, high)), k.part("seal_face", faces)];
  },

  C_cartridge(c) {
    const k = c.kit, [z0, z1] = span(c, "cartridge"), h = z1 - z0, shaft = (c.arr("shaft.journals") as Vec3)[2], run = c.p("fits.running"), fit = c.p("fits.slide"), e = c.p("fits.edge"), R = c.p("seals.housing") / 2, [rb, tf, tc] = c.arr("seals.cartridge_body") as Vec3, rc = c.p("seals.cartridge_cavity"), gland = shaft + run * 2;
    const [ringIn, ringOut, face] = c.arr("seals.cartridge_rings") as Vec3, [n, flats, high, pitch] = c.arr("seals.cartridge_bolts") as number[], [m, flatsC, highC, pitchC] = c.arr("seals.cover_bolts") as number[], top = h - highC, zc = top - tc, floor = tf / 2;
    const housing = turned(k, rounded([[gland, 0], [R, 0, e], [R, tf, e], [rb, tf, e], [rb, zc], [rc, zc], [rc, floor, e], [gland, floor]]), HAND), cover = turned(k, rounded([[gland, zc], [rb, zc, e], [rb, top, e], [pitchC - flatsC, top], [pitchC - flatsC, h, e], [gland, h]]), HAND);
    const mid = (floor + zc) / 2, steel: Mesh[] = [], faces: Mesh[] = [], still: Mesh[] = [];
    for (const [a, b] of [[floor, mid - e], [mid + e, zc]]) {   // the same set twice: a turning collar with its face, a standing ring pressed on it
      const seat = mix(a, b, 0.5);
      steel.push(turned(k, rounded([[shaft + run, a + e], [ringOut, a + e], [ringOut, seat - face], [ringIn - fit, seat - face], [ringIn - fit, b - e], [shaft + run, b - e]]), INSIDE));
      faces.push(ringOf(k, ringIn, ringOut - e / 2, seat - face, seat, INSIDE), ringOf(k, ringIn + fit * 2, ringOut - e, seat, seat + face, INSIDE)); still.push(ringOf(k, ringIn + fit * 2, ringOut, seat + face, b - e, INSIDE));
    }
    return [k.part("seal_steel", housing, cover, still), k.part("machined_steel", steel, bolts(k, n, pitch, tf, flats, high), bolts(k, m, pitchC, top, flatsC, highC)), k.part("seal_face", faces)];
  },

  C_pump_coupling_half(c) {
    const k = c.kit, [z0, z1] = span(c, "coupling_half"), h = z1 - z0, [sleeve, t] = c.arr("coupling.half") as Vec2, R = c.p("coupling.flange") / 2, e = c.p("fits.edge"), fit = c.p("fits.slide"), [n, pitch, flats, high] = c.arr("coupling.bolts") as number[], r = (z: number) => shaftAt(c, "upper", z) + fit, end = span(c, "shaft")[1];
    const body = turned(k, rounded([[r(z0), 0], [sleeve, 0, e], [sleeve, h - t, c.p("coupling.fillet")], [R, h - t, e], [R, h], [r(end) + e, h], [r(end), end - z0]]), HAND);
    return k.part("machined_steel", body, bolts(k, n, pitch, h - t, flats, high, { down: true }));
  },

  C_spool_piece(c) {
    const k = c.kit, [z0, z1] = span(c, "spool"), h = z1 - z0, R = c.p("coupling.flange") / 2, r = c.p("coupling.tube") / 2, [ri, t] = c.arr("coupling.spool") as Vec2, f = c.p("coupling.fillet"), e = c.p("fits.edge"), [n, pitch, flats, high] = c.arr("coupling.bolts") as number[];
    const body = turned(k, rounded([[ri, 0, e], [R, 0], [R, t, e], [r, t, f], [r, h - t, f], [R, h - t, e], [R, h], [ri, h, e]]), HAND);
    return [k.part("forged_steel", body), k.part("machined_steel", bolts(k, n, pitch, t, flats, high), bolts(k, n, pitch, h - t, flats, high, { down: true }))];
  },

  C_guard_half_1: (c) => guardHalf(c, 0),
  C_guard_half_2: (c) => guardHalf(c, Math.PI),

  C_cooling_pipes: (c) => smallPipes(c, "cooling"),
  C_seal_water_pipes: (c) => smallPipes(c, "seal water"),

  C_motor_stand(c) {
    const k = c.kit, z0 = c.p("stack.flange_rim"), zf = c.p("stack.stand_foot") - z0, zt = c.p("stack.motor_foot") - z0, R = c.p("stand.diameter") / 2, step = c.p("stand.ring_step"), Ro = R - step, Ri = Ro - c.p("stand.wall"), [footIn, topIn, topThick] = c.arr("stand.rings") as Vec3, e = c.p("fits.edge"), weld = c.p("stand.weld");
    const [n, width, height, low, corner] = c.arr("stand.openings") as number[], [rw, rout, rin] = c.arr("stand.rim") as Vec3, zu = zt - topThick;
    const body = drum(k, { shell: [Ro, Ri], foot: [R, footIn], top: [R, topIn], heights: [zf, zu, zt], openings: { count: n, width, low: low - z0, high: low - z0 + height, corner }, rim: { width: rw, out: Ro + rout, into: Ri - rin }, weld, edge: e, holes: studHoles(c, c.p("flange.stud_hole") / 2), seg: BIG });
    const [gIn, gHigh, gThick] = c.arr("stand.gussets") as Vec3, fit = c.p("fits.slide"), back = Ri - fit, plate: Vec2[] = [[back - 2 * weld, zf + fit], [back, zf + 2 * weld], [back, zf + gHigh], [back - 2 * weld, zf + gHigh], [gIn, zf + 2 * weld], [gIn, zf + fit]];
    const gusset = k.translate(k.rotate(k.extrude(plate, gThick), [1, 0, 0], Math.PI / 2), [0, gThick / 2, 0]);
    // two brackets for the snubbers that hold the top of the stand against the building
    const [sz, sw, sh, sp] = c.arr("stand.snubber_pad") as number[], [ear, hole, te, apart] = c.arr("stand.snubber_eyes") as number[], pad = cellPlate(k, 4, 1, () => true, (i, j, d) => polar(Ro + fit + d * sp, ((i / 4 - 0.5) * sw) / Ro, sz - z0 - sh / 2 + j * sh));
    const x0 = Ro + fit * 2 + sp, eye: Vec2[] = [[x0, -ear], [x0 + ear, -ear], ...Array.from({ length: 9 }, (_, i): Vec2 => [x0 + ear + ear * Math.sin(((i + 1) / 10) * Math.PI), -ear * Math.cos(((i + 1) / 10) * Math.PI)]), [x0 + ear, ear], [x0, ear]];
    const bracket = k.merge(pad, ...[-1, 1].map((sg) => k.translate(eyePlate(k, eye, [x0 + ear, 0], hole, te, 14), [0, 0, sz - z0 - te / 2 + sg * apart])));
    return k.part("paint_stand", body, around(k, gusset, n, Math.PI / n), (c.arr("stand.snubber_angles") as number[]).map((a) => k.rotate(bracket, [0, 0, 1], a)));
  },
};
