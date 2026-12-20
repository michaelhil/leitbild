// What hangs on the rail: spray tank with its two rods, box, sack, canister. Each is drawn from the middle of the upper side of its plate, which is the same for all.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { around, bends, pictured, pierced, ringOf, turned } from "../../../generator/skin.ts";
import { ahead, lay, pair } from "./lib/plain.ts";

const BLACK = "frame_black", HAND = "hand_orange", BARE = "bare_alu";
type Four = [number, number, number, number]; type Five = [number, number, number, number, number];

/** The plate and the four studs that go up into the rails. */
function plate(c: Ctx): Mesh[] {
  const k = c.kit, [long, wide, thick] = c.arr("plate.size") as Vec3, [x, y, neck, from, head, to] = c.arr("plate.stud") as [...Five, number], [steps, round] = c.arr("fine.corners") as Vec2, edge = c.p("fine.edge");
  const stud = turned(k, [[0, 0], [neck, 0], [neck, from], [head, from], [head, to], [0, to]], round);
  return [k.translate(k.roundedBox(long, wide, thick, 2 * thick, { segments: steps, bevel: edge }), [0, 0, -thick]), ...[-x, x].flatMap((q) => pair(k, k.translate(stud, [q, y, 0])))];
}

function tank(c: Ctx): Part[] {
  const k = c.kit, rows = c.arr("tank.sections") as Four[], r = c.p("tank.corner"), steps = c.p("tank.steps"), [, round] = c.arr("fine.corners") as Vec2, edge = c.p("fine.edge");
  const ring = ([y, half, low, high]: Four, side: number) => k.roundedRectOutline(2 * half, high - low, r, steps).map(([x, z]): Vec3 => [x, side * y, z + (low + high) / 2]), [first, ...rest] = rows as [Four, ...Four[]];
  const upright = (x: number, y: number, R: number, a: number, b: number) => k.translate(k.cylinder(R, Math.abs(b - a), { segments: round, bevel: 2 * edge }), [x, y, Math.min(a, b)]);
  const [radius, bend] = c.arr("tank.hose_radius") as Vec2, hose = k.tubePath(bends(c.arr("tank.hose") as Vec3[], bend, steps), radius, { segments: round / 2 }), [ex, from, to, el, eh] = c.arr("tank.ear") as Five, hinge = (c.arr("rods.hinge") as Vec3)[2];
  const [y1, y2, bw, out] = c.arr("tank.ribs") as Four, at = (y: number): Four => { const i = Math.max(1, rows.findIndex((s) => s[0] >= y)), [a, b] = [rows[i - 1]!, rows[i]!], t = (y - a[0]) / (b[0] - a[0]); return [y, ...[1, 2, 3].map((j) => a[j]! + (b[j]! - a[j]!) * t)] as Four; };
  const band = (y: number) => { const s = at(y), [o, i] = [out, -out].map((d) => k.roundedRectOutline(2 * (s[1] + d), s[3] - s[2] + (d > 0 ? d : 2 * d), r, steps).map(([x, z]): Vec2 => [x, z + (d > 0 ? s[2] + s[3] - d : s[2] + s[3]) / 2])) as [Vec2[], Vec2[]]; return k.translate(k.rotate(pierced(k, o, [i], bw), [1, 0, 0], Math.PI / 2), [0, y + bw / 2, 0]); };
  // its picture: round it, and down from its top; the liquid shows through the wall up to a line
  const [span, reach, high0] = c.arr("tank.picture") as Vec3;
  const n = c.p("tank.mark_count"), [gap, line, lt, lo] = c.arr("tank.marks") as Four, full = at(0), marks = Array.from({ length: n }, (_, i) => k.translate(k.box(2 * lo, i % 2 ? line * .6 : line, lt), [full[1], -line * (i % 2 ? .7 : .5), full[3] - r - i * gap - lt])), kn = c.p("tank.knurl_count"), [kw, kd, kh] = c.arr("tank.knurl") as Vec3, [nx, ny, nr, , nt] = c.arr("tank.neck") as Five;
  const grip = k.translate(around(k, k.translate(k.box(2 * kd, kw, kh), [nr, 0, 0]), kn), [nx, ny, nt - kh - 2 * edge]);
  return [k.part("tank_milky", ...[...pair(k, band(y1), band(y2)), k.loft([...rest.map((s) => ring(s, -1)).reverse(), ring(first, 1), ...rest.map((s) => ring(s, 1))], { crease: 40 })].map((m) => pictured(m, ([ahead, aside, up]) => [(ahead + aside) / span, (high0 - up) / reach]))),
    k.part(BLACK, grip, ...marks, ...plate(c), upright(...(c.arr("tank.neck") as Five)), ...pair(k, upright(...(c.arr("tank.pump") as Five)), hose, k.translate(k.box(el, to - from, eh, { bevel: edge }), [ex, (from + to) / 2, hinge - eh / 2])))];
}
/** From its hinge out to the nozzle; the joint turns it, `rods.sag` lets it hang. */
function rod(c: Ctx): Part {
  const k = c.kit, [r, eye, high] = c.arr("rods.tube") as Vec3, [, round] = c.arr("fine.corners") as Vec2, long = Math.hypot(c.p("rods.apart") / 2 - (c.arr("rods.hinge") as Vec3)[1], c.p("rods.back"));
  return k.part(BLACK, k.translate(k.cylinder(eye, high, { segments: round }), [0, 0, -high / 2]), lay(k, k.cylinder(r, long, { segments: round })), k.translate(turned(k, c.arr("rods.nozzle") as Vec2[], round), [long, 0, 0]));
}

function box(c: Ctx): Part[] {
  const k = c.kit, thick = (c.arr("plate.size") as Vec3)[2], [long, wide, high] = c.arr("box.size") as Vec3, [bar, out] = c.arr("box.bar") as Vec2, edge = c.p("fine.edge"), low = -thick - high, [x, z, l, t, h] = c.arr("box.latch") as Five;
  const block = (px: number, py: number, pz: number, sx: number, sy: number, sz: number) => k.translate(k.box(sx, sy, sz, { bevel: edge }), [px, py, pz]), X = (long - bar) / 2, Y = (wide - bar) / 2;
  const bars = [...[low, -thick - bar].flatMap((at) => [...pair(k, block(0, Y, at, long, bar, bar)), ...[-X, X].map((q) => block(q, 0, at, bar, wide, bar))]), ...[-X, X].flatMap((q) => pair(k, block(q, Y, low, bar, bar, high)))];
  const [cs, co] = c.arr("box.cap") as Vec2, caps = [low - co, -thick - cs].flatMap((at) => [-1, 1].flatMap((f) => pair(k, block(f * ((long - cs) / 2 + co), (wide - cs) / 2 + co, at, cs, cs, cs))));
  return [k.part("foam_black", k.translate(k.box(long - 2 * out, wide - 2 * out, high - 2 * out), [0, 0, low + out])), k.part(BARE, ...bars, ...caps, ...plate(c)), k.part(HAND, ...[-x, x].map((q) => block(q, (wide + t - out) / 2, z - h / 2, l, t + out, h)))];
}

/** The straps are pressed into the cloth a little; the whole leans to one side, its higher edge at the plate. */
function sack(c: Ctx): Part[] {
  const k = c.kit, thick = (c.arr("plate.size") as Vec3)[2], [long, wide, high] = c.arr("sack.size") as Vec3, r = c.p("sack.corner"), tilt = c.p("sack.lean"), [width, out] = c.arr("sack.strap") as Vec2, bands = c.arr("sack.straps") as number[], [around, along] = c.arr("sack.places") as Vec2, power = 2 / c.p("sack.square");
  const [bulge, sag, fold, near, folds] = c.arr("sack.canvas") as Five, bent = (v: number) => Math.sign(v) * Math.abs(v) ** power, gap = (at: number) => Math.min(...bands.map((b) => Math.max(0, Math.abs(at - b) - width / 2)));
  // one place on the cloth: drawn in under a band, round between two, hanging a little below, with folds that run out from the bands
  const place = (at: number, i: number, over: number): Vec3 => {
    const a = (i / around) * 2 * Math.PI, free = gap(at), end = Math.max(0, Math.abs(at) - (long / 2 - r)) / r, shut = Math.sqrt(Math.max(0, 1 - end * end)) ** power, soft = Math.sin((Math.PI / 2) * Math.min(1, free / near)), full = bulge * soft, wave = fold * Math.min(1, free / width) * Math.exp(-free / near) * Math.sin(folds * a + Math.sign(at) * 2);
    const grow = full + wave + over, down = Math.max(0, -Math.sin(a)) * sag * soft, y = bent(Math.cos(a)), z = bent(Math.sin(a)), tight = 1 / 4 + (3 / 4) * shut;
    return [at, y * (wide / 2 - bulge + grow) * tight, z * (high / 2 - bulge + grow) * tight - down * tight];
  };
  const cloth = k.loft(Array.from({ length: along + 1 }, (_, j) => { const at = -(long / 2) * Math.cos((Math.PI * j) / along); return Array.from({ length: around }, (_, i) => place(at, i, 0)); }), { crease: 80 });
  const ring = (at: number, over: number) => Array.from({ length: around }, (_, i): Vec2 => { const [, y, z] = place(at, i, over); return [y, z]; }), lean = (m: Mesh) => k.translate(k.rotate(m, [1, 0, 0], tilt), [0, 0, -thick - high / 2 - (wide / 2 - r) * Math.sin(tilt)]);
  const strap = (at: number) => k.translate(ahead(k, pierced(k, ring(at, out), [ring(at, out / 8)], width)), [at - width / 2, 0, 0]);
  return [k.part("canvas_dull", lean(cloth)), k.part(BLACK, ...plate(c), ...bands.map((at) => lean(strap(at))))];
}

/** A drum for goods, lying along the machine: flat lids, a clamp ring and a handle at each end, two bands that hold it to the plate. */
function canister(c: Ctx): Part[] {
  const k = c.kit, thick = (c.arr("plate.size") as Vec3)[2], [long, across] = c.arr("canister.size") as Vec2, r = across / 2, z = c.p("canister.axis"), segments = c.p("canister.corners"), edge = c.p("fine.edge"), [steps, round] = c.arr("fine.corners") as Vec2;
  const [room, back, wide, ring] = c.arr("canister.end") as Four, end = long / 2 - room, [half, hr, bend] = c.arr("canister.handle") as Vec3, [at, band, outer, block] = c.arr("canister.cradle") as Four;
  const shift = -c.p("canister.back"), down = (m: Mesh) => k.translate(m, [shift, 0, z]), both = (m: Mesh) => [m, k.rotate(m, [0, 0, 1], Math.PI)], hoop = (R: number, from: number, w: number) => k.translate(lay(k, ringOf(k, r - edge, R, 0, w, segments, edge / 2)), [from, 0, 0]);
  const handle = k.tubePath(bends([[end, -half, 0], [long / 2 - hr, -half, 0], [long / 2 - hr, half, 0], [end, half, 0]], bend, steps), hr, { segments: round / 2 });
  const [bx, bw, bo] = c.arr("canister.bead") as Vec3;
  return [k.part("canister_shell", ...both(hoop(r + bo, bx, bw)).map(down), down(k.translate(lay(k, k.cylinder(r, 2 * end, { segments, bevel: 2 * edge })), [-end, 0, 0]))),
    k.part(BLACK, ...plate(c), ...both(hoop(ring, end - back, wide)).map(down), ...both(hoop(outer, at - band / 2, band)).map((m) => k.translate(m, [0, 0, z])), ...[-at, at].map((x) => k.translate(k.box(band, block, -thick - z - r / 2), [x, 0, z + r / 2]))),
    k.part(HAND, ...both(handle).map(down))];
}

export const components: GroupModule["components"] = { C_load_tank: tank, C_spray_rod_left: rod, C_spray_rod_right: rod, C_load_box: box, C_load_sack: sack, C_load_canister: canister };
