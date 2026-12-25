// Sit-stand desk, group "frame": T-feet with the fixed outer stages of the lifting columns, the inner stages, the crossbar, and
// what is screwed under the top (an arm at each column head, the drive's control box, the cable tray, the hand control).
// Numbers: params/frame.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import { frame as hollow, softBox } from "../../../generator/panels.ts";

type P2 = [number, number];
const STEEL = "frame_black", PLASTIC = "cap_dark";
const list = (c: Ctx, key: string) => c.arr(key) as number[];
const flat = (a: number, b: number, d: number): [number, number, number] => [a, b, d];
/** Flats to a quarter turn of a rounded edge. */
const facets = (c: Ctx) => Math.round(c.p("detail.facets"));
/** A steel section or a moulding with its edges rounded: centred in x and y, standing on z = 0. */
const soft = (c: Ctx, sx: number, sy: number, sz: number, r = c.p("detail.radius")): Mesh => softBox(sx, sy, sz, r, facets(c));
/** Top of the foot above the floor (the beam with its glides). */
const footTop = (c: Ctx) => list(c, "leg.foot_size")[2]!;
/** How far the top comes down from the seated height to its lowest setting. */
const drop = (c: Ctx) => c.p("top.height") - c.p("lift.min");
/** Underside of the arms under the worktop, where the inner stages end, at the seated height. */
const headZ = (c: Ctx) => c.p("top.height") - c.p("top.thickness") - list(c, "frame.arm")[2]!;

/** Foot lying along x on two glides, a cap at each end, with the fixed outer stage standing on it: a hollow section, and a collar
 *  at its top that guides the inner stage. Node origin: on the floor under the column centre. */
function foot(c: Ctx): Part[] {
  const k = c.kit, [fl, fw] = list(c, "leg.foot_size"), [gr, gh, gi] = list(c, "foot.glide"), cap = c.p("foot.cap"), x0 = c.p("leg.foot_x"), fh = footTop(c) - gh;
  const [od, ow] = list(c, "column.outer"), [id, iw] = list(c, "column.inner"), wall = c.p("column.wall"), [ch, lip, play] = list(c, "column.collar"), r = c.p("detail.radius"), n = facets(c), top = c.p("column.sleeve_top");
  if (id + 2 * play > od - 2 * wall || iw + 2 * play > ow - 2 * wall || !(r > wall)) throw new Error("the inner stage does not fit inside the outer stage: reduce column.inner or column.wall (detail.radius must be more than the wall)");
  const section = (sx: number, sy: number, rr: number) => k.roundedRectOutline(sx, sy, rr, n);
  const beam = k.translate(soft(c, fl - 2 * cap, fw, fh), [x0, 0, gh]);
  const sleeve = hollow(section(od, ow, r), section(od - 2 * wall, ow - 2 * wall, r - wall), flat, footTop(c), top - ch);
  const collar = hollow(section(od + 2 * lip, ow + 2 * lip, r + lip), section(id + 2 * play, iw + 2 * play, r + play), flat, top - ch, top);
  const ends = [1, -1].flatMap((s) => [
    k.translate(soft(c, cap, fw, fh), [x0 + s * (fl - cap) / 2, 0, gh]),
    k.translate(k.cylinder(gr, gh, { segments: 8 * n, bevel: gh / 4 }), [x0 + s * (fl / 2 - gi), 0, 0]),
  ]);
  return [k.part(STEEL, beam, sleeve), k.part(PLASTIC, collar, ...ends)];
}

/** Inner stage, hung from the arm under the worktop. Its length keeps column.overlap inside the outer stage at the highest setting. */
function column(c: Ctx): Part {
  const k = c.kit, [id, iw] = list(c, "column.inner"), top = headZ(c), sleeveTop = c.p("column.sleeve_top");
  const low = sleeveTop - c.p("column.overlap") - (c.p("lift.max") - c.p("top.height"));
  if (low - drop(c) < footTop(c)) throw new Error("the inner stage would pass through the foot at the lowest setting: reduce column.overlap or the lift range, or raise column.sleeve_top");
  if (top - drop(c) < sleeveTop) throw new Error("the arm under the worktop would sit on the outer stage at the lowest setting: lower column.sleeve_top or raise lift.min");
  return k.part(STEEL, k.translate(k.roundedBox(id, iw, top - low, c.p("detail.radius"), { segments: facets(c), bevel: c.p("detail.bevel") }), [0, 0, low]));
}

/** An outline in x and z pushed along y, from -length / 2 to length / 2. */
function alongY(c: Ctx, outline: P2[], length: number, bevel: number): Mesh {
  const k = c.kit;
  return k.translate(k.rotate(k.extrude(outline, length, { bevel }), [1, 0, 0], Math.PI / 2), [0, length / 2, 0]);
}

export const components: GroupModule["components"] = {
  C_foot_L: foot, C_foot_R: foot,
  C_column_L: column, C_column_R: column,
  // Node origin: centre of the bar, at the underside of the worktop; hangs down. It runs from arm to arm.
  C_crossbar: (c) => {
    const k = c.kit, [d, h] = list(c, "crossbar.size"), len = 2 * c.p("leg.y") - list(c, "frame.arm")[1]!;
    return k.part(STEEL, k.translate(soft(c, d, len, h), [0, 0, -h]));
  },
  // Node origin: under the centre of the worktop, at its underside; everything hangs down from it.
  C_top_frame: (c) => {
    const k = c.kit, b = c.p("detail.bevel"), n = facets(c), y = c.p("leg.y"), depth = c.p("top.depth"), [al, aw, at, ar] = list(c, "frame.arm"), [bx, by, bz] = list(c, "frame.box");
    const arms = [1, -1].map((s) => k.translate(k.roundedBox(al, aw, at, ar, { segments: 2 * n, bevelBottom: b }), [0, s * y, -at]));
    const box = k.translate(soft(c, bx, by, bz), [c.p("crossbar.x") + list(c, "crossbar.size")[0]! / 2 + bx / 2, 0, -bz]);
    // cable tray: a folded sheet, its rear wall up to the worktop, its front wall lower so that cables can be laid in
    const [tw, tl, th, tf] = list(c, "tray.size"), s = c.p("tray.sheet"), u = tw / 2;
    const tray = k.translate(alongY(c, [[u, 0], [u - s, 0], [u - s, s - th], [s - u, s - th], [s - u, tf - th], [-u, tf - th], [-u, -th], [u, -th]], tl, s / 4), [c.p("tray.x"), 0, 0]);
    // hand control: a housing under the front edge with two keys on its face
    const [hx, hy, hz, hr] = list(c, "control.size"), [kw, kh, kp, pitch] = list(c, "control.keys"), face = -depth / 2 + c.p("control.setback"), hyc = c.p("control.y");
    if (kp > c.p("control.setback")) throw new Error("the keys of the hand control would stand out beyond the front edge: raise control.setback");
    const housing = k.translate(soft(c, hx, hy, hz, hr), [face + hx / 2, hyc, -hz]);
    const keys = [1, -1].map((side) => k.translate(k.box(kp, kw, kh, { bevel: kp / 4 }), [face - kp / 2, hyc + side * pitch / 2, -(hz + kh) / 2]));
    return [k.part(STEEL, ...arms, tray, ...keys), k.part(PLASTIC, box, housing)];
  },
};
