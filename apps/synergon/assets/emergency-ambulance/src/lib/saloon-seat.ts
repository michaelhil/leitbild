// An attendant's seat: cushions with raised sides in a plastic shell, head rest, arm rests, belt over shoulder and lap, a foot with a
// turning ring on two floor rails. It looks along +x and stands on z = 0. Sizes: [seat] in params/saloon.toml.
import type { Ctx } from "../../../../generator/assemble.ts";
import { cylinder, loft, place, type Mesh } from "../../../../generator/kit.ts";
import { add, cross, mul, norm, sub, type Vec2, type Vec3 } from "../../../../generator/math.ts";
import { dense, panel, ribbon, softBox, softRect, type Surface } from "../../../../generator/panels.ts";
import { block, tube } from "./saloon-joinery.ts";

export function seat(c: Ctx, footY: number): { pads: Mesh[]; frame: Mesh[] } {
  const [cw, cl, ct, ch, cx] = c.arr("seat.cushion") as [number, number, number, number, number], [bw, bl, bt, bz, bx] = c.arr("seat.back") as [number, number, number, number, number], [hw, hh, ht, hz] = c.arr("seat.head") as [number, number, number, number], lean = c.p("seat.lean");
  const half = c.arr("seat.pad") as Vec2[], [r, n, dip, wide] = c.arr("seat.round") as [number, number, number, number], [st, sr, si] = c.arr("seat.shell") as [number, number, number], [seamC, seamB] = c.arr("seat.seams") as [number, number];
  /** On the cushion: along it, across, up from its underside. On the backrest: up along it, across, out from its back. */
  const onSeat: Surface = (a, y, d) => [cx + a, y, ch - ct + d], onBack: Surface = (a, y, d) => [bx - a * Math.sin(lean) + d * Math.cos(lean), y, bz + a * Math.cos(lean) + d * Math.sin(lean)];
  /** A cushion laid on a surface: its cross-section drawn in where it ends and at its seam. */
  const pad = (w: number, l: number, t: number, at: Surface, seam?: number): Mesh => {
    const ends = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = (Math.PI / 2) * (i / n); return [r * (1 - Math.sin(a)), r * (1 - Math.cos(a))]; }).reverse().map(([s, e]): Vec2 => [s, e]).sort((p, q) => p[0] - q[0]);
    const stops: Vec2[] = [...ends, ...(seam ? [[seam * l - wide, 0], [seam * l, dip], [seam * l + wide, 0]] as Vec2[] : []), ...ends.map(([s, e]): Vec2 => [l - s, e]).reverse()], outline = [...half, ...half.slice(1, -1).reverse().map(([y, z]): Vec2 => [-y, z])];
    return loft(stops.map(([s, e]) => outline.map(([y, z]): Vec3 => at(s, y * (w / 2 - e), e + z * (t - 2 * e)))), { crease: 60 });
  };
  const [aw, ah, al, at, ad, pivot] = c.arr("seat.arm") as [number, number, number, number, number, number], [fl, fw, tl, tw, fr, fx] = c.arr("seat.foot") as [number, number, number, number, number, number], [rr, rh] = c.arr("seat.ring") as [number, number], [gl, gy, gw, gh] = c.arr("seat.rails") as [number, number, number, number], [plx, ply, plz] = c.arr("seat.plate") as Vec3, [vw, vt, vy, vz] = c.arr("seat.belt") as [number, number, number, number];
  const under = ch - ct - st, headFoot = (hz - bz) / Math.cos(lean), shellBack = panel(softRect(0, -bw / 2 + si, bl - si, bw / 2 - si, sr, 2), onBack, 0, -st, { bevel: st / 3 }), shellSeat = panel(softRect(0, -cw / 2 + si, cl - si, cw / 2 - si, sr, 2), onSeat, 0, -st, { bevel: st / 3 });
  const foot = loft([[gh + plz, fl, fw], [under - rh, tl, tw]].map(([z, l, w]) => softRect(fx - l! / 2, footY - w! / 2, fx + l! / 2, footY + w! / 2, fr, 3).map(([x, y]): Vec3 => [x, y, z!]))), neck = loft([[under - rh, tl, tw], [under, rr * 2, rr * 2]].map(([z, l, w]) => softRect(fx - l! / 2, footY * (z! < under ? 1 : 0) - w! / 2, fx + l! / 2, footY * (z! < under ? 1 : 0) + w! / 2, fr, 3).map(([x, y]): Vec3 => [x, y, z!])));
  const arms = [1, -1].flatMap((s) => { const z = ch + ah, a = onBack((z - bz) / Math.cos(lean), s * aw, bt / 3); return [place(softBox(al, at, ad, ad / 3, 2), [a[0] + al / 2 - ad / 2, s * aw, z - ad / 2]), place(cylinder(ad * pivot, at / 2, { segments: 14, bevel: vt }), [a[0], s * aw - (s * at) / 2, z], [-s * Math.PI / 2, 0, 0]), tube([a, onBack((z - bz) / Math.cos(lean), s * (bw / 2 - r), bt / 3)], ad / 3, 8)]; });
  // the belt is drawn fastened: from the backrest's top over the shoulder to the buckle, and across the lap
  const lie = (b: number): Vec3 => onBack(b, 0, bt), lapX = lie(0)[0] - cx + vw, low = ct / 2, edge = cw / 2 + vt;
  const roundSeat: Surface = (a, x, d) => { const s = Math.sign(a), m = Math.abs(a); return m <= edge ? [cx + x, a, ch + d] : [cx + x, s * (edge + d), ch - (m - edge)]; };
  const lap = ribbon(dense([[-edge - low, lapX], [edge + low, lapX]], low / 2, true), vw, roundSeat, 0, vt), top = onBack(bl - vz, vy, bt), clip: Vec3 = [cx + lapX, -edge, ch + vw / 2];
  const way = sub(clip, top), out = norm(cross(way, [0, -1, 0])), face = mul(out, Math.sign(out[0])), sheer = norm(cross(way, out)), over = ribbon([[0, 0], [1, 0]], vw, (a, b, d) => add(add(top, mul(way, a)), add(mul(sheer, b), mul(face, d))), 0, vt);
  const buckle = place(softBox(vw + vw / 4, vw / 2, 2 * vw, vw / 5, 1), [cx + lapX, -edge - vt, ch - vw]), outlet = place(softBox(vw / 2, vw + vw / 2, vw / 2, vw / 6, 1), onBack(bl - vz, vy, bt - vw / 4));
  const stems = [1, -1].map((s) => tube([onBack(bl - r, (s * hw) / 4, bt / 2), onBack(headFoot + r, (s * hw) / 4, bt / 2)], ad / 4, 8));
  return {
    pads: [pad(cw, cl, ct, onSeat, seamC), pad(bw, bl, bt, onBack, seamB), pad(hw, hh, ht, (a, y, d) => onBack(headFoot + a, y, d))],
    frame: [shellBack, shellSeat, foot, neck, ...[gy, -gy].map((y) => block([fx - gl / 2, fx + gl / 2], [footY + y - gw / 2, footY + y + gw / 2], [0, gh], gh / 4)), block([fx - plx / 2, fx + plx / 2], [footY - ply / 2, footY + ply / 2], [gh, gh + plz], plz / 3), place(cylinder(rr, rh / 2, { segments: 24 }), [fx, 0, under - rh / 4]), ...arms, lap, over, buckle, outlet, ...stems],
  };
}
