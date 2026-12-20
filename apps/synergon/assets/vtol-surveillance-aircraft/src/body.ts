// The egg with the round opening in its chin, the camera ball that is half sunk in it, the bare engine, the propeller, the aerials.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lens } from "../../../generator/lens.ts";
import { propeller, type Station } from "../../../generator/rotor.ts";
import { aim, around, bends, hex, mix, ringOf, turned } from "../../../generator/skin.ts";
import { point } from "../../../generator/wing.ts";
import { laid, pair, x } from "./lib/place.ts";
import { outer } from "./lib/planform.ts";

const SHELL = "shell_paint", BLACK = "frame_black", HAND = "hand_orange", GLOSS = "gloss_black";
type Row = [back: number, half: number, low: number, top: number];

// ---- the egg
/** Its section at one place: from the edge of the opening in its belly round over the top to the other edge, then up into the opening and back. Where there is no
 *  opening, that is the narrow line where the two halves of the shell meet; so every section has as many corners. */
function section(c: Ctx, [back, half, low, top]: Row): Vec3[] {
  const n = c.p("pod.corners"), power = 2 / c.p("pod.square"), seam = c.p("pod.seam"), [r, ceiling] = c.arr("pod.pocket") as Vec2, off = back - (c.arr("camera.at") as Vec2)[0], wide = Math.sqrt(Math.max(0, r * r - off * off)), open = wide > seam, w = open ? wide : seam;
  const start = Math.asin((w / half) ** (1 / power)), middle = (low + top) / 2, high = (top - low) / 2, bent = (v: number) => Math.sign(v) * Math.abs(v) ** power;
  const skin = Array.from({ length: n + 1 }, (_, i): Vec3 => { const a = mix(start, 2 * Math.PI - start, i / n); return [x(c, back), half * bent(Math.sin(a)), middle - high * bent(Math.cos(a))]; }), roof = open ? ceiling : skin[0]![2] + seam;
  return [...skin, [x(c, back), -w, roof], [x(c, back), w, roof]];
}
/** One flowing line through all the sections of the list, never beyond them. It runs by the root of the distance from the tip, so that the nose closes round. */
function flowing(rows: Row[], tip: number): (back: number) => Row {
  const s = rows.map((q) => Math.sqrt(q[0] - tip)), steep = rows.slice(1).map((q, i) => q.map((v, j) => (v - rows[i]![j]!) / (s[i + 1]! - s[i]!))), last = rows.length - 1;
  const slope = rows.map((q, i) => q.map((_, j) => { const a = steep[Math.max(0, i - 1)]![j]!, b = steep[Math.min(last - 1, i)]![j]!; return a * b <= 0 ? 0 : (2 * a * b) / (a + b); }));
  return (back) => {
    const at = Math.sqrt(Math.max(0, back - tip)); if (at <= s[0]!) return rows[0]!.map((v, j) => j ? v + slope[0]![j]! * (at - s[0]!) : back) as Row;
    const i = Math.min(last - 1, Math.max(0, s.findIndex((v) => v >= at) - 1)), h = s[i + 1]! - s[i]!, t = (at - s[i]!) / h, u = 1 - t;
    return rows[i]!.map((v, j) => j ? u * u * (1 + 2 * t) * v + t * t * (3 - 2 * t) * rows[i + 1]![j]! + h * t * u * (u * slope[i]![j]! - t * slope[i + 1]![j]!) : back) as Row;
  };
}
function pod(c: Ctx): Part[] {
  const k = c.kit, rows = c.arr("pod.rows") as Row[], [r] = c.arr("pod.pocket") as Vec2, [at, high] = c.arr("camera.at") as Vec2, steps = c.p("pod.pocket_steps");
  const tip = c.p("pod.tip"), between = flowing(rows, tip), first = Math.sqrt(c.p("pod.seam") / 4), end = rows.at(-1)![0], far = Math.sqrt(end - tip), count = c.p("pod.places");
  const along = [...rows.slice(1).map((q) => q[0]), ...Array.from({ length: count }, (_, i) => tip + mix(first, far, i / count) ** 2)].sort((a, b) => a - b).filter((b, i, all) => i === 0 || b - all[i - 1]! > c.p("pod.seam"));
  // where the opening is, its own places; elsewhere those of the list and more between them, closest at the tip
  const opening = Array.from({ length: steps + 1 }, (_, i) => between(at - r * Math.cos((Math.PI * i) / steps))), all = [...along.filter((b) => Math.abs(b - at) > r + c.p("pod.seam")).map(between), ...opening].sort((a, b) => a[0] - b[0]);
  const [ri, ro, low, top] = c.arr("pod.collar") as [number, number, number, number], [back, cr, ch, stands] = c.arr("pod.cap") as [number, number, number, number], segments = c.p("pod.collar_corners"), seal = c.p("pod.collar_seal");
  if (!(low > high)) throw new Error("the collar has to lie above the middle of the ball");
  // a place on the skin, round from the lowest line, and the way out of it
  const power = 2 / c.p("pod.square"), bent = (v: number) => Math.sign(v) * Math.abs(v) ** power, on = (back: number, a: number): Vec3 => { const [, half, lowest, highest] = between(back); return [x(c, back), half * bent(Math.sin(a)), (lowest + highest) / 2 - ((highest - lowest) / 2) * bent(Math.cos(a))]; };
  const [h0, h1, step] = c.arr("pod.hatch") as Vec3, wide = c.p("pod.hatch_wide"), n = Math.round((h1 - h0) / step), m = Math.round(n / 2), line = [...Array.from({ length: n }, (_, i) => on(mix(h0, h1, i / n), Math.PI - wide)), ...Array.from({ length: m }, (_, i) => on(h1, Math.PI + mix(-wide, wide, i / m))), ...Array.from({ length: n }, (_, i) => on(mix(h1, h0, i / n), Math.PI + wide)), ...Array.from({ length: m + 1 }, (_, i) => on(h0, Math.PI + mix(wide, -wide, i / m)))];
  const [lr, lh, off] = c.arr("pod.latch") as Vec3, latches = (c.arr("pod.latches") as number[]).map((back) => { const at = on(back, Math.PI - wide), next = on(back, Math.PI - wide - off / Math.abs(at[1])), way: Vec3 = [0, at[2] - next[2], next[1] - at[1]]; return aim(k, k.cylinder(lr, 2 * lh, { segments, bevel: lh / 3 }), [next[0], next[1] - (way[1] * lh) / Math.hypot(...way), next[2] - (way[2] * lh) / Math.hypot(...way)], way); });
  const [kr, k0, k1] = c.arr("pod.cable") as Vec3, aside = c.p("pod.cable_aside"), cable = k.tubePath(Array.from({ length: n + 1 }, (_, i) => on(mix(k0, k1, i / n), aside)), kr, { segments: segments / 4 });
  return [k.part(SHELL, k.loft(all.map((q) => section(c, q)), { crease: 40 }), k.translate(ringOf(k, ri, ro, low + seal, top, segments, seal / 4), [x(c, at), 0, 0])), k.part(BLACK, k.tubePath(line, c.p("pod.line"), { segments: segments / 5 }), ...pair(k, ...latches, cable), k.translate(ringOf(k, ri, ro - seal / 4, low, low + seal, segments), [x(c, at), 0, 0])),
    k.part(HAND, k.translate(k.cylinder(cr, ch, { segments: c.p("pod.corners"), bevel: ch / 4 }), [x(c, back), 0, stands]))];
}

// ---- the ball: what turns it round, and the ball itself; nought is its middle
function mount(c: Ctx): Part[] { const k = c.kit, [r, from, to] = c.arr("camera.mount") as Vec3; return [k.part(BLACK, k.translate(k.cylinder(r, to - from, { segments: c.p("camera.corners") }), [0, 0, from]))]; }
function ball(c: Ctx): Part[] {
  const k = c.kit, corners = c.p("camera.window_corners"), toward = c.arr("camera.toward") as Vec2[], rim = c.p("camera.rim");
  const windows = (c.arr("camera.window") as number[][]).map(([radius, from, high, deep, glass, dome], i) => {
    const [left, up] = toward[i]!, way: Vec3 = [Math.cos(up) * Math.cos(left), Math.cos(up) * Math.sin(left), Math.sin(up)], one = lens(k, { radius: radius!, high: high!, rim: Math.min(rim, radius! / 4), deep: deep!, steps: 2, glass: glass!, dome: dome!, corners });
    return [one.rings, one.glass].map((m) => aim(k, m, way.map((v) => v * from!) as Vec3, way));
  });
  const R = c.p("camera.radius"), segments = c.p("camera.corners"), [jo, jw] = c.arr("camera.joint") as Vec2, [pr, p0, p1] = c.arr("camera.pivot") as Vec3, joint = k.rotate(ringOf(k, R - 2 * jo, R + jo, -jw, jw, segments), [0, 1, 0], Math.PI / 2), pivot = aim(k, k.cylinder(pr, p1 - p0, { segments, bevel: jo }), [0, p0, 0], [0, 1, 0]);
  return [k.part(SHELL, joint, ...pair(k, pivot), k.sphere(R, { segments })), k.part(GLOSS, ...windows.map((w) => w[0]!)), k.part("lens_glass", ...windows.map((w) => w[1]!))];
}

// ---- engine and propeller
function engine(c: Ctx): Part[] {
  const k = c.kit, segments = c.p("engine.corners"), bevel = c.p("engine.edge"), z = c.p("engine.high"), [from, to, r] = c.arr("engine.case") as Vec3, [end, shaft] = c.arr("engine.shaft") as Vec2;
  const [back, out, thin, wide] = c.arr("engine.barrel") as [number, number, number, number], [first, last, thick] = c.arr("engine.fins") as Vec3, n = c.p("engine.fin_count");
  // a cylinder with its fins, one outline turned about its own axis; then laid to the left
  const outline: Vec2[] = [[0, 0], [thin, 0], ...Array.from({ length: n }, (_, i): Vec2[] => { const at = mix(first, last, i / (n - 1)); return [[thin, at], [wide, at], [wide, at + thick], [thin, at + thick]]; }).flat(), [thin, out], [0, out]];
  const barrel = k.translate(k.rotate(turned(k, outline, segments), [1, 0, 0], -Math.PI / 2), [x(c, back), 0, z]);
  const [ca, cb, left, high, cr] = c.arr("engine.can") as [number, number, number, number, number], can = k.translate(k.rotate(k.rotate(k.translate(k.cylinder(cr, cb - ca, { segments, bevel: 2 * bevel }), [0, 0, (ca - cb) / 2]), [0, 1, 0], Math.PI / 2), [0, 0, 1], c.p("engine.can_turned")), [x(c, (ca + cb) / 2), left, high]);
  const [sl, sr, sa, sb] = c.arr("engine.stub") as [number, number, number, number];
  const [pr, pl] = c.arr("engine.plug") as Vec2, plug = aim(k, k.cylinder(pr, pl, { segments: segments / 2, bevel: pr / 3 }), [x(c, back), out - bevel, z], [0, 1, 0]), [wr, bend] = c.arr("engine.lead_size") as Vec2, lead = k.tubePath(bends((c.arr("engine.lead") as Vec3[]).map(([b, side, up]): Vec3 => [x(c, b), side, z + up]), bend), wr, { segments: segments / 3 });
  const [ib, il, iw, ih] = c.arr("engine.intake") as [number, number, number, number], intake = k.translate(k.box(il, iw, r + ih, { bevel }), [x(c, ib), 0, z]), [br, flats, high1] = c.arr("engine.bolt") as Vec3, heads = laid(c, around(k, k.translate(hex(k, flats, high1), [br, 0, 0]), c.p("engine.bolts")), to, 0, z);
  return [k.part(BLACK, ...pair(k, plug, lead), intake), k.part("bare_alu", heads, laid(c, k.cylinder(r, to - from, { segments, bevel }), from, 0, z), laid(c, k.cylinder(shaft, end - to + bevel, { segments }), to - bevel, 0, z), ...pair(k, barrel)), k.part("can_brown", can, k.translate(k.cylinder(sr, sb - sa, { segments }), [x(c, back), sl, sa]))];
}
/** Drawn lying, its air going down; its joint sets it upright. The hub ends in a round cone behind. */
function pusher(c: Ctx): Part[] {
  const k = c.kit, bolt = c.p("propeller.bolt"), reach = c.p("propeller.radius") - bolt, list = (key: string) => c.arr("propeller." + key) as number[], [chord, thick, behind] = ["chord", "thick", "behind"].map(list) as [number[], number[], number[]];
  const { blades, tips } = propeller(k, { stations: list("out").map((s, i): Station => [s * reach, chord[i]!, thick[i]!, behind[i]!]), pitch: list("pitch"), bolt, off: list("off"), hang: 0, tip: c.p("propeller.tip"), way: 1, points: c.p("propeller.points"), soft: c.p("propeller.soft") });
  const [r, ahead, rear, end] = list("hub") as [number, number, number, number], n = 6, cone = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = (Math.PI * i) / (2 * n); return [i ? r * Math.sin(a) : 0, -rear - (end - rear) * Math.cos(a)]; });
  return [k.part("rotor_black", ...blades, turned(k, [...cone, [r, ahead], [0, ahead]], c.p("propeller.corners"))), k.part("blade_yellow", ...tips)];
}

// ---- aerials, on the skin of the wing
function aerials(c: Ctx): Part[] {
  const k = c.kit, segments = c.p("aerials.corners"), w = outer(c), [y, long, r, gap] = c.arr("aerials.whip") as [number, number, number, number], under = point(w, y, c.p("aerials.whip_at"), -1), leans = c.arr("aerials.leans") as Vec2;
  const whip = (lean: number, side: number) => { const top: Vec3 = [under[0], side * y, under[2] - gap - r]; return k.tubePath([top, [top[0] - long * Math.sin(lean), top[1], top[2] - long * Math.cos(lean)]], r, { segments }); };
  const [dy, dr, dh, dgap] = c.arr("aerials.disc") as [number, number, number, number], on = point(w, w.sections[0]!.y, c.p("aerials.disc_at"), 1), disc = k.translate(k.cylinder(dr, dh, { segments: 2 * segments, bevel: dh / 4 }), [on[0], dy, on[2] + dgap]);
  const [back, length, left, high, ar] = c.arr("aerials.air") as [number, number, number, number, number], air: Mesh = laid(c, k.cylinder(ar, length, { segments, bevel: ar / 4 }), back - length, left, high);
  const [fr, fh] = c.arr("aerials.foot") as Vec2, foot = k.translate(k.cylinder(fr, fh, { segments, bevel: fr / 4 }), [under[0], y, under[2] - gap - fh]), [ur, ul] = c.arr("aerials.air_foot") as Vec2;
  return [k.part(BLACK, ...pair(k, foot), laid(c, k.cylinder(ur, ul, { segments, bevel: ur / 4 }), back - ul - ur / 6, left, high), whip(leans[0], 1), whip(leans[1], -1), ...pair(k, disc), air)];
}

export const components: GroupModule["components"] = { C_pod: pod, C_camera_ball: mount, C_camera_eye: ball, C_engine: engine, C_propeller: pusher, C_aerials: aerials };
