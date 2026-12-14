// The fixed radio and the map screen on one stand at the middle of the dashboard, turned to the driver: screen, control head of the radio
// under it, handset in its cradle beside it, curled cord. Drawn in the vehicle's frame.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../../generator/kit.ts";
import type { Vec3 } from "../../../../generator/math.ts";
import { bends } from "../../../../generator/lattice.ts";
import { panel, softRect } from "../../../../generator/panels.ts";
import { plane, type CabRoom } from "./cab-room.ts";

/** A lit screen as a thin closed plate: the picture on its front, the picture's dark edge on the others. */
function lit(w: number, h: number, t: number): Mesh {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [], corner = (i: number) => [i & 1 ? w / 2 : -w / 2, i & 2 ? h / 2 : -h / 2, i & 4 ? t : 0];
  for (const [q, n] of [[[4, 5, 7, 6], [0, 0, 1]], [[0, 2, 3, 1], [0, 0, -1]], [[0, 1, 5, 4], [0, -1, 0]], [[2, 6, 7, 3], [0, 1, 0]], [[0, 4, 6, 2], [-1, 0, 0]], [[1, 3, 7, 5], [1, 0, 0]]] as const) {
    const at = positions.length / 3; for (const i of q) { positions.push(...corner(i)); normals.push(...n); uvs.push(...(n[2] === 1 ? [i & 1 ? 1 : 0, i & 2 ? 0 : 1] : [0, 0])); } indices.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  return { positions, normals, uvs, indices };
}

export function terminal(c: Ctx, r: CabRoom): Part[] {
  const k = c.kit, edge = c.p("radio_terminal.edge"), yaw = c.p("radio_terminal.turned"), [sx, sy, sz] = c.arr("radio_terminal.screen_at") as Vec3, S = plane([sx, sy, sz], c.p("radio_terminal.tilt"), yaw), [w, h, t, q] = c.arr("radio_terminal.screen") as number[], [lw, lh] = c.arr("radio_terminal.picture") as number[], dark: Mesh[] = [];
  const box = (a: number, b: number, bw: number, bh: number, radius: number, d0: number, d1: number, bevel = edge) => panel(softRect(a - bw / 2, b - bh / 2, a + bw / 2, b + bh / 2, radius), S.at, d0, d1, { bevel });
  const picture = S.mesh(k.translate(lit(lw, lh, edge / 2), [0, (h - lh) / 3, 0])); dark.push(box(0, 0, w, h, q, -t, 0));
  const [kw, kh, kp, kn] = c.arr("radio_terminal.keys") as number[]; for (let i = 0; i < kn; i++) dark.push(box((i - (kn - 1) / 2) * kp, -h / 2 + (h - lh) / 3, kw, kh, 0, -edge, edge, edge / 2));
  // control head of the radio on two lugs under the screen: a small dark display, keys, knob
  const [cw, ch, ct, gap] = c.arr("radio_terminal.head") as number[], cb = -h / 2 - gap - ch / 2, [dw, dh, da] = c.arr("radio_terminal.head_picture") as Vec3, [nr, na] = c.arr("radio_terminal.head_knob") as number[];
  dark.push(box(0, cb, cw, ch, 2 * edge, -ct, 0), ...[1, -1].map((s) => box((s * cw) / 3, -h / 2 - gap / 2, gap, 3 * gap, 0, -ct / 2, -ct / 4, 0)), S.mesh(k.translate(k.cylinder(nr, nr, { segments: 12, bevel: edge / 2 }), [na, cb, 0])));
  for (const s of [0, 1, 2]) for (const u of [-1, 1]) dark.push(box(-na + s * kw, cb + (u * ch) / 5, (2 * kw) / 3, kh, 0, -edge, edge, edge / 2));
  dark.push(box(da, cb, dw, dh, edge / 2, -edge, edge / 2, 0));
  // the stand: a foot on the dashboard, a bent tube, a ball joint behind the screen, a branch to the cradle
  const [fx, fy, fw, fl, ft] = c.arr("radio_terminal.foot") as number[], [tubeR, up, bend] = c.arr("radio_terminal.stand") as Vec3, ball = S.at(0, 0, -t - tubeR), knee: Vec3 = [fx, fy, sz + up];
  dark.push(panel(softRect(fx - fw / 2, fy - fl / 2, fx + fw / 2, fy + fl / 2, fw / 4), r.top, 0, ft, { bevel: edge / 2 }), k.tubePath(bends([r.top(fx, fy, ft / 2), knee, ball], bend, 5), tubeR, { segments: 10 }), k.translate(k.sphere((3 * tubeR) / 2, { segments: 8 }), ball), S.mesh(k.translate(k.cylinder(3 * tubeR, tubeR, { segments: 16, bevel: edge / 2 }), [0, 0, -t - tubeR / 2])));
  const H = plane(c.arr("radio_terminal.handset_at") as Vec3, c.p("radio_terminal.handset_tilt"), yaw), [pw, ph, pt, pd] = c.arr("radio_terminal.cradle") as number[], rows = c.arr("radio_terminal.handset") as number[][];
  dark.push(panel(softRect(-pw / 2, -ph / 2, pw / 2, ph / 2, 2 * edge, 3), H.at, -pd - pt, -pd, { bevel: edge / 2 }), k.tubePath([[fx, fy, sz], H.at(0, 0, -pd - pt)], tubeR / 2, { segments: 8 }));
  for (const s of [1, -1]) dark.push(panel(softRect(-pw / 2, (s * ph) / 3 - edge, pw / 2, (s * ph) / 3 + edge, 0), H.at, -pd - edge / 2, -pd / 2));
  // the handset: rows along it [along, half width, back, front]; the ends hold microphone and earpiece and stand forward to the cradle
  dark.push(k.loft(rows.map(([b, half, d0, d1]) => softRect(-half, d0, half, d1, Math.min(half, (d1 - d0) / 2) * 0.5, 2).map(([a, d]) => H.at(a, b, d))), { crease: c.p("cab.soft_crease") }));
  const [coil, wire, sag] = c.arr("radio_terminal.cord") as Vec3, turns = c.p("radio_terminal.cord_turns"), from = H.at(0, rows[0][0], 0), to = S.at(cw / 2, cb, -ct / 2), n = turns * 5;
  dark.push(k.tubePath(Array.from({ length: n + 1 }, (_, i): Vec3 => { const s = i / n, a = (i * 2 * Math.PI) / 5, e = coil * Math.min(1, 2 * turns * Math.min(s, 1 - s)), m = from.map((v, j) => v + (to[j] - v) * s); return [m[0] + e * Math.cos(a), m[1], m[2] + e * Math.sin(a) - sag * 4 * s * (1 - s)]; }), wire, { segments: 4, crease: 90 }));
  return [k.part("plastic_black", ...dark), k.part("screen_map", picture)];
}
