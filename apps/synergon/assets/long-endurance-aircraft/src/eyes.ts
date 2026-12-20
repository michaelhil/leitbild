// The camera ball, the pilot's cameras in the tip of the nose, aerials, the air speed tube, lamps and the skid. What stands on the skin stands a hair off it.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { lamp, lens } from "../../../generator/lens.ts";
import { aim, ringOf } from "../../../generator/skin.ts";
import { row } from "./lib/hull.ts";
import { laid, x } from "./lib/place.ts";

const BLACK = "frame_black", GLOSS = "gloss_black", LIGHT = "lamp_white";

// ---- the ball: what turns it round, and the ball itself; nought is its middle
function mount(c: Ctx): Part[] { const k = c.kit, [r, from, to] = c.arr("camera.mount") as Vec3; return [k.part(BLACK, k.translate(k.cylinder(r, to - from, { segments: c.p("camera.corners") }), [0, 0, from]))]; }
function ball(c: Ctx): Part[] {
  const k = c.kit, corners = c.p("camera.window_corners"), toward = c.arr("camera.toward") as Vec2[], rim = c.p("camera.rim");
  const windows = (c.arr("camera.window") as number[][]).map(([radius, from, high, deep, glass, dome], i) => {
    const [left, up] = toward[i]!, way: Vec3 = [Math.cos(up) * Math.cos(left), Math.cos(up) * Math.sin(left), Math.sin(up)], one = lens(k, { radius: radius!, high: high!, rim: Math.min(rim, radius! / 4), deep: deep!, steps: 2, glass: glass!, dome: dome!, corners });
    return [one.rings, one.glass].map((m) => aim(k, m, way.map((v) => v * from!) as Vec3, way));
  });
  const R = c.p("camera.radius"), segments = c.p("camera.corners"), [jo, jw] = c.arr("camera.joint") as Vec2, [pr, p0, p1] = c.arr("camera.pivot") as Vec3, joint = k.rotate(ringOf(k, R - 2 * jo, R + jo, -jw, jw, segments), [0, 1, 0], Math.PI / 2), pivot = aim(k, k.cylinder(pr, p1 - p0, { segments, bevel: jo }), [0, p0, 0], [0, 1, 0]);
  return [k.part("shell_paint", joint, pivot, k.mirrorY(pivot), k.sphere(R, { segments })), k.part(GLOSS, ...windows.map((w) => w[0]!)), k.part("lens_glass", ...windows.map((w) => w[1]!))];
}

function fittings(c: Ctx): Part[] {
  const k = c.kit, segments = c.p("fittings.corners"), gap = c.p("fittings.gap"), four = (key: string) => c.arr("fittings." + key) as [number, number, number, number], black: Mesh[] = [], light: Mesh[] = [];
  const top = (back: number) => row(c, back).top + gap, upright = (m: Mesh, back: number, z: number) => k.translate(m, [x(c, back), 0, z]);
  // the air speed tube on its post; the skin rises to the rear there, so the post stands off its rear side
  const [begins, long, r, up] = four("tube"), stands = begins + long - 2 * r; black.push(laid(c, k.cylinder(r, long, { segments, bevel: r / 4 }), begins, 0, top(stands) + up), upright(k.cylinder(r / 2, up - (top(stands + r) - top(stands)), { segments }), stands, top(stands + r)));
  const [bandR, bandW, ...bandAt] = c.arr("fittings.bands") as [number, number, number, number], [dr, dh] = c.arr("fittings.disc") as Vec2; for (const t of bandAt) black.push(laid(c, k.cylinder(bandR * r, bandW * long, { segments }), begins + t * long, 0, top(stands) + up)); for (const back of c.arr("fittings.discs") as number[]) black.push(upright(k.cylinder(dr, dh, { segments: 2 * segments, bevel: dh / 4 }), back, top(back)));
  // on the back: a flat aerial with a cross bar, a ball on a stalk; under the engine bay two flat ones
  const [bb, bh, bl, bt, bw] = c.arr("fittings.blade") as [number, number, number, number, number]; black.push(upright(k.box(bl, bt, bh, { bevel: bt / 4 }), bb, top(bb)), upright(k.box(bl / 3, bw, bt, { bevel: bt / 4 }), bb, top(bb) + bh - bt));
  const [sb, sr, sh, st] = four("ball"); black.push(upright(k.sphere(sr, { segments }), sb, top(sb) + sh), upright(k.cylinder(st, sh, { segments }), sb, top(sb)));
  const [under, [uh, ul]] = c.arr("fittings.under") as [Vec2, Vec2]; for (const back of under) black.push(upright(k.box(ul, bt, uh, { bevel: bt / 4 }), back, row(c, back).low - gap - uh));
  // the skid: a strut swept back from the belly, both its ends square to it, and its rubber foot
  const [from, to, low, thick] = four("skid"), [pl, pw, pt] = c.arr("fittings.pad") as Vec3, start = row(c, from).low - gap, slant = Math.hypot(to - from, start - low), lift = (thick * (to - from)) / slant; black.push(k.tubePath([[x(c, from), 0, start - lift], [x(c, to), 0, low + pt / 2 + lift]], thick, { segments }), upright(k.box(pl, pw, pt, { bevel: pt / 4 }), to, low));
  // lamps: the flash looks up, the other one back
  const [fb, fr, fh] = c.arr("fittings.flash") as Vec3, flash = lamp(k, fr, fh, segments), [rb, rr, rl, rh] = four("behind"), rear = lamp(k, rr, rl, segments), back = (m: Mesh) => aim(k, m, [x(c, rb), 0, top(rb) - gap + rh], [-1, 0, 0]);
  black.push(upright(flash.rings, fb, top(fb)), back(rear.rings), k.translate(k.box(rl, rr, rh, { bevel: 0 }), [x(c, rb + rl / 2), 0, top(rb)])); light.push(upright(flash.glass, fb, top(fb)), back(rear.glass));
  // the pilot's two cameras, one over the other, on the flat tip of the nose
  const high = c.p("pilot.high"), eyes = (c.arr("pilot.lens") as Vec2[]).map(([z, er]) => ({ z, one: lamp(k, er, high, c.p("pilot.corners")) })), ahead = (m: Mesh, z: number) => aim(k, m, [x(c, 0) + gap, 0, z], [1, 0, 0]);
  return [k.part(BLACK, ...black, ...eyes.map((e) => ahead(e.one.rings, e.z))), k.part(LIGHT, ...light), k.part(GLOSS, ...eyes.map((e) => ahead(e.one.glass, e.z)))];
}

export const components: GroupModule["components"] = { C_camera_ball: mount, C_camera_eye: ball, C_fittings: fittings };
