// The motor: a ribbed cast frame on two feet with its iron and windings, the rotor with its fan, two end shields with their bearings,
// the fan cowl with its grille and the terminal box leaning to the discharge side. Every size from params/motor.toml; the shaft along X.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { type Field, block, cut, join, rod, slab, solidOf } from "../../../generator/field.ts";
import { TAU, cellPlate, hex, turned } from "../../../generator/skin.ts";

const alongX = (k: Kit, m: Mesh) => k.rotate(m, [0, 1, 0], Math.PI / 2);
/** A closed profile [radius, x] turned about the shaft. */
const lathe = (k: Kit, profile: Vec2[], seg: number) => alongX(k, turned(k, profile, seg));
/** Stood on the shaft line at the angle `a` (from +Y towards +Z): what was built pointing up (+Z). */
const atAngle = (k: Kit, m: Mesh, a: number) => k.rotate(m, [1, 0, 0], a - Math.PI / 2);

/** Where things are along the shaft. */
function along(c: Ctx) {
  const start = c.p("motor.start"), [, endL] = c.arr("motor.shaft_end") as Vec2, [shieldL, , cowlL] = c.arr("motor.ends") as number[], back = start + c.p("motor.length");
  const shoulder = start + endL, frame0 = shoulder + shieldL, cowl0 = back - cowlL, frame1 = cowl0 - shieldL, mid = (frame0 + frame1) / 2, [, coreL] = c.arr("motor.core").slice(1) as number[];
  const [, , first] = c.arr("motor.feet") as number[], [across, along_] = c.arr("motor.feet") as number[];
  return { start, shoulder, frame0, frame1, cowl0, back, mid, core0: mid - c.arr("motor.core")[2]! / 2, core1: mid + c.arr("motor.core")[2]! / 2, holes: [shoulder + first, shoulder + first + along_] as Vec2, across, coreL };
}
const faces = (c: Ctx) => c.arr("motor.facets") as number[];
/** The box's angle round the shaft: up, leaning to -Y. */
const boxAngle = (c: Ctx) => Math.PI / 2 + c.p("motor.terminal_lean");

export const components: GroupModule["components"] = {
  C_stator(c) {
    const k = c.kit, a = along(c), [big, mid, small] = faces(c), e = c.p("fits.edge"), slide = c.p("fits.slide");
    const [over, coreOut, wall, outside] = c.arr("motor.body") as number[], ro = outside / 2, ri = coreOut / 2, rf = c.arr("motor.shield")[0]! / 2, fl = wall * 2;
    // the frame: a shell with a flange at each end, on which the end shields sit
    const shell = lathe(k, [[ri, a.frame0], [rf - e, a.frame0], [rf, a.frame0 + e], [rf, a.frame0 + fl], [ro, a.frame0 + fl + wall], [ro, a.frame1 - fl - wall], [rf, a.frame1 - fl], [rf, a.frame1 - e], [rf - e, a.frame1], [ri, a.frame1]], big);
    // the ribs, round the frame except over the feet and under the terminal box's pad
    const [boxL, boxD] = c.arr("motor.terminal_box") as number[], pad = { x0: Math.max(a.frame0 + fl, a.holes[0] - boxL / 2 - wall), x1: a.holes[0] + boxL / 2 + wall, half: boxD / 2 + wall * 3 };
    const n = c.p("motor.fins"), t = c.p("motor.fin"), free = c.p("motor.fin_free"), finTop = over / 2, ribs: Mesh[] = [];
    const rib = (x0: number, x1: number, ang: number) => { if (x1 - x0 > t) ribs.push(atAngle(k, k.translate(k.box(x1 - x0, t, finTop - ro + e, { bevel: t / 3 }), [(x0 + x1) / 2, 0, ro - e]), ang)); };
    for (let i = 0; i < n; i++) {
      const ang = ((i + 1 / 2) * TAU) / n, off = Math.abs(((ang - (3 * Math.PI) / 2 + Math.PI) % TAU + TAU) % TAU - Math.PI); if (off < free) continue;
      const fromBox = Math.abs(Math.sin(ang - boxAngle(c))) * ro, x0 = a.frame0 + fl + wall, x1 = a.frame1 - fl - wall;
      if (fromBox < pad.half + t && Math.cos(ang - boxAngle(c)) > 0) { rib(x0, pad.x0 - t, ang); rib(pad.x1 + t, x1, ang); } else rib(x0, x1, ang);
    }
    // the pad the terminal box stands on, from inside the frame to the ribs' tips
    const padMesh = atAngle(k, k.translate(k.box(pad.x1 - pad.x0, 2 * pad.half, finTop - ri, { bevel: e }), [(pad.x0 + pad.x1) / 2, 0, ri]), boxAngle(c));
    // the feet: a pad on a web from the frame, with the holes of the bolts
    const [overFeet, footW, , footT, footHole] = c.arr("motor.foot") as number[], zb = -c.p("motor.shaft_height"), yo = overFeet / 2, yi = yo - footW, shellZ = (y: number) => -Math.sqrt(ro * ro - y * y);
    // the feet: a plate, a wall up to the frame along its inner edge, and gussets from its outer edge at the ends and beside the holes
    const feet = [1, -1].map((s) => {
      const x0 = Math.max(a.frame0 + fl, (a.holes[0] + a.holes[1]) / 2 - c.arr("motor.foot")[2]! / 2), x1 = Math.min(a.frame1 - fl, (a.holes[0] + a.holes[1]) / 2 + c.arr("motor.foot")[2]! / 2);
      const plate = block([x0, Math.min(s * yi, s * yo), zb], [x1, Math.max(s * yi, s * yo), zb + footT], e), up = shellZ(yi) + wall * 2;
      const side = slab([[s * yi, zb + e], [s * (yi + wall * 3 / 2), zb + e], [s * (yi + wall * 3 / 2), shellZ(yi + wall * 3 / 2) + wall], [s * yi, up]], 0, x0, x1, e);
      const gusset: Vec2[] = [[s * yi, zb + footT - e], [s * (yo - wall), zb + footT - e], [s * yi, up]];
      const at = [x0 + wall, ...a.holes.flatMap((x) => [x - footHole * 2, x + footHole * 2]), x1 - wall];
      const f: Field = cut(join(e * 2, plate, side, ...at.map((x) => slab(gusset, 0, x - wall * 2 / 3, x + wall * 2 / 3, e))), 0, ...a.holes.map((x) => rod([x, s * a.across / 2, zb - e], [x, s * a.across / 2, zb + footT + e], footHole / 2)));
      return solidOf(k, f, { min: [x0 - e, Math.min(s * yo, s * (yi - footT)) - e, zb - e], max: [x1 + e, Math.max(s * yo, s * (yi - footT)) + e, shellZ(yi) + wall + e], cell: footT / 4, fine: e / 3 });
    });
    // two lifting eyes on top, between the ribs
    const [eye0, eye1, eyeIn, bar] = c.arr("motor.eyes") as number[], eye = (x: number) => {
      const boss = k.translate(k.cylinder(bar, finTop - ro + bar, { segments: small }), [x, 0, ro - e]), R = eyeIn / 2 + bar / 2;
      const ring = k.rotate(turned(k, Array.from({ length: small / 2 }, (_, i): Vec2 => { const q = (i / (small / 2)) * TAU; return [R + (bar / 2) * Math.cos(q), (bar / 2) * Math.sin(q)]; }), small), [1, 0, 0], Math.PI / 2);
      return k.merge(boss, k.translate(ring, [x, 0, finTop + bar + R - bar / 2]));
    };
    // inside: the iron, and the windings standing out at both ends
    // the windings' ends stand out over the slots, in the inner half of the iron
    const r0 = c.arr("motor.core")[0]! / 2 + c.arr("motor.core")[1]!, over_ = c.arr("motor.core")[3]!, wIn = r0 + wall, wOut = (r0 + ri) / 2;
    const core = lathe(k, [[r0, a.core0], [ri - slide, a.core0], [ri - slide, a.core1], [r0, a.core1]], big);
    const winding = (x: number, s: number) => lathe(k, [[wIn, x], [wOut, x], [wOut, x + s * (over_ - wall * 2)], [wOut - wall * 2, x + s * over_], [wIn + wall * 2, x + s * over_], [wIn, x + s * (over_ - wall * 2)]], big);
    return [k.part("motor_paint", shell, ...ribs, padMesh, ...feet, eye(eye0), eye(eye1)), k.part("laminated_iron", core), k.part("copper", winding(a.core0, -1), winding(a.core1, 1))];
  },
  C_motor_rotor(c) {
    const k = c.kit, a = along(c), [big, mid, small] = faces(c), e = c.p("fits.edge"), [dEnd] = c.arr("motor.shaft_end") as Vec2, [dCore, dBearing] = c.arr("motor.motor_shaft") as Vec2;
    const R = c.arr("motor.core")[0]! / 2, [ringD, ringL] = c.arr("motor.ring") as Vec2, [fanD, fanW, fanT] = c.arr("motor.fan") as number[], blades = c.p("motor.fan_blades"), cowlT = c.arr("motor.cowl")[1]!;
    const fan1 = a.back - cowlT - fanW / 2, fan0 = fan1 - fanW, end = fan1 + e;
    const shaft = lathe(k, [[0, a.start], [dEnd / 2 - e, a.start], [dEnd / 2, a.start + e], [dEnd / 2, a.shoulder], [dBearing / 2, a.shoulder], [dBearing / 2, a.core0 - ringL], [dCore / 2, a.core0 - ringL], [dCore / 2, a.core1 + ringL], [dBearing / 2, a.core1 + ringL], [dBearing / 2, end - e], [dBearing / 2 - e, end], [0, end]], mid);
    // the iron on a spider: arms welded to the shaft carry the core, and the air runs between them
    const [spiderD, armT] = c.arr("motor.spider") as Vec2, arms = c.p("motor.spider_arms"), ri = spiderD / 2;
    const core = lathe(k, [[ri, a.core0], [R, a.core0], [R, a.core1], [ri, a.core1]], big);
    const arm = k.translate(k.box(a.core1 - a.core0, armT, ri - dCore / 2 + e * 2, { bevel: e }), [(a.core0 + a.core1) / 2, 0, dCore / 2 - e]);
    const spider = Array.from({ length: arms }, (_, i) => atAngle(k, arm, (i * TAU) / arms));
    const rings = [[a.core0 - ringL, a.core0], [a.core1, a.core1 + ringL]].map(([x0, x1]) => lathe(k, [[R - ringD, x0!], [R - e, x0!], [R - e, x1!], [R - ringD, x1!]], big));
    // the fan: a hub and straight blades
    const hub = lathe(k, [[dBearing / 2, fan0], [dBearing, fan0], [dBearing, fan1], [dBearing / 2, fan1]], mid);
    const blade = k.translate(k.box(fanW, fanT, fanD / 2 - dBearing + e, { bevel: fanT / 4 }), [(fan0 + fan1) / 2, 0, dBearing - e]);
    const fan = Array.from({ length: blades }, (_, i) => atAngle(k, blade, (i * TAU) / blades));
    void small;
    return [k.part("bright_steel", shaft, ...spider), k.part("laminated_iron", core), k.part("copper", rings), k.part("zinc", hub, ...fan)];
  },
  C_end_shields(c) {
    const k = c.kit, a = along(c), [big] = faces(c), [rim, t, hubD, hubL, rimL] = c.arr("motor.shield") as number[], bOD = c.arr("motor.bearing")[1]!, slide = c.p("fits.slide"), e = c.p("fits.edge");
    const rb = bOD / 2 + slide, rh = hubD / 2, ro = rim / 2;
    const shield = (x0: number, x1: number) => { const s = Math.sign(x1 - x0); return lathe(k, [[rb, x0], [rh - e, x0], [rh, x0 + s * e], [ro, x1 - s * rimL], [ro, x1 - s * e], [ro - e, x1], [ro - t, x1], [ro - t, x1 - s * rimL], [rh, x0 + s * hubL], [rb, x0 + s * hubL]], big); };
    return k.part("motor_paint", shield(a.shoulder, a.frame0), shield(a.cowl0, a.frame1));
  },
  C_bearings(c) {
    const k = c.kit, a = along(c), [, mid] = faces(c), [bore, od, w] = c.arr("motor.bearing") as number[], e = c.p("fits.edge"), hubL = c.arr("motor.shield")[3]!;
    const one = (x0: number) => lathe(k, [[bore / 2, x0 + e], [bore / 2 + e, x0], [od / 2 - e, x0], [od / 2, x0 + e], [od / 2, x0 + w - e], [od / 2 - e, x0 + w], [bore / 2 + e, x0 + w], [bore / 2, x0 + w - e]], mid);
    return k.part("bearing_steel", one(a.shoulder + (hubL - w) / 2), one(a.cowl0 - (hubL + w) / 2));
  },
  C_fan_cowl(c) {
    const k = c.kit, a = along(c), [big] = faces(c), [d, t, hole, pitch] = c.arr("motor.cowl") as number[], R = d / 2, e = c.p("fits.edge"), rim = c.arr("motor.shield")[0]! / 2, rimL = c.arr("motor.shield")[4]!;
    const x0 = a.frame1 + rimL, back = a.back;
    const sleeve = lathe(k, [[R - t, x0], [R, x0], [R, back - e], [R - e, back], [R - t, back]], big);
    // the grille: rings of holes, every other row a ring, with spokes
    const rows = Math.floor((R - t - pitch * 2) / (pitch / 2)), cols = Math.round((TAU * R) / pitch / 2) * 2;
    const grille = cellPlate(k, cols, rows, (i, j) => j % 2 === 0 || i % 4 === 0 || j === rows - 1, (i, j, s) => { const r = pitch * 2 + (j * (R - t - pitch * 2)) / rows, q = (i * TAU) / cols; return [back - t + s * t, r * Math.cos(q), r * Math.sin(q)]; }, true);
    const centre = lathe(k, [[0, back - t], [pitch * 2 + e / 4, back - t], [pitch * 2 + e / 4, back], [0, back]], big);
    // three brackets that hold it on the end shield's rim
    const bracket = k.translate(k.box(rimL, pitch * 2, R - rim + t, { bevel: e / 2 }), [x0 - rimL / 2, 0, rim]);
    void hole;
    return k.part("motor_paint", sleeve, grille, centre, ...[0, 1, 2].map((i) => atAngle(k, bracket, Math.PI / 2 + (i * TAU) / 3)));
  },
  C_terminal_box(c) {
    const k = c.kit, a = along(c), [, mid, small] = faces(c), [L, D, H, lid, wall] = c.arr("motor.terminal_box") as number[], base = c.arr("motor.body")[0]! / 2, top = c.p("motor.terminal_reach"), e = c.p("fits.edge");
    // built standing up on +Z, its long side along X, then leant over
    const x0 = a.holes[0] - L / 2, x1 = a.holes[0] + L / 2, z1 = top - lid, f = cut(block([x0, -D / 2, base], [x1, D / 2, z1], wall), 0, block([x0 + wall, -D / 2 + wall, base + wall], [x1 - wall, D / 2 - wall, z1 + wall], wall / 2));
    const body = solidOf(k, f, { min: [x0 - e, -D / 2 - e, base - e], max: [x1 + e, D / 2 + e, z1 + e], cell: wall * 2 / 5, fine: e / 3 });
    const cover = k.translate(k.roundedBox(L + wall, D + wall, lid, wall, { bevel: lid / 4, segments: 4 }), [a.holes[0], 0, z1]);
    // its base flange, as wide as the pad, bolted down all round
    const flange = k.translate(k.roundedBox(L + wall * 2, D + wall * 6, wall * 3 / 2, wall, { bevel: wall / 3, segments: 4 }), [a.holes[0], 0, base]);
    const flangeBolts = [-1, 0, 1].flatMap((i) => [1, -1].map((sy) => k.translate(hex(k, wall * 3 / 2, wall * 2 / 3), [a.holes[0] + (i * (L - wall * 4)) / 2, sy * (D / 2 + wall * 3 / 2), base + wall * 3 / 2])));
    const [gD, gOut] = c.arr("motor.glands") as number[], nGland = c.p("motor.gland_count"), glands = Array.from({ length: nGland }, (_, i) => {
      const x = a.holes[0] + ((i - (nGland - 1) / 2) * L) / (nGland + 1), z = base + gD;
      // a gland with its nut, closed by a domed blanking plug: the cables are not drawn
      const plug = k.translate(k.scale(k.sphere(gD * 3 / 8, { segments: small }), [1, 1, 2 / 3]), [0, 0, gOut]);
      return k.translate(k.rotate(k.merge(k.cylinder(gD / 2, gOut * 2 / 3, { segments: small }), k.translate(hex(k, (gD * 9) / 8, gOut / 3), [0, 0, gOut * 2 / 3]), plug), [1, 0, 0], Math.PI / 2), [x, -D / 2, z + wall]);
    });
    const screws = [1, -1].flatMap((sx) => [1, -1].map((sy) => k.translate(hex(k, wall * 2, wall), [a.holes[0] + sx * (L / 2 - wall * 2), sy * (D / 2 - wall * 2), z1 + lid])));
    const lean = (m: Mesh) => k.rotate(m, [1, 0, 0], c.p("motor.terminal_lean"));
    void mid;
    return [k.part("box_paint", lean(body), lean(cover), lean(flange)), k.part("zinc", lean(k.merge(...glands, ...screws, ...flangeBolts)))];
  },
};
