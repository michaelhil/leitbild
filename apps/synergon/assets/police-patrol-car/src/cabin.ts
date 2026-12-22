// The cabin: what is seen through the windows and from the driver's seat. Plain bodies in the right places.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import { bar } from "../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { softBox } from "../../../generator/panels.ts";
import { around, rounded, turned, TAU, type Corner } from "../../../generator/skin.ts";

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

export const components: GroupModule["components"] = {
  C_cabin: (c) => {
    const { kit } = c, e = c.p("room.edge"), half = c.p("room.dash_wide"), [sx, sy] = c.arr("seat.at") as Vec2, wide = (c.arr("seat.cushion") as number[])[1]!, [rx, rw, rh] = c.arr("seat.rear") as Vec3, door = block(c, c.arr("room.doors"), e), [ix, iy, iz, iw, ih, it] = c.arr("room.cluster") as Six;
    const dash = kit.translate(kit.rotate(kit.extrude(rounded(c.arr("room.dash") as Corner[]), 2 * half), [1, 0, 0], TAU / 4), [0, half, 0]);
    return [kit.part("cabin_dark", dash, door, kit.mirrorY(door), ...(c.arr("room.tunnel") as Six[]).map((q) => block(c, q, e)), block(c, c.arr("room.boot"), e), ...seat(c, sx, sy, wide, [0]), ...seat(c, sx, -sy, wide, [0]), ...seat(c, rx, 0, rw, [-rh, rh]), kit.translate(kit.box(it, iw, ih, { bevel: it / 4 }), [ix, iy, iz])), kit.part("lining_grey", block(c, c.arr("room.floor")))];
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
    return [kit.part("trim_dark", box, kit.translate(kit.box(rd, rw, rh, { bevel: t / 5 }), [rd / 2, 0, below / 2]), kit.translate(kit.box(t, rim * 4, below + rh + h / 2), [t * 1.6, 0, 0])), kit.part("screen_map", picture)];
  },
};
