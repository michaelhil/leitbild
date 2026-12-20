// The stretcher and the platform it is loaded on. Sizes: params/stretcher.toml; soft things: lib/stretcher-bed.ts.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh, Part } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { bar, bends, hex, outward, turned, web } from "../../../generator/lattice.ts";
import { panel, softRect } from "../../../generator/panels.ts";
import { rounded, type Corner } from "../../../generator/skin.ts";
import { bed, cushion, drawn, pillow, type Cushion, type Section } from "./lib/stretcher-bed.ts";

type C = Parameters<GroupModule["components"][string]>[0];
const of = (c: C, what: string) => ({ n: (k: string) => c.p(`${what}.${k}`), a: (k: string) => c.arr(`${what}.${k}`) as number[], l: (k: string) => c.arr(`${what}.${k}`) as number[][] });
const range = (n: number) => [...Array(n).keys()], both = [1, -1], cap = "trim_dark", steel = "tube_steel", orange = "belt_orange", linen = "lining_white";

/** The shapes both things are made of, and the meshes of each material. */
function workshop(c: C) {
  const k = c.kit, [tube, thin, pin] = c.arr("stretcher.facets") as number[], heavy = (c.arr("stretcher.lift_bar") as number[])[0], bins = new Map<string, Mesh[]>(), put = (material: string, ...m: Mesh[]) => { bins.set(material, [...(bins.get(material) ?? []), ...m]); };
  return {
    put, parts: (): Part[] => [...bins].map(([material, m]) => k.part(material, ...m)),
    /** A round tube along points, its corners bent to radius `bend`. */
    tube: (path: Vec3[], r: number, bend = 0) => k.tubePath(bend ? bends(path, bend, r > heavy ? pin / 2 : 3) : path, r, { segments: r > heavy ? tube : r > (2 * heavy) / 3 ? thin : pin }),
    /** A round pin along Y about its middle. */
    pin: (r: number, long: number, [x, y, z]: Vec3, n = thin) => k.place(bar(r, long, n), [x, y + long / 2, z], [Math.PI / 2, 0, 0]),
    /** What is drawn in the plane of Y and Z, pushed from x0 to x1. */
    along: (outline: Vec2[], x0: number, x1: number, bevel = 0) => k.place(k.extrude(outline, x1 - x0, { bevel }), [x0, 0, 0], [Math.PI / 2, 0, Math.PI / 2]),
    /** A flat link with round ends between two points [x, z], standing at y. */
    link: (p: number[], q: number[], r: number, t: number, y: number) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), a = Math.atan2(q[1] - p[1], q[0] - p[0]); return k.place(web(k.obroundOutline(l + 2 * r, 2 * r, 3), t), [(p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2], [0, -a, 0]); },
  };
}

/** Frame, head section, foot end, undercarriage. */
function frame(c: C, w: ReturnType<typeof workshop>) {
  const k = c.kit, { n, a, l } = of(c, "stretcher"), { put, tube, pin, along, link } = w, b = n("broken_edge"), [mid, , few] = a("facets"), half = a("size")[0] / 2;
  const [fw, fh, fy, fz] = a("frame_tube"), [f0, f1] = a("frame_reach"), oval = (x: number, z: number): Vec2[] => k.roundedRectOutline(x, z, (7 * x) / 16, 3).map(([y, h]): Vec2 => [y + fy, h + fz]);
  const pair = (m: Mesh) => k.merge(m, k.mirrorY(m));
  put(steel, pair(along(oval(fw, fh), f0, f1)));
  const [cr, cz] = a("frame_cross_tube"); for (const x of a("frame_cross")) put(steel, pin(cr, 2 * fy, [x, 0, cz]));

  // the head section slides into the frame; its wheels meet the platform first
  const [hr, hy, h0, hz, hb] = a("head_section"), [gr, gl] = a("load_grip"), h1 = half - gr, [cw, ch, cl] = a("head_collar");
  put(steel, tube([[h0, hy, hz], [h1, hy, hz], [h1, -hy, hz], [h0, -hy, hz]], hr, hb));
  put(cap, pair(along(oval(cw, ch), f1 - cl / 2, f1 + cl / 2, b)), pin(gr, 2 * gl, [h1, 0, hz], mid));
  const [s0, s1, st] = a("head_shelf"); put(cap, k.place(k.roundedBox(s1 - s0, 2 * hy, st, 2 * st, { segments: 2 }), [(s0 + s1) / 2, 0, hz - st / 2]));
  const [wr, ww, wx, wy, wz] = a("load_wheel"); put(steel, pin(cr, 2 * hy, [wx, 0, hz]));
  for (const y of [wy, -wy]) {
    put(cap, k.place(turned(rounded([[wr / 2, -ww / 2], [wr, -ww / 2, ww / 3], [wr, ww / 2, ww / 3], [wr / 2, ww / 2]]), mid), [wx, y, wz], [Math.PI / 2, 0, 0]));
    put(steel, pin(wr / 2 + b / 3, (3 * ww) / 4, [wx, y, wz], mid), ...both.map((s) => link([wx, wz], [wx, hz], cr, 2 * b, y + s * (ww / 2 + 2 * b))), pin(few * b / 4, 2 * ww, [wx, y, wz], few));
  }

  // the foot end: casting, push handle with its switches, lifting handle, pump and battery
  const [ol, ow, oh, ox, oz] = a("console"); put(cap, k.place(k.roundedBox(ol, ow, oh, ol / 3, { segments: 3, bevel: 2 * b }), [ox, 0, oz]));
  const [from, to] = l("push_loop") as Vec3[], [pr, pb, pg] = a("push_tube"), other = ([x, y, z]: Vec3): Vec3 => [x, -y, z];
  put(steel, tube([from, to, other(to), other(from)], pr, pb));
  const [g0, g1] = a("push_grips"); put(cap, ...both.map((s) => pin(pg, g1 - g0, [to[0], (s * (g0 + g1)) / 2, to[2]], mid)));
  const [bl, bw, bh, br, by] = a("controls"); put(cap, k.place(k.roundedBox(bl, bw, bh, bl / 3, { segments: 3, bevel: b }), [to[0], 0, to[2] - bh / 2])); put(orange, ...both.map((s) => k.place(bar(br, b, thinOf(c)), [to[0], s * by, to[2] + bh / 2])));
  const [lr, ly, lz, lx, lb, lg] = a("lift_bar"); put(steel, tube([[ox, ly, lz], [lx, ly, lz], [lx, -ly, lz], [ox, -ly, lz]], lr, lb)); put(orange, pin(lg, 2 * (ly - 2 * lb), [lx, 0, lz], mid));
  const [ql, qw, qh, qx, qz] = a("power_box"), [el, ew, eh] = a("battery");
  put(cap, k.place(k.roundedBox(ql, qw, qh, ql / 8, { segments: 3, bevel: 2 * b }), [qx, 0, qz]), k.place(k.roundedBox(2 * el, ew, eh, el / 4, { segments: 2, bevel: b }), [qx - ql / 2, 0, qz + (qh - eh) / 2]));
  put(orange, k.place(k.roundedBox(el / 2, ew / 3, eh / 4, b, { segments: 2 }), [qx - ql / 2 - el, 0, qz + qh / 2 + eh / 8]));

  // legs: two pairs that cross, folded flat; each pair ends at the cross tube of two wheels
  const [x0, x1] = a("axles"), [ar, az] = a("axle_tube"), [, , sy] = a("castor"), [tw, th, outer, inner, up, reach] = a("legs"), [jr, jt, jp] = a("leg_joint"), section = k.roundedRectOutline(tw, th, tw / 3, 2);
  const lines = [{ y: outer, p: [x0, az], q: [x0 + reach, up] }, { y: inner, p: [x1, az], q: [x1 - reach, up] }], heightOn = (i: number, x: number) => { const { p, q } = lines[i]; return p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]); };
  const xm = (x0 + x1) / 2; put(steel, pin(jp, 2 * outer + tw + jt, [xm, 0, heightOn(0, xm)]));
  for (const { y, p, q } of lines) {
    put(steel, pair(drawn(section, [[p[0], y, p[1]], [q[0], y, q[1]]], [0, 1, 0]))); put(cap, pair(k.merge([q, [xm, heightOn(0, xm)]].map(([x, z]) => pin(jr, tw + 2 * jt, [x, y, z])))));
  }
  const [u0, u1, uh, ut, uy] = a("slide"); put(cap, pair(along(k.rectOutline(ut, uh).map(([y, z]): Vec2 => [y + uy, z + up]), u0, u1, b)));
  const [cyl, rod, e0, e1, e2, er] = a("lift"), hold = (i: number, x: number): Vec3 => [x, 0, heightOn(i, x)], lo = hold(0, e0), hi = hold(1, e2), out: Vec3 = [e1, 0, lo[2] + ((hi[2] - lo[2]) * (e1 - e0)) / (e2 - e0)];
  put(steel, pin(er, 2 * outer, lo), pin(er, 2 * inner, hi), tube([out, hi], rod)); put(cap, tube([lo, out], cyl));

  // wheels, and the pins the platform's locks hold
  const turns = a("castor_turn"), [pz, pp, pl, pt, pw] = a("lock_pin");
  [x0, x1].forEach((x, i) => {
    put(steel, pin(ar, 2 * sy, [x, 0, az]), pin(pp, 2 * pl + 2 * pt, [x, 0, pz], few)); put(cap, ...both.map((s) => link([x, pz], [x, az], pw, pt, s * pl)));
    both.forEach((s, j) => { for (const [m, mesh] of castor(c, w, i === 0)) put(m, k.place(mesh, [x, s * sy, 0], [0, 0, turns[2 * i + j]])); });
  });
}
const thinOf = (c: C) => (c.arr("stretcher.facets") as number[])[1];

/** A swivelling wheel, its stem upright over the origin, trailing toward the rear. */
function castor(c: C, { pin }: ReturnType<typeof workshop>, braked: boolean): [string, Mesh][] {
  const k = c.kit, { n, a, l } = of(c, "stretcher"), [r, width, , trail, ri, soft] = a("castor"), [t, off, z0, z1, hr, hz] = a("castor_fork"), b = n("broken_edge"), [mid, thin, few, round] = a("facets");
  const tyre = turned(rounded([[ri, -width / 2], [r, -width / 2, soft], [r, width / 2, soft], [ri, width / 2]]), round), dish: Vec2[] = [[0, width / 2], [ri / 3, width / 2], [ri / 2, width / 6], [ri + b / 3, width / 3]];
  const rim = k.revolve([...dish.map(([x, z]): Vec2 => [x, -z]), ...dish.toReversed()], { segments: mid, crease: 30 }), wheel = (m: Mesh) => k.place(m, [-trail, 0, r], [Math.PI / 2, 0, 0]);
  const cheeks = both.map((s) => k.place(web(l("castor_cheek") as Vec2[], t), [0, s * off, 0])), crown = k.place(k.roundedBox(3 * hr, 2 * off + t, z1 - z0, hr, { segments: 2 }), [-trail / 3, 0, z0]);
  const out: [string, Mesh][] = [[cap, wheel(tyre)], [steel, k.merge(wheel(rim), cheeks, crown, k.place(k.cylinder(hr, hz - z1, { segments: thin, bevel: b }), [0, 0, z1]), pin(few * b / 4, 2 * off + 4 * t, [-trail, 0, r], few))]];
  if (braked) out.push([orange, web(l("castor_brake") as Vec2[], n("castor_brake_width"))]);
  return out;
}

/** A side rail, its posts turned to `angle`: the left one, whatever side it is for. */
function sideRail(c: C, { tube, pin }: ReturnType<typeof workshop>, angle: number): [string, Mesh][] {
  const k = c.kit, { n, a } = of(c, "stretcher"), [r, rp, rm, y, long] = a("rail"), posts = a("rail_posts"), over = n("rail_over"), [pr, head] = a("rail_foot"), [fw, , fy, fz] = a("frame_tube"), b = n("broken_edge"), side = fy + fw / 2;
  const dx = long * Math.cos(angle), dz = long * Math.sin(angle), bow = (part: number): Vec3[] => [[posts[0] + dx * part - over, y, fz + dz * part], [posts.at(-1)! + dx * part + over, y, fz + dz * part]];
  const top = bow(1), ends = top.map((p) => k.place(outward(bar(r + b / 2, 4 * r, thinOf(c))), [p[0] - 2 * r, p[1], p[2]]));
  return [[steel, k.merge(tube(top, r), tube(bow(1 / 2), rm), posts.map((x) => tube([[x, y, fz], [x + dx, y, fz + dz]], rp)), posts.map((x) => pin(rp, a("size")[1] / 2 - head - side, [x, (side + a("size")[1] / 2 - head) / 2, fz])))],
    [cap, k.merge(ends, posts.map((x) => pin(pr, 2 * head, [x, a("size")[1] / 2 - head, fz])))]];
}

/** The bed on the frame: its sections, the mattress on them, pillow and belts. */
function patientSide(c: C, w: ReturnType<typeof workshop>) {
  const k = c.kit, { n, a, l } = of(c, "stretcher"), { put, tube, pin, link } = w, b = n("broken_edge"), deck = n("deck"), [calf, thigh, seat, back] = a("bed_lengths"), hip = n("bed_hip"), raised = n("bed_thigh");
  const kneeX = hip - seat - thigh * Math.cos(raised), kneeZ = deck + thigh * Math.sin(raised), lift = kneeZ - deck, sections = bed([[kneeX - Math.sqrt(calf * calf - lift * lift), deck], [kneeX, kneeZ], [hip - seat, deck], [hip, deck], [hip + back * Math.cos(n("bed_back")), deck + back * Math.sin(n("bed_back"))]]);
  const [legs, , , trunk] = sections, lay = (on: Section, m: Mesh, s: number, y: number, h: number) => k.place(m, on.at(s, y, h), [0, -on.angle, 0]);

  // plates and tubes under the mattress
  const [ph, pt, gap, pr] = a("bed_plate"), [tr, ty, td, tb] = a("bed_tube"), [cr, cz] = a("frame_cross_tube"), crosses = a("frame_cross");
  for (const on of sections) put(cap, lay(on, k.place(k.roundedBox(on.long - 2 * gap, 2 * ph, pt, pr, { segments: 2, bevelBottom: b }), [on.long / 2, 0, 0]), 0, 0, -gap - pt));
  const back0 = trunk.at(2 * tr, ty, -td), back1 = trunk.at(trunk.long - tr, ty, -td), foot = legs.at(2 * tr, ty, -td), knee = legs.at(legs.long, ty, -td), seat0 = sections[1].at(thigh - 2 * tr, ty, -td), flip = ([x, y, z]: Vec3): Vec3 => [x, -y, z];
  put(steel, tube([back0, back1, flip(back1), flip(back0)], tr, tb), tube([seat0, ...bends([knee, foot, flip(foot), flip(knee)], tb, 3), flip(seat0)], tr), ...a("back_ribs").map((s) => pin(tr, 2 * ty, trunk.at(s, 0, -td))));
  const [hr, hy, hd] = a("bed_hinge"); for (const x of [hip - seat, hip]) put(steel, pin(hr, 2 * hy, [x, 0, deck - hd]));
  const [sr, st, sy] = a("bed_strut"); put(steel, ...both.map((s) => link([crosses[1], cz], [knee[0], knee[2]], sr, st, s * sy)), pin(sr, 2 * ty, [knee[0], 0, knee[2]]));
  const [gr, rod, , body] = a("gas_spring"), low: Vec3 = [crosses[2], 0, cz], high = trunk.at(a("back_ribs")[1], 0, -td), long = Math.hypot(high[0] - low[0], high[2] - low[2]), part: Vec3 = [low[0] + ((high[0] - low[0]) * body) / long, 0, low[2] + ((high[2] - low[2]) * body) / long];
  put(cap, tube([low, part], gr)); put(steel, tube([part, high], rod), pin(cr + b, 3 * gr, low), pin(tr + b, 3 * gr, high));
  const [rr, ry, rs, rd] = a("back_release"), grip = [trunk.at(rs, ry, -gap - pt), trunk.at(rs, ry, -rd)]; put(orange, tube([grip[0], grip[1], flip(grip[1]), flip(grip[0])], rr, 2 * rr));

  // the mattress, in four sections
  const [thick, half, edge, swell, open] = a("mattress"), corners = a("mattress_corners"), weld = a("mattress_weld") as Vec2, [wr, wn] = a("piping"), cushions = sections.map((on, i) => cushion(on, { thick, half, edge, swell, gap: open, corners: [corners[i], corners[i + 1]], seams: l("mattress_seams").filter(([which]) => which === i).map(([, s]) => s), weld }));
  cushions.forEach((m, i) => { const on = sections[i], o = on.at(0, 0, 0), u = on.at(0, 0, 1); put("mattress_blue", m.mesh); put(cap, drawn(k.circleOutline(wr, wn), m.edge, [u[0] - o[0], 0, u[2] - o[2]], { closed: true, crease: 80 })); });

  const [, , , , ps, sink] = a("pillow"); put(linen, lay(trunk, pillow(a("pillow"), l("pillow_shape") as Vec2[]), ps, 0, thick + swell - sink));

  // belts: across legs, hip and chest, and two over the shoulders; their ends are held by clips on the tubes
  const [strap, t, into] = a("belt"), web0: Vec2[] = [[-strap / 2, 0], [strap / 2, 0], [strap / 2, t], [-strap / 2, t]], [dl, dw, dh, dr] = a("buckle"), [k0, k1, kh] = a("buckle_button"), [m0, m1, mh] = a("buckle_tongue"), [tail, above] = a("belt_tail");
  const overEdge = range(3).map((i): Vec2 => { const q = (i * Math.PI) / 4, r = edge + wr; return [half - edge + r * Math.cos(q), thick - edge + r * Math.sin(q)]; });
  const across = (on: Section, m: Cushion, s: number, from: Vec2[], down: number, y0: number) => {
    const flat = (y: number) => m.top(s, y) - into, h = flat(y0), one = [...from.map(([y, z]): Vec2 => [y, z - down]), ...overEdge, ...[2, 1].map((i): Vec2 => [((half - edge) * i) / 3, flat(((half - edge) * i) / 3)])];
    const path = [...one.map(([y, z]): Vec2 => [-y, z]), [0, flat(0)] as Vec2, ...one.toReversed()].map(([y, z]) => on.at(s, y, z));
    put(orange, drawn(web0, path, on.along));
    const at = (m: Mesh, y: number, z = 0) => lay(on, m, s, y0 + y, h + t + z);
    put(cap, at(k.roundedBox(dl, dw, dh, dr, { segments: 3, bevel: b }), 0)); put(orange, at(k.roundedBox(k0, k1, dh + kh, b, { segments: 2, bevel: b / 2 }), dw / 5));
    put(steel, at(k.roundedBox(m0, m1 + dr, mh, b, { segments: 2 }), -(dw + m1 - dr) / 2, dh / 4));
    const end = y0 - dw / 2 - m1; put(orange, drawn(web0, range(4).map((i) => { const y = end - tail + ((tail + m1 / 2) * i) / 3; return on.at(s, y, flat(y) + t + above * Math.sin((i * Math.PI) / 3) + (i ? b : 0)); }), on.along));
  };
  const [legAt, hipAt, chestAt] = a("belt_at"), [legY, hipY, chestY] = a("buckle_side"), fromFrame = l("belt_down_frame") as Vec2[], [cl, ct] = a("belt_clip"), [fw, fh, fy, fz] = a("frame_tube");
  across(legs, cushions[0], legAt, fromFrame, legAt * Math.sin(legs.angle), legY); across(sections[2], cushions[2], hipAt, fromFrame, 0, hipY); across(trunk, cushions[3], chestAt, l("belt_down_back") as Vec2[], 0, chestY);
  for (const s of both) {
    for (const x of [legs.at(legAt, 0, 0)[0], sections[2].at(hipAt, 0, 0)[0]]) put(cap, w.along(k.roundedRectOutline(fw + 2 * ct, fh + 2 * ct, fw / 2, 3).map(([y, z]): Vec2 => [s * fy + y, fz + z]), x - cl / 2, x + cl / 2));
    put(cap, tube([trunk.at(chestAt - cl / 2, s * ty, -td), trunk.at(chestAt + cl / 2, s * ty, -td)], tr + ct));
  }
  const line = l("belt_shoulder"), dense = line.flatMap((p, i) => (i + 1 < line.length ? range(3).map((j) => p.map((v, d) => v + ((line[i + 1][d] - v) * j) / 3)) : [p]));
  for (const s of both) put(orange, drawn(web0, dense.map(([q, y]) => trunk.at(q, s * y, cushions[3].top(q, y) + t / 2)), [0, 1, 0]));
}

export const components: GroupModule["components"] = {
  C_stretcher: (c) => {
    const w = workshop(c), k = c.kit, { a, l } = of(c, "stretcher"), [up, down] = a("rail_angle"), [r0, r1, y, z, x0, x1, x2] = a("pole"), hook = l("pole_hooks") as Vec3[];
    frame(c, w); patientSide(c, w);
    for (const [m, mesh] of sideRail(c, w, up)) w.put(m, mesh);
    for (const [m, mesh] of sideRail(c, w, down)) w.put(m, k.mirrorY(mesh));
    // the infusion pole, folded along the left side
    w.put(steel, w.tube([[x0, y, z], [x1, y, z]], r0), w.tube([[x1, y, z], [x2, y, z]], r1), ...both.map((s) => w.tube(hook.map(([x, b, h]): Vec3 => [x2 + x, y + s * b / 2, z + h]), r1 / 2)));
    const [xc, more] = a("pole_clip"), below = a("frame_tube")[3];
    w.put(cap, w.link([xc, z], [xc, below], r1 + more, 2 * r0, y - r1), w.link([x0, z], [x0, below], (3 * r0) / 2, 2 * r0, y - r0), w.pin((3 * r0) / 2, 3 * r0, [x0, y - r0 / 2, z]), k.place(outward(k.cylinder((3 * r0) / 2, 3 * r0, { segments: thinOf(c), bevel: r0 / 4 })), [x1 - r0, y, z]));
    return w.parts();
  },

  C_loading_platform: (c) => {
    const w = workshop(c), k = c.kit, { n, a, l } = of(c, "platform"), { put, along, tube } = w, metal = "alloy", b = c.p("stretcher.broken_edge"), [long, , high] = a("size"), x0 = -long / 2, x1 = long / 2;
    const pair = (m: Mesh) => k.merge(m, k.mirrorY(m)), whole = (half: number[][]): Vec2[] => [...(half as Vec2[]), ...half.toReversed().map(([y, z]): Vec2 => [-y, z])];
    // two light tracks for the wheels, carried by frames on two rails that are screwed to the floor
    const track = l("track") as Vec2[], ramp = l("track_ramp") as Vec2[], rear = x0 + n("rear_inset"), groove = track.filter(([, z]) => z === high).map(([y]) => y), [g0, g1] = [Math.min(...groove), Math.max(...groove)];
    put(metal, pair(along(track, rear + ramp[1][0], x1)), pair(k.place(web(ramp, g1 - g0), [rear, (g0 + g1) / 2, 0])));
    for (const x of a("portals")) put(cap, along(whole(l("portal")), x - n("portal_thickness") / 2, x + n("portal_thickness") / 2));
    const [rw, rh, ry, rl] = a("floor_rail"), bolt = hex(a("floor_bolt")); for (const s of both) put(metal, k.place(k.box(rl, rw, rh, { bevel: b }), [(rear + x1) / 2, s * ry, 0]), ...a("floor_bolts").map((x) => k.place(bolt, [x, s * (ry + rw / 4), rh])));
    // a low cover leaning in at each end, and covers along the sides
    const [lean, et] = a("end_lean"), end = l("end_plate"), foot = Math.min(...end.map((p) => p[1])), head = Math.max(...end.map((p) => p[1])), inset = (z: number) => lean * Math.min(1, (z - foot) / (head - foot));
    for (const s of both) put(cap, panel(rounded([...end, ...end.toReversed().map(([y, z, r]) => [-y, z, r])] as Corner[]), (y, z, out) => [s > 0 ? x1 - inset(z) + out : rear + inset(z) - out, y, z], -et, 0, { bevel: b }));
    const [y0, y1, z0, z1, ct, cr, gap] = a("cover"), count = n("cover_count"), step = (x1 - rear) / count, edge = (i: number, z: number) => rear + i * step + (i === 0 ? inset(z) : i === count ? -inset(z) : 0);
    for (const i of range(count)) put(cap, pair(panel(rounded([[edge(i, z0) + gap / 2, z0, cr], [edge(i + 1, z0) - gap / 2, z0, cr], [edge(i + 1, z1) - gap / 2, z1, cr], [edge(i, z1) + gap / 2, z1, cr]], true, 1), (x, z, out) => [x, y0 + ((y1 - y0) * (z - z0)) / (z1 - z0) + out, z], -ct, 0, { bevel: ct / 3 })));
    // between the tracks: the rail with the sliding carriage and its two arms, pushed in
    const [ty, t0, t1] = a("tray"), deck = rear + lean, front = x1 - lean; put(cap, along(softRect(-ty, t0, ty, t1, 0), deck, front)); put(metal, along(whole(l("beam")), deck + b, front - b));
    const [cl, cw, ch, cx, cz, cq] = a("carriage"), [aw, ah, ay, ax, az] = a("arms"), [pl, pw, ph] = a("arm_pad"); put(cap, k.place(k.roundedBox(cl, cw, ch, cq, { segments: 3, bevel: b }), [cx, 0, cz]));
    for (const s of both) { put(metal, k.place(k.roundedBox(cx - ax, aw, ah, aw / 3, { segments: 2, bevel: b }), [(cx + ax) / 2, s * ay, az])); put(cap, k.place(k.roundedBox(pl, pw, ah + ph, pw / 3, { segments: 2, bevel: b }), [ax + (3 * pl) / 4, s * ay, az])); }
    // locks for the two pins under the stretcher, and the bar that opens them
    const [bl, bw, bh] = a("lock_base"), [jy, jt] = a("lock_jaw_set"), jaw = web((l("lock_jaw") as Vec2[]).map(([x, z]): Vec2 => [x, z + high]), jt), top = Math.max(...l("beam").map(([, z]) => z));
    for (const x of c.arr("stretcher.axles") as number[]) { put(cap, k.place(k.roundedBox(bl, bw, bh, bw / 6, { segments: 2, bevel: b }), [x, 0, top - b])); put(metal, ...both.map((s) => k.place(jaw, [x, s * jy, 0]))); }
    const [hr, hy, hz, hb] = a("release"), hx = x0 + hr, inner = Math.min(...a("portals")); put(metal, tube([[inner, hy, hz], [hx, hy, hz], [hx, -hy, hz], [inner, -hy, hz]], hr, hb));
    return w.parts();
  },
};
