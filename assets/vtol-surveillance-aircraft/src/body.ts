// The egg with the round opening in its chin, the camera ball that is half sunk in it, the bare engine, the propeller, the aerials.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lens } from "../../../generator/lens.ts";
import { propeller, type Station } from "../../../generator/rotor.ts";
import { aim, mix, ringOf, turned } from "../../../generator/skin.ts";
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
function pod(c: Ctx): Part[] {
  const k = c.kit, rows = c.arr("pod.rows") as Row[], [r] = c.arr("pod.pocket") as Vec2, [at, high] = c.arr("camera.at") as Vec2, steps = c.p("pod.pocket_steps");
  const between = (back: number): Row => { const i = Math.max(1, rows.findIndex((q) => q[0] >= back)), a = rows[i - 1]!, b = rows[i]!, t = (back - a[0]) / (b[0] - a[0]); return a.map((v, j) => mix(v, b[j]!, t)) as Row; };
  // where the opening is, its own places; elsewhere those of the list
  const opening = Array.from({ length: steps + 1 }, (_, i) => between(at - r * Math.cos((Math.PI * i) / steps))), all = [...rows.filter((q) => Math.abs(q[0] - at) > r + c.p("pod.seam")), ...opening].sort((a, b) => a[0] - b[0]);
  const [ri, ro, low, top] = c.arr("pod.collar") as [number, number, number, number], [back, cr, ch, stands] = c.arr("pod.cap") as [number, number, number, number], segments = c.p("pod.collar_corners");
  if (!(low > high)) throw new Error("the collar has to lie above the middle of the ball");
  return [k.part(SHELL, k.loft(all.map((q) => section(c, q)), { crease: 40 })), k.part(BLACK, k.translate(ringOf(k, ri, ro, low, top, segments), [x(c, at), 0, 0])),
    k.part(HAND, k.translate(k.cylinder(cr, ch, { segments: c.p("pod.corners"), bevel: ch / 4 }), [x(c, back), 0, stands]))];
}

// ---- the ball: what turns it round, and the ball itself; nought is its middle
function mount(c: Ctx): Part[] { const k = c.kit, [r, from, to] = c.arr("camera.mount") as Vec3; return [k.part(BLACK, k.translate(k.cylinder(r, to - from, { segments: c.p("camera.corners") }), [0, 0, from]))]; }
function ball(c: Ctx): Part[] {
  const k = c.kit, corners = c.p("camera.window_corners"), toward = c.arr("camera.toward") as Vec2[], rim = c.p("camera.rim");
  const windows = (c.arr("camera.window") as number[][]).flatMap(([radius, from, high, deep, glass, dome], i) => {
    const [left, up] = toward[i]!, way: Vec3 = [Math.cos(up) * Math.cos(left), Math.cos(up) * Math.sin(left), Math.sin(up)], one = lens(k, { radius: radius!, high: high!, rim: Math.min(rim, radius! / 4), deep: deep!, steps: 2, glass: glass!, dome: dome!, corners });
    return [one.rings, one.glass].map((m) => aim(k, m, way.map((v) => v * from!) as Vec3, way));
  });
  return [k.part(SHELL, k.sphere(c.p("camera.radius"), { segments: c.p("camera.corners") })), k.part(GLOSS, ...windows)];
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
  return [k.part("bare_alu", laid(c, k.cylinder(r, to - from, { segments, bevel }), from, 0, z), laid(c, k.cylinder(shaft, end - to + bevel, { segments }), to - bevel, 0, z), ...pair(k, barrel)), k.part("can_brown", can, k.translate(k.cylinder(sr, sb - sa, { segments }), [x(c, back), sl, sa]))];
}
/** Drawn lying, its air going down; its joint sets it upright. The hub ends in a round cone behind. */
function pusher(c: Ctx): Part[] {
  const k = c.kit, bolt = c.p("propeller.bolt"), reach = c.p("propeller.radius") - bolt, list = (key: string) => c.arr("propeller." + key) as number[], [chord, thick, behind] = ["chord", "thick", "behind"].map(list) as [number[], number[], number[]];
  const { blades, tips } = propeller(k, { stations: list("out").map((s, i): Station => [s * reach, chord[i]!, thick[i]!, behind[i]!]), pitch: list("pitch"), bolt, off: list("off"), hang: 0, tip: c.p("propeller.tip"), way: 1, points: c.p("propeller.points") });
  const [r, ahead, rear, end] = list("hub") as [number, number, number, number], n = 6, cone = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = (Math.PI * i) / (2 * n); return [i ? r * Math.sin(a) : 0, -rear - (end - rear) * Math.cos(a)]; });
  return [k.part("rotor_black", ...blades, turned(k, [...cone, [r, ahead], [0, ahead]], c.p("propeller.corners"))), k.part("blade_yellow", ...tips)];
}

// ---- aerials, on the skin of the wing
function aerials(c: Ctx): Part[] {
  const k = c.kit, segments = c.p("aerials.corners"), w = outer(c), [y, long, r, gap] = c.arr("aerials.whip") as [number, number, number, number], under = point(w, y, c.p("aerials.whip_at"), -1), leans = c.arr("aerials.leans") as Vec2;
  const whip = (lean: number, side: number) => { const top: Vec3 = [under[0], side * y, under[2] - gap - r]; return k.tubePath([top, [top[0] - long * Math.sin(lean), top[1], top[2] - long * Math.cos(lean)]], r, { segments }); };
  const [dy, dr, dh, dgap] = c.arr("aerials.disc") as [number, number, number, number], on = point(w, w.sections[0]!.y, c.p("aerials.disc_at"), 1), disc = k.translate(k.cylinder(dr, dh, { segments: 2 * segments, bevel: dh / 4 }), [on[0], dy, on[2] + dgap]);
  const [back, length, left, high, ar] = c.arr("aerials.air") as [number, number, number, number, number], air: Mesh = laid(c, k.cylinder(ar, length, { segments, bevel: ar / 4 }), back - length, left, high);
  return [k.part(BLACK, whip(leans[0], 1), whip(leans[1], -1), ...pair(k, disc), air)];
}

export const components: GroupModule["components"] = { C_pod: pod, C_camera_ball: mount, C_camera_eye: ball, C_engine: engine, C_propeller: pusher, C_aerials: aerials };
