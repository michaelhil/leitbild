// The cabin: what is seen through the windows and from the driver's seat. Plain bodies in the right places.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { bar, lattice } from "../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { softBox } from "../../../generator/panels.ts";
import { dial } from "../../../generator/road-fittings.ts";
import { rounded, turned, TAU, type Corner } from "../../../generator/skin.ts";
import { onGlass } from "./body.ts";
import { shape } from "./lib/shape.ts";

type Six = [number, number, number, number, number, number];
const block = (c: Ctx, [x0, x1, y0, y1, z0, z1]: Six, bevel = 0) => c.kit.translate(c.kit.box(x1 - x0, y1 - y0, z1 - z0, { bevel }), [(x0 + x1) / 2, (y0 + y1) / 2, z0]);
/** A thin plate with a picture on its front, which looks along +z; the picture's dark edge is on the others. */
function lit(w: number, h: number, t: number): Mesh {
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (const [q, n] of [[[4, 5, 7, 6], [0, 0, 1]], [[0, 2, 3, 1], [0, 0, -1]], [[0, 1, 5, 4], [0, -1, 0]], [[2, 6, 7, 3], [0, 1, 0]], [[0, 4, 6, 2], [-1, 0, 0]], [[1, 3, 7, 5], [1, 0, 0]]] as const) {
    const at = positions.length / 3; for (const i of q) { positions.push(i & 1 ? w / 2 : -w / 2, i & 2 ? h / 2 : -h / 2, i & 4 ? t : 0); normals.push(...n); uvs.push(...(n[2] === 1 ? [i & 1 ? 1 : 0, i & 2 ? 0 : 1] : [0, 0])); } indices.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  return { positions, normals, uvs, indices };
}
/** A seat of the given width with its back at x: cushion, back, and headrests at these places across. */
function seat(c: Ctx, x: number, y: number, wide: number, heads: number[]): Mesh[] {
  const { kit } = c, [cl, , ch, cz] = c.arr("seat.cushion") as [number, number, number, number], [bt, , bh, bz] = c.arr("seat.back") as [number, number, number, number], [ht, hw, hh, hz] = c.arr("seat.head") as [number, number, number, number], lean = c.p("seat.lean"), r = c.p("seat.round"), n = c.p("fine.turn");
  const leans = (m: Mesh, z: number, dy = 0) => kit.translate(kit.rotate(kit.translate(m, [0, 0, z - bz]), [0, 1, 0], -lean), [x, y + dy, bz]); return [kit.translate(softBox(cl, wide, ch, r, n), [x + cl / 2 - bt / 2, y, cz]), leans(softBox(bt, wide, bh, r, n), bz), ...heads.map((q) => leans(softBox(ht, hw, hh, r * 0.8, n), hz, q))];
}
/** A drawing [ahead, up] made solid between two places across. */
const across = (c: Ctx, key: string, from: number, to: number) => c.kit.translate(c.kit.rotate(c.kit.extrude(rounded(c.arr(key) as Corner[]), to - from), [1, 0, 0], TAU / 4), [0, to, 0]);
/** The instruments behind the steering wheel: a housing with a hood and two cheeks, and in it dials on a face that leans toward the eye. */
function instruments(c: Ctx): { dark: Mesh[]; bright: Mesh[] } {
  const { kit } = c, [y, half, cheek] = c.arr("room.cluster") as Vec3, [fx, fz] = c.arr("room.dials_foot") as Vec2, lean = c.p("room.dials_lean"), [rim, raised, hand] = c.arr("room.dial") as Vec3, [sweep, long, wide] = c.arr("room.scale") as Vec3;
  const dials = (c.arr("room.dials") as [number, number, number, number, number][]).map(([aside, up, radius, shows, marks]) => { const d = dial(kit, { radius, rim, raised, hand, shows, marks, sweep, long: long * radius, wide, corners: c.p("fine.dial") }), on = (m: Mesh) => kit.translate(kit.rotate(m, [0, 1, 0], -lean), [fx + up * Math.cos(lean), y + aside, fz + up * Math.sin(lean)]); return { face: on(d.face), bright: d.bright.map(on) }; });
  return { dark: [across(c, "room.cluster_hood", y - half, y + half), across(c, "room.cluster_cheek", y - half - cheek, y - half), across(c, "room.cluster_cheek", y + half, y + half + cheek), ...dials.map((d) => d.face)], bright: dials.flatMap((d) => d.bright) };
}
/** What closes the dashboard to the windscreen: from the foot of the glass back under the dashboard's top. */
function ledge(c: Ctx): Mesh {
  const [half, up, within, x, z, thick] = c.arr("room.ledge") as Six, n = c.p("fine.cowl"), glass = onGlass(c, shape(c), true);
  return lattice(n, 1, (i, j, s) => { const [a, b, h] = glass(half * (2 * i / n - 1), up, -within); return j ? [Math.min(x, a - thick), b, z - (s ? 0 : thick)] : [a, b, h - (s ? 0 : thick)]; });
}

export const components: GroupModule["components"] = {
  C_cabin: (c) => {
    const { kit } = c, e = c.p("room.edge"), half = c.p("room.dash_wide"), [sx, sy] = c.arr("seat.at") as Vec2, wide = (c.arr("seat.cushion") as number[])[1]!, [rx, rw, rh] = c.arr("seat.rear") as Vec3, door = block(c, c.arr("room.doors"), e), shown = instruments(c);
    const dash = kit.translate(kit.rotate(kit.extrude(rounded(c.arr("room.dash") as Corner[]), 2 * half), [1, 0, 0], TAU / 4), [0, half, 0]);
    return [kit.part("cabin_dark", dash, door, kit.mirrorY(door), ...(c.arr("room.tunnel") as Six[]).map((q) => block(c, q, e)), block(c, c.arr("room.boot"), e), ...seat(c, sx, sy, wide, [0]), ...seat(c, sx, -sy, wide, [0]), ...seat(c, rx, 0, rw, [-rh, rh]), ledge(c), ...shown.dark), kit.part("plate_white", ...shown.bright), kit.part("lining_grey", block(c, c.arr("room.floor")))];
  },
  C_steering_wheel: (c) => {
    const { kit } = c, [R, r] = c.arr("wheel_in_hand.rim") as Vec2, [hr, hd, sw, st] = c.arr("wheel_in_hand.hub") as [number, number, number, number], [n, m] = c.arr("wheel_in_hand.faces") as Vec2;
    const rim = turned(kit, Array.from({ length: m }, (_, i): Vec2 => [R + r * Math.cos((i / m) * TAU), r * Math.sin((i / m) * TAU)]), n), spoke = kit.translate(kit.box(R - hr + r / 2, sw, st), [(R + hr) / 2, 0, -hd / 2]), column = kit.translate(bar(r * 2, hd * 5, m), [0, 0, -hd * 5.5]);
    // two spokes to the sides, one down; the wheel's own x looks forward and up
    return [kit.part("trim_dark", rim, kit.translate(kit.cylinder(hr, hd, { segments: n, bevel: hd / 6 }), [0, 0, -hd * 0.75]), column, ...[TAU / 4, TAU / 2, -TAU / 4].map((a) => kit.rotate(spoke, [0, 0, 1], a)))];
  },
  C_map_screen: (c) => {
    const { kit } = c, [w, h, t, rim] = c.arr("screen.size") as [number, number, number, number], [rw, rh, rd, below] = c.arr("screen.radio") as [number, number, number, number], face = (m: Mesh) => kit.rotate(kit.rotate(m, [1, 0, 0], TAU / 4), [0, 0, 1], -TAU / 4);
    // it looks back at the crew: its picture's right is the car's right
    const box = kit.translate(kit.box(t, w + 2 * rim, h + 2 * rim, { bevel: t / 5 }), [t / 2, 0, below + rh]), picture = kit.translate(face(lit(w, h, t / 6)), [-t / 6 + t / 6 - t / 100, 0, below + rh + rim + h / 2]);
    // behind the picture a housing that draws in toward its back; on the radio two knobs and a row of keys
    const [deep, less, knob, stands, keys, key] = c.arr("screen.housing") as Six, ring = (by: number, x: number): Vec3[] => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]): Vec3 => [x, a * (w / 2 + rim - by), below + rh + h / 2 + rim + b * (h / 2 + rim - by)]), shell = kit.loft([ring(rim, 0.9 * t), ring(less, t + deep)], { capStart: true, capEnd: true }), mid = below / 2 + rh / 2;
    const knobs = [1, -1].map((g) => kit.translate(kit.rotate(kit.cylinder(knob, stands, { segments: 16, bevel: stands / 6 }), [0, 1, 0], -TAU / 4), [t / 10, g * (rw / 2 - 1.6 * knob), mid])), row = Array.from({ length: keys }, (_, i) => kit.translate(kit.box(stands / 2, key, key), [0, (i - (keys - 1) / 2) * 1.5 * key, mid - key / 2]));
    return [kit.part("lining_grey", ...row), kit.part("trim_dark", box, shell, ...knobs, kit.translate(kit.box(rd, rw, rh, { bevel: t / 5 }), [rd / 2, 0, below / 2]), kit.translate(kit.box(t, rim * 4, below + rh + h / 2), [t * 1.6, 0, 0])), kit.part("screen_map", picture)];
  },
};
