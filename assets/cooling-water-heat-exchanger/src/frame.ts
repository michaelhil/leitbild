// The frame: the two covers, the carrying bar with its strip, the lower guide bar, the rear column, the tightening bolts and the splash
// guards. Sizes: params/frame.toml. Every mesh is a closed solid, so that the model can be cut.
import type { GroupModule } from "../../../generator/assemble.ts";
import { alongX, alongY, alongZ, bent, beside, block, disc, hex, k, plate, polygon, reader, rodX, rounded, turnedX, turnedY, type C, type Corner, type Mesh, type Vec2 } from "./draw.ts";

const F = reader("frame"), CV = reader("covers"), B = reader("bolts"), BAR = reader("bar"), G = reader("guide"), COL = reader("column"), H = reader("hangers"), CN = reader("connections"), GD = reader("guards"), SG = reader("signs");

/** What several parts share: where the covers stand, how wide they are, where the bolts are. */
export function frame(c: C) {
  const [L, W, high] = F(c).a("size") as [number, number, number], cv = CV(c), t = cv.p("thickness"), top = cv.p("top"), [wn, za, zb] = cv.a("narrow") as [number, number, number];
  const mid = CN(c).p("apart") / 2, hw = W / 2, hn = wn / 2, step = hw - hn, front = -t - c.p("plates.pack"), back = front - t;
  const rows = B(c).a("heights"), [inner, outer] = B(c).a("apart") as [number, number], wide = B(c).p("wide_rows"), long = B(c).a("long");
  const across = (i: number) => (i < wide || i >= rows.length - wide ? outer : inner) / 2, edgeAt = (z: number) => (z <= za || z >= zb ? hw : hn);
  return { L, W, high, t, top, mid, hw, hn, step, za, zb, front, back, rows, across, edgeAt, long, column: -L + COL(c).a("channel")[1]! };
}
type Frame = ReturnType<typeof frame>;

/** The right edge of a cover (half widths from the middle line), from z0 up to z1, with the open slots of the bolts in it. */
function edge(c: C, f: Frame, z0: number, z1: number): Vec2[] {
  const r = CV(c).p("slot") / 2, line: Vec2[] = [[f.hw, z0], [f.hw, f.za], [f.hn, f.za + f.step], [f.hn, f.zb - f.step], [f.hw, f.zb], [f.hw, z1]], out: Vec2[] = [];
  line.forEach((p, i) => {
    out.push(p); const q = line[i + 1]; if (!q || q[0] !== p[0]) return;
    f.rows.forEach((h, n) => {
      if (h - r <= p[1] || h + r >= q[1]) return;
      const b = f.across(n), arc = Array.from({ length: 5 }, (_, j): Vec2 => { const a = -Math.PI / 2 - ((j + 1) * Math.PI) / 6; return [b + r * Math.cos(a), h + r * Math.sin(a)]; });
      out.push([p[0], h - r], [b, h - r], ...arc, [b, h + r], [p[0], h + r]);
    });
  });
  return out;
}
/** A whole outline from its right edge: the bottom from left to right, the edge up, the top from right to left, the left edge down. */
function outline(f: Frame, right: Vec2[], bottom: Vec2[], top: Vec2[]): Vec2[] {
  const r = right.map(([u, z]): Vec2 => [f.mid + u, z]), l = right.map(([u, z]): Vec2 => [f.mid - u, z]).reverse();
  return [...bottom.map(([u, z]): Vec2 => [f.mid + u, z]), ...r, ...top.map(([u, z]): Vec2 => [f.mid + u, z]), ...l.slice(0, -1)];
}
/** The signs on the front of the fixed cover: flat plates, each with its own piece of the one picture that holds all their faces. */
function signs(c: C, f: Frame): Mesh[] {
  const g = SG(c), [W, H] = g.a("sheet") as [number, number], t = g.p("thick");
  return (g.l("places") as [number, number, number, number, number, number, number, number][]).map(([u, z, w, h, left, top, pw, ph]) => {
    const y0 = f.mid + u - w / 2, z1 = z + h / 2, m = block([0, t], [y0, y0 + w], [z1 - h, z1]);
    return { ...m, uvs: Array.from({ length: m.positions.length / 3 }, (_, i) => [(left + ((m.positions[3 * i + 1]! - y0) * pw) / w) / W, (top + ((z1 - m.positions[3 * i + 2]!) * ph) / h) / H]).flat() };
  });
}
/** A slab of the covers' thickness stood up from x0, its edges broken. */
const slab = (c: C, o: Vec2[], holes: Vec2[][], x0: number, t: number) => alongX(plate(o, holes, t, CV(c).p("edge")), [x0, 0, 0]);

export const components: GroupModule["components"] = {
  C_fixed_cover(c) {
    const f = frame(c), cv = CV(c), cn = CN(c), [neck, n0, n1] = cv.a("neck") as [number, number, number], [fw, fh] = cv.a("feet") as [number, number];
    const right = edge(c, f, 0, neck), bottom: Vec2[] = [[-f.hw, 0], [-fw / 2, 0], [-fw / 2, fh], [fw / 2, fh], [fw / 2, 0]], top: Vec2[] = [[n0 / 2, neck], [n1 / 2, f.top], [-n1 / 2, f.top], [-n0 / 2, neck]];
    const [wall, lipD, lip] = cn.a("lining") as [number, number, number], r = cn.p("hole") / 2, heights = cn.a("heights"), ports = [0, 2 * f.mid].flatMap((y) => heights.map((z) => [y, z] as Vec2));
    const holes = ports.map(([y, z]) => polygon(y, z, r, 24));
    const paint: Mesh[] = [slab(c, outline(f, right, bottom, top), holes, -f.t, f.t)], rubber: Mesh[] = [], bright: Mesh[] = [], screws: Mesh[] = [];
    // each connection lined with rubber, turned over onto the front face
    const e = lip / 3;
    for (const [y, z] of ports) {
      rubber.push(turnedX([[r - wall, -f.t], [r, -f.t], [r, 0], [lipD / 2 - e, 0], [lipD / 2, e], [lipD / 2, lip - e], [lipD / 2 - e, lip], [r - wall, lip], [r - wall, -f.t]], 48, [0, y, z]));
    }
    // lifting eyes on the shoulders
    const [lu, lt, lw, lh, lr] = cv.a("lugs") as [number, number, number, number, number];
    for (const s of [-1, 1]) {
      const o: Vec2[] = [[-lw / 2, 0], [lw / 2, 0], ...Array.from({ length: 9 }, (_, j): Vec2 => { const a = (j / 8) * Math.PI; return [(lw / 2) * Math.cos(a), lh - lw / 2 + (lw / 2) * Math.sin(a)]; })];
      paint.push(alongX(plate(o.map(([u, v]): Vec2 => [f.mid + s * lu + u, neck + v]), [polygon(f.mid + s * lu, neck + lh - lw / 2, lr, 16)], lt, lt / 12), [-(f.t + lt) / 2, 0, 0]));
    }
    // the signs, a screw in each of their corners; the pad for the earthing cable with its bolt
    const sg = SG(c), st = sg.p("thick"), [head, proud, inset] = sg.a("screw") as [number, number, number], [eu, ez, es, et, ef] = sg.a("earth") as [number, number, number, number, number], faces = signs(c, f);
    for (const [u, z, w, h] of sg.l("places") as number[][]) for (const s of [-1, 1]) for (const v of [-1, 1]) screws.push(alongX(k.cylinder(head / 2, proud, { segments: 8 }), [st, f.mid + u! + s * (w! / 2 - inset), z! + v * (h! / 2 - inset)]));
    screws.push(block([0, et], [f.mid + eu - es / 2, f.mid + eu + es / 2], [ez - es / 2, ez + es / 2], et / 6), alongX(hex(ef, (2 * ef) / 3, ef / 12), [et, f.mid + eu, ez]));
    // angles before and behind each foot, bolted to the floor
    const [leg, lt2, nut] = cv.a("foot") as [number, number, number], per = cv.p("anchors"), footW = f.hw - fw / 2;
    for (const s of [-1, 1]) for (const way of [1, -1]) {
      const x0 = way > 0 ? 0 : -f.t, L: Vec2[] = [[0, 0], [0, way * leg], [lt2, way * leg], [lt2, way * lt2], [leg, way * lt2], [leg, 0]];
      const yc = f.mid + s * (fw / 2 + footW / 2);
      paint.push(alongY(k.extrude(way > 0 ? L : L.slice().reverse(), footW, { bevel: lt2 / 5 }), [x0, yc - footW / 2, 0]));
      for (let j = 0; j < per; j++) bright.push(alongZ(hex(nut, (3 * nut) / 4, nut / 12), [x0 + way * (leg + lt2) / 2, yc + (j - (per - 1) / 2) * (footW / 2), lt2]));
    }
    return [k.part("paint_frame", ...paint), k.part("gasket", ...rubber), k.part("washer", ...bright), k.part("stainless", ...screws), k.part("signs", ...faces)];
  },

  C_cooling_water_pipes: (c) => pipes(c, 0, "pipe_closed"),
  C_service_water_pipes: (c) => pipes(c, 1, "pipe_open"),

  C_movable_cover(c) {
    const f = frame(c), cv = CV(c), h = H(c), [z0, z1] = cv.a("movable") as [number, number], [w1, d1, w2, d2] = cv.a("top_notch") as [number, number, number, number], [bw, bh] = cv.a("bottom_notch") as [number, number];
    const right = edge(c, f, z0, z1), bottom: Vec2[] = [[-f.hw, z0], [-bw / 2, z0], [-bw / 2, bh], [bw / 2, bh], [bw / 2, z0]], top: Vec2[] = [[w1 / 2, z1], [w1 / 2, z1 - d1], [w2 / 2, z1 - d1], [w2 / 2, z1 - d1 - d2], [-w2 / 2, z1 - d1 - d2], [-w2 / 2, z1 - d1], [-w1 / 2, z1 - d1], [-w1 / 2, z1]];
    const paint: Mesh[] = [slab(c, outline(f, right, bottom, top), [], f.back, f.t)], dark: Mesh[] = [], wheels: Mesh[] = [], axles: Mesh[] = [], heads: Mesh[] = [];
    // a hanger before and behind it: two cheeks with foot plates bolted to the cover, an axle with two wheels on top of the beam
    const [out, from, to, over, cheek, foot] = h.a("size") as [number, number, number, number, number, number], [ww, apart, axle] = h.a("wheels") as [number, number, number], wr = (f.high - f.top) / 2, az = f.top + wr;
    for (const [face, way] of [[f.front, 1], [f.back, -1]] as const) {
      const x0 = way > 0 ? face : face - out, xa = face + (way * out) / 2;
      for (const s of [-1, 1]) {
        const y0 = f.mid + s * (over / 2 - cheek / 2), cheekO = rounded([[x0, from], [x0 + out, from], [x0 + out, to, out / 4], [x0, to, out / 4]]).map(([x, z]): Vec2 => [z, x]);
        dark.push(alongY(k.extrude(cheekO, cheek, { bevel: cheek / 8 }), [0, y0 - cheek / 2, 0]));
        const fy0 = f.mid + s * (w1 / 2 + foot / 3), fy1 = f.mid + s * (over / 2 - cheek), fx = way > 0 ? face : face - foot;
        dark.push(block([fx, fx + foot], [Math.min(fy0, fy1), Math.max(fy0, fy1)], [from, z1], foot / 8));
        for (const z of [from + (z1 - from) / 3, from + (2 * (z1 - from)) / 3]) heads.push(alongX(hex((3 * foot) / 2, foot * (2 / 3), foot / 10), [way > 0 ? face + foot : face - foot - foot * (2 / 3), (fy0 + fy1) / 2, z]));
        // the nut of the axle outside the cheek
        heads.push(alongY(hex(2 * axle, axle, axle / 10, Math.PI / 6), [xa, s > 0 ? f.mid + over / 2 : f.mid - over / 2 - axle, az]));
        // wheel and the spacer between it and the cheek
        const wy = f.mid + s * apart / 2, inner = Math.abs(over / 2 - cheek), hub = wr / 2;
        wheels.push(turnedY([[0, 0], [hub, 0], [hub, ww / 6], [wr - ww / 6, ww / 6], [wr, ww / 3], [wr, (2 * ww) / 3], [wr - ww / 6, (5 * ww) / 6], [hub, (5 * ww) / 6], [hub, ww], [0, ww]], 24, [xa, wy - ww / 2, az]));
        const sp0 = apart / 2 + ww / 2, sp1 = inner;
        axles.push(turnedY([[0, 0], [hub * (3 / 4), 0], [hub * (3 / 4), sp1 - sp0], [0, sp1 - sp0]], 12, [xa, s > 0 ? f.mid + sp0 : f.mid - sp1, az]));
      }
      axles.push(turnedY([[0, 0], [axle / 2, 0], [axle / 2, over + 2 * axle], [0, over + 2 * axle]], 12, [xa, f.mid - over / 2 - axle, az]));
    }
    return [k.part("paint_frame", ...paint), k.part("paint_edge", ...dark), k.part("wheel_steel", ...wheels), k.part("thread", ...axles), k.part("bolt_steel", ...heads)];
  },

  C_carrying_bar(c) {
    const f = frame(c), [bh, bw, tf, tw] = BAR(c).a("beam") as [number, number, number, number], [sw, sh, fw, fh] = BAR(c).a("strip") as [number, number, number, number], [ew, et, af, ah] = BAR(c).a("ends") as [number, number, number, number];
    const x0 = f.column + et, x1 = -f.t, z0 = f.top - bh, rf = tf, I = rounded([[-bw / 2, z0], [bw / 2, z0], [bw / 2, z0 + tf], [tw / 2, z0 + tf, rf], [tw / 2, f.top - tf, rf], [bw / 2, f.top - tf], [bw / 2, f.top], [-bw / 2, f.top], [-bw / 2, f.top - tf], [-tw / 2, f.top - tf, rf], [-tw / 2, z0 + tf, rf], [-bw / 2, z0 + tf]]).map(([u, z]): Vec2 => [f.mid + u, z]);
    const paint: Mesh[] = [alongX(k.extrude(I, x1 - x0, { bevel: Math.min(CV(c).p("edge"), tf / 3) }), [x0, 0, 0])], T = ([[-fw / 2, z0 - sh], [fw / 2, z0 - sh], [fw / 2, z0 - sh + fh], [sw / 2, z0 - sh + fh], [sw / 2, z0], [-sw / 2, z0], [-sw / 2, z0 - sh + fh], [-fw / 2, z0 - sh + fh]] as Vec2[]).map(([u, z]): Vec2 => [f.mid + u, z]), strip: Mesh[] = [alongX(k.extrude(T, x1 - x0), [x0, 0, 0])], heads: Mesh[] = [];
    // at the column a plate on the end of the beam, bolted through the web; at the fixed cover two angles on the web, above the plates
    paint.push(block([x0 - et, x0], [f.mid - ew / 2, f.mid + ew / 2], [z0, f.top], et / 6));
    for (const s of [-1, 1]) for (const z of [z0 + bh / 6, f.top - bh / 6]) heads.push(alongX(hex(af, ah, af / 12, Math.PI / 6), [x0, f.mid + (s * ew) / 3, z]), alongX(hex(af, ah, af / 12, Math.PI / 6), [x0 - et - COL(c).a("channel")[2]! - ah, f.mid + (s * ew) / 3, z]));
    const [leg, ct, c0, c1] = BAR(c).a("cleats") as [number, number, number, number];
    for (const s of [-1, 1]) {
      const L: Vec2[] = [[x1, tw / 2], [x1, tw / 2 + leg], [x1 - ct, tw / 2 + leg], [x1 - ct, tw / 2 + ct], [x1 - leg, tw / 2 + ct], [x1 - leg, tw / 2]];
      paint.push(alongZ(k.extrude(L.map(([x, u]): Vec2 => [x, f.mid + s * u]), c1 - c0, { bevel: ct / 6 }), [0, 0, c0]));
      for (const z of [c0 + (c1 - c0) / 4, c1 - (c1 - c0) / 4]) { const y = f.mid + s * (tw / 2 + ct + (leg - ct) / 2); heads.push(alongX(hex(af, ah, af / 12, Math.PI / 6), [0, y, z]), alongX(hex(af, ah, af / 12, Math.PI / 6), [x1 - ct - ah, y, z])); }
    }
    return [k.part("paint_frame", ...paint), k.part("stainless", ...strip), k.part("bolt_steel", ...heads)];
  },

  C_guide_bar(c) {
    const f = frame(c), [gw, gh, gt] = G(c).a("section") as [number, number, number], z0 = G(c).p("bottom"), [, et, af, ah] = BAR(c).a("ends") as [number, number, number, number];
    const x0 = f.column + et, x1 = -f.t, rr = (o: number) => k.roundedRectOutline(gw - 2 * o, gh - 2 * o, 2 * gt - o, 3).map(([u, v]): Vec2 => [f.mid + u, z0 + gh / 2 + v]);
    const paint: Mesh[] = [alongX(plate(rr(0), [rr(gt)], x1 - x0, gt / 4), [x0, 0, 0])], heads: Mesh[] = [];
    // at the column a plate on its end, bolted to the web; at the fixed cover it rests on an angle under it, within the slots of the plates
    paint.push(block([x0 - et, x0], [f.mid - gw / 2 - 2 * gt, f.mid + gw / 2 + 2 * gt], [z0 - 8 * gt, z0 + gh + 8 * gt], et / 6));
    for (const z of [z0 - 4 * gt, z0 + gh + 4 * gt]) heads.push(alongX(hex(af / 2, ah / 2, af / 24, Math.PI / 6), [x0, f.mid, z]));
    const [bl, bt] = G(c).a("bracket") as [number, number], L: Vec2[] = [[z0 - bl, x1], [z0, x1], [z0, x1 - bl], [z0 - bt, x1 - bl], [z0 - bt, x1 - bt], [z0 - bl, x1 - bt]];
    paint.push(alongY(k.extrude(L, gw, { bevel: bt / 6 }), [0, f.mid - gw / 2, 0]));
    heads.push(alongX(hex(af / 2, ah / 2, af / 24, Math.PI / 6), [0, f.mid, z0 - bl / 2]), alongX(hex(af / 2, ah / 2, af / 24, Math.PI / 6), [x1 - bt - ah / 2, f.mid, z0 - bl / 2]));
    return [k.part("paint_frame", ...paint), k.part("bolt_steel", ...heads)];
  },

  C_column(c) {
    const f = frame(c), [cw, cd, tw, tf] = COL(c).a("channel") as [number, number, number, number], [bw, bd, bt, nut] = COL(c).a("base") as [number, number, number, number];
    const x0 = -f.L, x1 = f.column, U = rounded([[x1, -cw / 2], [x1, cw / 2], [x0, cw / 2], [x0, cw / 2 - tf], [x1 - tw, cw / 2 - tf, tf], [x1 - tw, -cw / 2 + tf, tf], [x0, -cw / 2 + tf], [x0, -cw / 2]]).map(([x, u]): Vec2 => [x, f.mid + u]);
    const paint: Mesh[] = [alongZ(k.extrude(U, f.top - bt, { bevel: Math.min(CV(c).p("edge"), tw / 3) }), [0, 0, bt])], dark: Mesh[] = [block([x0, x0 + bd], [f.mid - bw / 2, f.mid + bw / 2], [0, bt], bt / 5)], bright: Mesh[] = [];
    for (const s of [-1, 1]) for (const x of [x1 - tw - (cd - tw) / 2, x1 + (bd - cd) / 2]) bright.push(alongZ(hex(nut, (3 * nut) / 4, nut / 12), [x, f.mid + (s * cw) / 3, bt]));
    return [k.part("paint_frame", ...paint), k.part("paint_edge", ...dark), k.part("washer", ...bright)];
  },

  C_splash_guard_1: (c) => guard(c, -1),
  C_splash_guard_2: (c) => guard(c, 1),
  C_short_bolts_1: (c) => bolts(c, -1, false),
  C_short_bolts_2: (c) => bolts(c, 1, false),
  C_long_bolts_1: (c) => bolts(c, -1, true),
  C_long_bolts_2: (c) => bolts(c, 1, true),
};

/** A splash guard: sheet bent along the edges of both covers, outside the bolts, folded outwards at both ends and along its lower edge; it ends
 *  at the top bolt, and two flat hooks riveted on its outer face go over that bolt and hang it there. */
/** The ends of a circuit's two pipes: a flange held to the cover by studs with a nut on each, and where the drawn piece ends a second flange,
 *  open, with its bolt holes. `side`: 0 the cooling water, 1 the service water. */
function pipes(c: C, side: number, paint: string) {
  const f = frame(c), cn = CN(c), lip = cn.a("lining")[2]!, n = cn.p("stud_count"), [circle, size, out] = cn.a("studs") as [number, number, number], [od, bore, wide, thick, hub, neck] = cn.a("pipe") as [number, number, number, number, number, number];
  const long = cn.p("pipe_length"), e = cn.p("pipe_edge"), [flats, high] = cn.a("pipe_nut") as [number, number], ch = B(c).p("chamfer"), end = long - thick, ROUND = 40;
  const wall: Vec2[] = [[bore / 2, 0], [wide / 2 - e, 0], [wide / 2, e], [wide / 2, thick - e], [wide / 2 - e, thick], [hub / 2, thick], [od / 2, thick + neck], [od / 2, end - neck], [hub / 2, end], [hub / 2, long], [bore / 2, long], [bore / 2, 0]];
  const paintwork: Mesh[] = [], nuts: Mesh[] = [];
  for (const z of cn.a("heights")) {
    const y = side * 2 * f.mid, round = Array.from({ length: n }, (_, i): Vec2 => { const a = ((i + 0.5) / n) * 2 * Math.PI; return [(circle / 2) * Math.cos(a), (circle / 2) * Math.sin(a)]; });
    paintwork.push(turnedX(wall, ROUND, [lip, y, z]), alongX(plate(polygon(0, 0, wide / 2, ROUND), [polygon(0, 0, hub / 2, ROUND), ...round.map(([u, v]) => polygon(u, v, size / 2 + ch / 2, 8))], thick), [lip + end, y, z]));
    for (const [u, v] of round) nuts.push(alongX(hex(flats, high, ch), [lip + thick, y + u, z + v]), turnedX([[0, 0], [size / 2, 0], [size / 2, out - ch], [size / 2 - ch, out], [0, out]], 8, [0, y + u, z + v]));
  }
  return [k.part(paint, ...paintwork), k.part("stud", ...nuts)];
}

function guard(c: C, s: number) {
  const f = frame(c), g = GD(c), gap = g.p("gap"), [len, t, from] = g.a("sheet") as [number, number, number], lip = g.p("lip"), [hw, ht, h0, h1, down] = g.a("hooks") as [number, number, number, number, number], [z0] = CV(c).a("movable") as [number, number];
  const n = f.rows.length - 1, bu = f.across(n), zb = f.rows[n]!, top = zb + B(c).a("diameter")[1]! / 2;
  // beads pressed along the narrow middle of the sheet, evenly over it, to stiffen it
  const off = gap + t / 2, [apart, deep, wide] = g.a("beads") as [number, number, number], m0 = f.za + f.step, m1 = f.zb - f.step, nb = Math.max(1, Math.round((m1 - m0) / apart) - 1);
  const beads = Array.from({ length: nb }, (_, i) => m0 + ((i + 1) * (m1 - m0)) / (nb + 1)).flatMap((zc): [number, number][] => [[f.hn + off, zc - wide / 2], [f.hn + off + deep, zc - wide / 4], [f.hn + off + deep, zc + wide / 4], [f.hn + off, zc + wide / 2]]);
  const side: [number, number][] = [[f.hw + off, f.za], [f.hn + off, m0], ...beads, [f.hn + off, m1], [f.hw + off, f.zb], [f.hw + off, zb]], at = ([u, z]: [number, number]): Vec2 => [f.mid + s * u, z];
  const x1 = -from, x0 = x1 - len, sheet = bent(([[f.hw + off + lip, z0], [f.hw + off, z0], ...side] as [number, number][]).map(at), t);
  const meshes: Mesh[] = [alongX(k.extrude(sheet, len), [x0, 0, 0])];
  // the folds at both ends: the sheet turned outwards, above the fold along its lower edge
  const edgeLine = [[f.hw + off, z0 + t / 2] as [number, number], ...side].map(at), folded = [...beside(edgeLine, -s * (t / 2)), ...beside(edgeLine, -s * (t / 2 + lip)).reverse()];
  for (const x of [x0, x1 - t]) meshes.push(alongX(k.extrude(folded, t), [x, 0, 0]));
  // the hooks: up its outer face, over the top bolt, lying on its shank
  for (const back of [h0, h1]) {
    const hook = bent([[f.hw + gap + t + ht / 2, zb - down], [f.hw + gap + t + ht / 2, top + ht / 2, 2 * ht], [bu - B(c).a("diameter")[1]! / 2, top + ht / 2]].map(([u, z, r]): Corner => r === undefined ? [f.mid + s * u, z] : [f.mid + s * u, z, r]), ht);
    meshes.push(alongX(k.extrude(hook, hw, { bevel: ht / 5 }), [x1 - back - hw / 2, 0, 0]));
  }
  return k.part("aluminium", ...meshes);
}

/** The bolts of one side: shank between the covers, washers and nuts on their outer faces, the bright thread standing out at both ends. */
function bolts(c: C, s: number, long: boolean) {
  const f = frame(c), b = B(c), [d, shank] = b.a("diameter") as [number, number], [short, longL] = b.a("length") as [number, number], ahead = b.p("front"), [af, nh] = b.a("nut") as [number, number], [wd, wt] = b.a("washer") as [number, number], ch = b.p("chamfer");
  const steel: Mesh[] = [], thread: Mesh[] = [], washers: Mesh[] = [], end = ahead - (long ? longL : short);
  f.rows.forEach((z, i) => {
    if (f.long.includes(i) !== long) return;
    const y = f.mid + s * f.across(i);
    steel.push(rodX(shank / 2, f.back, 0, y, z, 12));
    washers.push(alongX(disc(wd / 2, wt, wt / 5), [0, y, z]), turnedX([[0, 0], [wd / 2 - wt / 5, 0], [wd / 2, wt / 5], [wd / 2, wt], [0, wt]], 16, [f.back - wt, y, z]));
    steel.push(alongX(hex(af, nh, ch), [wt, y, z]), alongX(hex(af, nh, ch), [f.back - wt - nh, y, z]));
    thread.push(turnedX([[0, 0], [d / 2, 0], [d / 2, ahead - wt - nh - ch], [d / 2 - ch, ahead - wt - nh], [0, ahead - wt - nh]], 12, [wt + nh, y, z]));
    const rear = f.back - wt - nh - end;
    thread.push(turnedX([[0, 0], [d / 2 - ch, 0], [d / 2, ch], [d / 2, rear], [0, rear]], 12, [end, y, z]));
  });
  return [k.part("bolt_steel", ...steel), k.part("thread", ...thread), k.part("washer", ...washers)];
}
