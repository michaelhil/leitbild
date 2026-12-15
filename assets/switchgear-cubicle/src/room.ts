// The steel round everything: frame with partitions, doors, shutters, control cabinet. Every mesh is closed, so that the model can be cut.
// Drawn in [across, depth, height] (sheet.ts); sizes: params/room.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import { SIDES, across, along, at, bentAcross, bentUp, block, facing, facingBack, hexTo, k, made, mirror, plate, range, reader, rect, round, type C, type Corner, type Mesh, type Vec2 } from "./sheet.ts";

const room = reader("room"), frame = reader("frame"), door = reader("door"), shutter = reader("shutter"), control = reader("control");
const FLASH: Vec2[] = [[4, 72], [-8, 43], [0, 45], [-5, 18], [-9, 20], [0, 7], [4, 23], [0, 21], [8, 51], [0, 49]];

/** A triangle standing on its lower edge at the origin, `s` of its full size about its middle. */
const triangle = (wide: number, high: number, s = 1): Vec2[] => { const y = ((1 - s) * high) / 3; return [[(-s * wide) / 2, y], [(s * wide) / 2, y], [0, y + s * high]]; };
const flash = (high: number): Vec2[] => FLASH.map(([x, y]) => [(x / 50) * (high / 2), ((y + 2) / 50) * (high / 2)]);
/** The warning of voltage, flat: the yellow of it, and its dark rim with the flash of lightning. */
const warning = (wide: number, high: number, t: number) => ({ yellow: k.extrude(triangle(wide, high, 6 / 7), t), dark: k.merge(plate(triangle(wide, high), [triangle(wide, high, 6 / 7)], t), k.translate(k.extrude(flash(high), t), [0, 0, t / 2])) });
/** A turned part that stands out of a face at this depth towards the front: profile [radius, how far out], from the tip to the foot. */
const turnedFront = (profile: Vec2[], x: number, depth: number, z: number, n = 14) => facing(k.translate(k.revolve([...profile].reverse(), { segments: n }), [x, z, 0]), depth);
/** A ring on a face, its edge rounded. */
const bezel = (ri: number, ro: number, h: number, x: number, depth: number, z: number, n = 16) => facing(k.translate(k.revolve([[ri, 0], [ro, 0], [ro, h / 2], [ro - h / 3, h], [ri, h], [ri, 0]], { segments: n }), [x, z, 0]), depth);
/** Doors hang on their hinges: their node stands at the pin, and they are drawn from there. */
const hung = (c: C, ...meshes: Mesh[]) => { const [x, d] = door(c).a("hinge_axis"); return k.translate(k.merge(...meshes), [-x!, -d!, 0]); };

/** A folded door without what sits in it: its sheet with the openings, the folds, the channels inside. Heights from z0 to z1. */
function leaf(c: C, z0: number, z1: number, openings: Vec2[][], channels: number[]): Mesh[] {
  const { a } = door(c), [t] = room(c).a("sheet") as [number], D = room(c).p("door_depth"), [x0, x1] = a("left") as [number, number], [f0, f1, out] = a("face") as [number, number, number], [r, turn] = a("fold") as [number, number], [cw, cd] = a("stiffener") as [number, number], mid = (x0 + x1) / 2, h = t / 2, X = x1 - mid;
  const wing = (s: number) => bentUp(mirror([[f0, h], [f1, out + h, r], [X - h, out + h, r], [X - h, D - h, r / 2], [X - h - turn, D - h]], s).map(([x, ...q]) => [x + mid, ...q] as Corner), t, [z0 + t, z1 - t]);
  const cap = k.extrude(([[-X + t, out], [-f1, out], [-f0, 0], [f0, 0], [f1, out], [X - t, out], [X - t, D - t], [-X + t, D - t]] as Vec2[]).map(([x, d]): Vec2 => [x + mid, d]), t, { bevel: t / 4 });
  const channel = (z: number) => bentAcross([[t + h, z - cw / 2 - 4 * t], [t + h, z - cw / 2, h], [cd, z - cw / 2, t], [cd, z + cw / 2, t], [t + h, z + cw / 2, h], [t + h, z + cw / 2 + 4 * t]], t, [mid - f0 + 10 * t, mid + f0 - 10 * t]);
  return [facing(plate(rect([mid - f0, mid + f0], [z0 + t, z1 - t]), openings, t), t), wing(1), wing(-1), k.translate(cap, [0, t, z0]), k.translate(cap, [0, t, z1 - t]), ...channels.map(channel)];
}
/** Hinges at the left edge, locks at the right one, a lever handle: the black parts, and the slots for the key. */
function fittings(c: C, hinges: number[], locks: number[], handleAt?: number): { black: Mesh[]; bright: Mesh[] } {
  const { a } = door(c), [hh, hw, ht] = a("hinge") as [number, number, number], [ax, ad, ar] = a("hinge_axis") as [number, number, number], [lx, lr, lo] = a("lock") as [number, number, number], [gx, gl, gw, go] = a("handle") as [number, number, number, number], out = a("face")[2]!, left = a("left")[0]!;
  const hinge = (z: number) => k.merge(k.translate(k.cylinder(ar, hh, { segments: 12, bevel: ar / 6 }), [ax, ad, z - hh / 2]), facing(at(k.roundedBox(hw, hh - 2 * ht, ht, ht, { segments: 2, bevel: ht / 4 }), left + hw / 2, z, 0), out), block([ax - ar / 3, left + 3 * ht], [ad, out], [z - hh / 2 + ht / 2, z + hh / 2 - ht / 2]));
  const lock = (z: number) => turnedFront([[0, lo], [(2 * lr) / 3, lo], [lr, lo / 2], [lr, 0], [0, 0]], lx, out, z), slot = (z: number) => facing(at(k.box(lr, lr / 4, lo / 5), lx, z, 0), out - lo);
  const black = [...hinges.map(hinge), ...locks.map(lock)], bright = locks.map(slot), top = (2 * gl) / 5;
  if (handleAt !== undefined) {
    black.push(facing(at(k.roundedBox((4 * gw) / 3, (5 * gl) / 4, go / 4, gw / 2, { bevel: go / 16 }), gx, handleAt, 0), out), facing(at(k.roundedBox(gw, gw, (3 * go) / 4, (2 * gw) / 5, { bevel: go / 10 }), gx, handleAt + top, 0), out), facing(at(k.roundedBox((3 * gw) / 4, gl, go / 3, gw / 3, { bevel: go / 12 }), gx, handleAt, 0), out - (2 * go) / 3));
    bright.push(turnedFront([[0, go / 20], [gw / 5, go / 20], [gw / 5, 0], [0, 0]], gx, out - go, handleAt + top, 12));
  }
  return { black, bright };
}

export const components: GroupModule["components"] = {
  C_frame(c) {
    const steel: Mesh[] = [], bolts: Mesh[] = [], rubber: Mesh[] = [], plastic: Mesh[] = [], { p, a } = room(c), f = frame(c), phases = c.arr("power.phases") as number[], sleeves = c.arr("power.sleeve_heights") as number[];
    const [W, D] = a("size") as [number, number], top = p("back_top"), [t, thin] = a("sheet") as [number, number], [cz, cd] = a("cabinet") as [number, number], df = p("door_depth"), [fz, wall] = a("breaker_room") as [number, number], [bz, bd, bh, back] = a("bus_room") as [number, number, number, number];
    const [lip, lipB, lipS] = f.a("lips") as [number, number, number], [bolt, boltH, pitch] = f.a("bolt") as [number, number, number], X = W / 2, inner = X - 2 * t, head = hexTo(bolt, boltH), small = hexTo((2 * bolt) / 3, (2 * boltH) / 3);
    sides(); rear(); roof(); breakerRoom(); front(); cableRoom();
    return [made("galvanised", ...steel), made("bolt_steel", ...bolts), made("rubber", ...rubber), made("plastic_grey", ...plastic)];

    /** The two side walls: a skin with the opening for the bus bars, strips on it with their rows of holes (beside the rubber edge of the front, not half over it: that looks like a sunk bolt), the sheets folded in at their edges. */
    function sides() {
      const [o0, o1, o2, o3, or] = a("bus_opening") as [number, number, number, number, number], [hr, hp, h0] = f.a("holes") as [number, number, number], posts = f.l("posts"), rails = f.l("rails"), [depths, heights] = f.l("side_bolts") as [number[], number[]];
      const [foot, ...level] = rails as [number[], ...number[][]], base = foot[1]!, skin: Vec2[] = [[df, 0], [D, 0], [D, top], [cd, top], [cd, cz], [df, cz]], tall = (d: number[]) => (d[1]! <= cd ? cz : top), strips: [Vec2[], Vec2[][]][] = posts.map((d) => [rect(d, [base, tall(d)]), along(base + h0, tall(d) - h0, hp).map((z, i) => { const d0 = Math.max(d[0]!, df + 2 * lip), w = d[1]! - d0; return round(d0 + w * (w > 6 * hr ? (i % 2 ? 2 : 1) / 3 : 1 / 2), z, hr, 6); })]);
      const plinth: [Vec2[], Vec2[][]] = [rect([df, D], [0, base]), along(df + 2 * h0, D - 2 * h0, 2 * hp).map((d) => round(d, base / 2, 2 * hr, 10))];
      for (const z of level) for (const [d0, d1] of [[posts[0]![1]!, posts[1]![0]!], [posts[1]![1]!, posts[2]![0]!]] as const) {
        const from = z[1]! > cz + t ? Math.max(d0, cd) : d0, w = z[1]! - z[0]!; if (z[0]! < cz + t && z[1]! > cz - t && d0 > cd) continue;
        strips.push([rect([from + t, d1 - t], z), along(from + 2 * h0, d1 - 2 * h0, 2 * hp).map((d) => round(d, z[0]! + w / 2, w > 12 * hr ? 2 * hr : hr, w > 12 * hr ? 10 : 6))]);
      }
      for (const s of SIDES) {
        steel.push(across(plate(skin, [rect([o0, o1], [o2, o3], or)], t, t / 3), s > 0 ? X - 2 * t : -X + t), ...strips.map(([o, h]) => across(plate(o, h, t, t / 3), s > 0 ? X - t : -X)));
        rubber.push(across(plate(plinth[0], plinth[1], t, t / 3), s > 0 ? X - t : -X));
        const fold = (line: Corner[], z: number[], to = steel) => to.push(bentUp(mirror(line, s), t, z)), x = X - (5 * t) / 2;
        fold([[X - t, df + 2 * lip], [X - (3 * t) / 2, df + t / 2, t], [X - t - lip, df + t / 2]], [0, cz], rubber); fold([[x, D - 3 * lipB], [x, D - (5 * t) / 2, t], [X - 2 * t - lipB, D - (5 * t) / 2]], [0, top - 2 * t]); fold([[x, cd + 3 * lip], [x, cd + (5 * t) / 2, t], [X - 2 * t - lip, cd + (5 * t) / 2]], [cz, top - 2 * t]);
        for (const d of depths) for (const z of heights) bolts.push(k.translate(k.rotate(head, [0, 1, 0], (s * Math.PI) / 2), [s * X, d, z]));
      }
    }
    /** The back wall in two sheets that meet, with their bolts; its foot black. */
    function rear() {
      const base = (f.l("rails")[0] as number[])[1]!;
      rubber.push(facingBack(plate(rect([-inner + t, inner - t], [t, base]), [], t, t / 3), D - t));
      for (const [z0, z1] of [[t, bh], [bh, top - 2 * t]] as const) {
        steel.push(facingBack(plate(rect([-inner + t, inner - t], [z0 === t ? base : z0, z1]), [], t, t / 3), D - t));
        const x = inner - lipS, spots: Vec2[] = [...along(z0 + lipS, z1 - lipS, (3 * pitch) / 2).flatMap((z) => SIDES.map((s): Vec2 => [s * x, z])), ...along(-x + pitch, x - pitch, pitch).flatMap((u) => [z0 + lipS, z1 - lipS].map((z): Vec2 => [u, z]))];
        bolts.push(...spots.map(([u, z]) => facingBack(at(head, u, z, 0), D)));
      }
    }
    /** The roof with its three flaps, each held by plastic screws at one edge, so that it swings up. */
    function roof() {
      const flaps = f.l("flaps"), [fw, lap, ft, hh] = f.a("flap_shape") as [number, number, number, number], beads = f.p("flap_beads");
      steel.push(k.translate(plate(rect([-inner, inner], [cd + t, D - t]), flaps.map((d) => rect([-fw + lap, fw - lap], [d[0]! + lap, d[1]! - lap], hh, 2)), t, t / 3), [0, 0, top - t]));
      for (const [d0, d1] of flaps as [number, number][]) {
        steel.push(k.translate(k.roundedBox(2 * fw, d1 - d0, ft, hh, { segments: 2, bevel: ft / 4 }), [0, (d0 + d1) / 2, top]), ...range(beads - 1).map((q) => k.translate(k.roundedBox((5 * fw) / 3, (4 * hh) / 3, ft, hh / 2, { segments: 2, bevel: ft / 2 }), [0, d0 + ((d1 - d0) * (q + 1)) / beads, top + ft])));
        for (const x of along(-fw + lap / 2, fw - lap / 2, (3 * pitch) / 2)) { plastic.push(at(head, x, d0 + lap / 2, top + ft)); bolts.push(at(head, x, d1 - lap / 2, top + ft)); }
      }
    }
    /** The breaker room: back wall with the holes for the sleeves and the truck's pins, floor with slots for air, ceiling, rails, the shutters' guides. Behind it the floor of the bus bar room. */
    function breakerRoom() {
      const [sr, pr] = f.a("sleeve_hole") as [number, number], [gx, gz] = c.arr("breaker.guide_pins") as [number, number], lift = c.p("breaker.underside"), [, ft, , fb] = c.arr("sleeve.flange") as [number, number, number, number], places = phases.flatMap((x) => sleeves.map((z): Vec2 => [x, z]));
      steel.push(facingBack(plate(rect([-inner, inner], [fz - lip, top - t]), [...places.map(([x, z]) => round(x, z, sr, 30)), ...SIDES.map((s) => round(s * gx, gz + lift, pr, 14))], t), wall));
      bolts.push(...places.flatMap(([x, z]) => SIDES.flatMap((s) => SIDES.map((q) => facingBack(at(head, x + s * fb, z + q * fb, 0), wall + t + ft)))));
      const [sl, sw, s0, s1, gap, run] = f.a("room_floor") as [number, number, number, number, number, number], slots = [s0, s1].flatMap((d) => along(-run, run, sl + gap).flatMap((x) => [-1, 0, 1].map((q) => rect([x - sl / 2, x + sl / 2], [d + q * 2 * sw - sw / 2, d + q * 2 * sw + sw / 2], sw / 2, 2))));
      steel.push(k.translate(plate(rect([-inner, inner], [df + t, wall]), slots, t), [0, 0, fz - t]), block([-inner, inner], [df + t, df + 2 * t], [fz - 3 * lipS, fz - t]), block([-inner, inner], [wall - t, wall], [fz - 3 * lipS, fz - lip]));
      steel.push(block([-inner, inner], [df + t, cd + t], [cz - t, cz]), block([-inner, inner], [cd, cd + t], [cz, top - t])); rubber.push(block([-inner + lip, inner - lip], [df, df + t], [cz - lip, cz]));
      const [r0, r1, rz, rd0, rd1] = f.a("rail") as [number, number, number, number, number], [gx0, gTop, g0, g1, g2, g3] = f.a("rail_guard") as [number, number, number, number, number, number];
      for (const s of SIDES) {
        steel.push(block([s * r0, s * r1].sort((u, v) => u - v), [rd0, rd1], [fz, rz], t / 2), across(plate([[rd0, rz], [rd1, rz], [rd1 - lip, gTop], [rd0 + 4 * t, gTop]], [rect([g0, g1], [g2, g3], t, 2)], t), s > 0 ? gx0 : -gx0 - t));
        bolts.push(...along(rd0 + 3 * lip, rd1 - 3 * lip, (3 * pitch) / 2).map((d) => at(small, s * (r1 - bolt / 3), d, rz)));
      }
      const [q0, q1, q2, q3, q4, q5] = f.a("plug_socket") as [number, number, number, number, number, number]; rubber.push(block([q0, q1], [q2, q3], [q4, q5 + t], 2 * t));
      const [u0, u1, ud, over, hold] = shutter(c).a("guides") as [number, number, number, number, number], [low, high] = shutter(c).a("shut") as [number, number], ph = shutter(c).a("plate")[1]!, stroke = shutter(c).p("travel");
      for (const s of SIDES) for (const z of [[low - stroke - over, low + ph + over / 2], [high - over / 2, high + ph + stroke + over]]) steel.push(bentUp(mirror([[u1, wall], [(u0 + u1) / 2, wall - thin / 2, thin], [u0, wall - thin / 2, thin], [u0, ud, thin], [u0 - hold, ud]], s), thin, z));
      steel.push(bentAcross([[wall + t, bz], [bd, bz, 4 * t], [back - t, bh, 4 * t], [back - t, top - 2 * t]], t, [-inner, inner]));
    }
    /** The strip between the doors with its louvres, the plate for the earthing lever, the sill. */
    function front() {
      const [z0, z1, fd, xa, xb, xc] = f.a("fascia") as [number, number, number, number, number, number], [ex, ez, er] = f.a("earthing_hole") as [number, number, number], left = door(c).a("left")[0]!, [l0, l1, lh, lw, lo, lt] = f.a("louvres") as [number, number, number, number, number, number], n = f.p("louvre_count"), [sill, sillD] = f.a("sill") as [number, number];
      const slits = range(n).map((i) => l0 + ((l1 - l0) * i) / (n - 1)), zm = (z0 + z1) / 2, z = [zm - lh / 2, zm + lh / 2];
      steel.push(...slits.map((x) => bentUp([[x - lw / 2, fd - lt / 2], [x, fd - lt / 2, lt], [x + lw, fd - lo]], lt, z)), facing(plate(rect([left, xa], [z0, z1]), slits.map((x) => rect([x, x + lw], z)), t, t / 3), fd + t), facing(plate(rect([xb, xc], [z0, z1], 2 * t), [round(ex, ez, er, 20)], t, t / 3), fd + t));
      rubber.push(block([left, xc], [fd + t, df], [z0, z0 + t]), block([left, xc], [fd + t, df], [z1 - t, z1]), block([-inner, inner], [df + t, df + sillD], [t, sill]));
    }
    /** Floor with the holes for the cables, rubber rings in them, two rails with the clamps that hold the cables, the duct for the small wiring. */
    function cableRoom() {
      const cr = c.p("power.cable_radius"), off = c.p("power.cable_offset"), depths = (c.arr("power.cable_depths") as number[]).map((d) => d - off), places = phases.flatMap((x) => depths.map((d): Vec2 => [x, d])), [ho, hi] = f.a("floor_hole") as [number, number], [y0, y1, yd, yt] = f.a("cable_rail") as [number, number, number, number], [mw, md, mh] = f.a("clamp") as [number, number, number], ym = (y0 + y1) / 2, behind = cr + 3 * t;
      steel.push(plate(rect([-inner, inner], [df + f.a("sill")[1]!, D - 2 * t]), places.map(([x, d]) => round(x, d, ho, 18)), t));
      for (const [x, d] of places) {
        rubber.push(k.translate(k.revolve([[hi, 0], [ho + 2 * t, 0], [ho + 2 * t, t / 2], [ho, t / 2], [ho, (3 * t) / 2], [ho + 2 * t, (3 * t) / 2], [hi, 4 * t], [hi, 0]], { segments: 16 }), [x, d, -t / 2]));
        plastic.push(k.translate(plate(rect([x - mw / 2, x + mw / 2], [d - md, d + behind], 3 * t, 3), [round(x, d, cr, 18)], mh, t), [0, 0, ym - mh / 2])); bolts.push(...SIDES.map((s) => facing(at(head, x + s * (mw / 2 - bolt), ym, 0), d - md)));
      }
      for (const b of depths.map((d) => d + behind)) steel.push(bentAcross([[b + yd, y0 + 3 * yt], [b + yd, y0 + yt / 2, yt], [b + yt / 2, y0 + yt / 2, yt], [b + yt / 2, y1 - yt / 2, yt], [b + yd, y1 - yt / 2, yt], [b + yd, y1 - 3 * yt]], yt, [-inner, inner]));
      const [tx0, tx1, td0, td1, tp, tw] = f.a("trunk") as [number, number, number, number, number, number];
      for (const [z0, z1] of [[2 * lipS, f.a("fascia")[0]! - lipS], [fz + lip, cz - 2 * lip]] as const) plastic.push(across(plate(rect([td0, td1], [z0, z1]), along(z0 + 2 * tw, z1 - 2 * tw, tp).map((q) => rect([td0 + tw, td1 - tw], [q - tw / 2, q + tw / 2])), thin), tx0), block([tx0 + thin, tx1 - t], [td1 - thin, td1], [z0, z1]), block([tx0 + thin, tx1 - t], [td0, td0 + thin], [z0, z1]));
    }
  },

  C_breaker_door(c) {
    const { p, a, l } = door(c), [z0, z1] = a("breaker") as [number, number], t = room(c).a("sheet")[0]!, [ww, wh, wz, wr, seal] = a("window") as [number, number, number, number, number], [bz, bR, br, behind, proud] = a("button") as [number, number, number, number, number], [cz, cr, co, ch] = a("crank_hole") as [number, number, number, number], hinges = a("hinges_breaker"), glass = p("glass"), st = seal / 3;
    const win = (g: number) => rect([-ww / 2 - g, ww / 2 + g], [wz - wh / 2 - g, wz + wh / 2 + g], wr + g, 4), rim = plate(win(seal), [win(-seal / 3)], st, st / 3), fit = fittings(c, hinges, hinges, a("handle_at")[0]);
    const sheet = leaf(c, z0, z1, [win(0), round(0, bz, br + t, 16), round(0, cz, cr, 24)], a("channels_breaker")), pane = facing(k.extrude(win(-t / 2), glass), t + glass), button = turnedFront([[0, proud], [br - proud / 3, proud], [br, (2 * proud) / 3], [br, -behind], [0, -behind]], 0, 0, bz);
    // the yellow plate, its writing drawn as lines, and the sign for the position: left the two halves of a plug together, right apart
    const [lw, lh, lz, lt] = a("label") as [number, number, number, number], lx = p("label_at"), w = warning((9 * lh) / 10, (4 * lh) / 5, lt / 2), [s0, s1, sz0, sz1, go, sd] = a("sign") as [number, number, number, number, number, number], sx = (s0 + s1) / 2, sm = (sz0 + sz1) / 2, u = sd / 3, up = sm + 9 * u;
    const lines = l("label_lines").map(([x0, x1, z, h]) => facing(at(k.box(x1! - x0!, h!, lt / 2), lx + (x0! + x1!) / 2, lz + z!, lt), 0)), card = plate(rect([s0, s1], [sz0, sz1], 3 * u, 2), [rect([sx - go / 2 - 5 * u, sx + go / 2 + 5 * u], [sm - 4 * u, sm + 4 * u], 2 * u, 2)], sd, u / 2);
    const mark = (x: number, gap: number) => SIDES.flatMap((s) => [facing(at(k.box((19 * u) / 2 - gap, 2 * u, u / 2), x + (s * ((19 * u) / 2 + gap)) / 2, up, sd), 0), facing(at(k.extrude(([[0, 0], [-5 * u, (7 * u) / 2], [-4 * u, 0], [-5 * u, (-7 * u) / 2]] as Vec2[]).map(([q, v]): Vec2 => [q + (s < 0 ? -gap : gap + 5 * u), v]), u / 2), x, up, sd + u / 4), 0)]);
    return [made("paint_door", hung(c, ...sheet)), made("plastic_dark", hung(c, ...fit.black, facing(rim, 0), facing(rim, 2 * t + glass + st), facing(at(w.dark, lx - lw / 2 + (5 * lh) / 9, lz - lh / 3, lt), 0), ...lines, ...mark(sx - go / 2, u / 2), ...mark(sx + go / 2, 4 * u))), made("bolt_steel", hung(c, ...fit.bright, bezel(br + t, bR, ch, 0, 0, bz), bezel(cr, co, ch, 0, 0, cz, 28))), made("window_glass", hung(c, pane)),
      made("sign_yellow", hung(c, facing(k.extrude(rect([lx - lw / 2, lx + lw / 2], [lz - lh / 2, lz + lh / 2], 2 * t, 3), lt), 0))), made("sign_white", hung(c, facing(card, 0))), made("button_red", hung(c, button))];
  },
  // turned aside to put the crank on; its node stands at its pin
  C_crank_slide(c) {
    const [r, t, pin] = door(c).a("crank_slide") as [number, number, number], h = door(c).a("crank_hole")[3]!, q = r / 3, lid = plate([...range(13).map((i): Vec2 => [-pin + r * Math.cos(Math.PI / 2 + (i / 12) * Math.PI), r * Math.sin(Math.PI / 2 + (i / 12) * Math.PI)]), ...range(7).map((i): Vec2 => [q * Math.cos(-Math.PI / 2 + (i / 6) * Math.PI), q * Math.sin(-Math.PI / 2 + (i / 6) * Math.PI)])], [], t, t / 4);
    return made("bolt_steel", facing(lid, -h), turnedFront([[0, t], [q / 2, t], [(3 * q) / 5, 0], [(3 * q) / 5, -t - h], [0, -t - h]], 0, -h - t, 0, 14), turnedFront([[0, 4 * t], [q / 2, 4 * t], [q / 2, 0], [0, 0]], -pin - r / 2, -h - t, 0, 12));
  },
  // the pointer of the sign for the position: it goes with the breaker
  C_position_pointer(c) {
    const sd = door(c).a("sign")[5]!, u = sd / 3;
    return made("button_red", block([(-5 * u) / 2, (5 * u) / 2], [-sd - 2 * u, -u / 4], [(-7 * u) / 2, (7 * u) / 2]), facing(at(k.extrude([[-5 * u, -9 * u], [5 * u, -9 * u], [0, (-7 * u) / 2]], u), 0, 0, sd + u / 2), 0));
  },
  C_cable_door(c) {
    const { a } = door(c), [z0, z1] = a("cable") as [number, number], hinges = a("hinges_cable"), fit = fittings(c, hinges, hinges, a("handle_at")[1]), [wide, high, z] = a("warning") as [number, number, number], w = warning(wide, high, a("label")[3]!);
    return [made("paint_door", hung(c, ...leaf(c, z0, z1, [], a("channels_cable")), ...fit.bright)), made("plastic_dark", hung(c, ...fit.black, facing(at(w.dark, 0, z, 0), 0))), made("sign_yellow", hung(c, facing(at(w.yellow, 0, z, 0), 0)))];
  },

  C_shutter_lower: (c) => shade(c, 0),
  C_shutter_upper: (c) => shade(c, 1),

  // the steel box with the devices on their rails; its door is a part of its own, below
  C_control_room(c) {
    const { a } = room(c), q = control(c), [W, , H] = a("size") as [number, number, number], [cz, cd] = a("cabinet") as [number, number], df = room(c).p("door_depth"), X = W / 2, [t, half, high, pt, gap] = q.a("box") as [number, number, number, number, number], lip = q.p("front_lip"), rows = q.a("rows"), [rl, rw, rd] = q.a("rail") as [number, number, number], [dh, dd, dp, dw] = q.a("duct") as [number, number, number, number], [tw, td, th] = q.a("terminal") as [number, number, number], [mod, mr] = q.a("module") as [number, number];
    const z0 = cz + t, z1 = H - t, x = X - t, [hr, hp] = q.a("holes") as [number, number], [entries, [down, er]] = q.l("entries") as [number[], [number, number]], rowsOfHoles = along(df + lip, cd - lip, hp).flatMap((d) => [z0 + lip, H - lip].map((z) => round(d, z, hr, 6))), wallOf = (s: number) => across(plate(rect([df, cd], [z0, H]), [...rowsOfHoles, ...entries.map((d) => round(d, H - down, er, 16))], t), s > 0 ? x : -X);
    const back = cd - t - gap, face = back - pt, zc = (z0 + H) / 2, on = face - rd, e = pt / 2, steel = [wallOf(1), wallOf(-1), block([-x, x], [df, cd], [z0, z0 + t]), block([-x, x], [df, cd], [z1, H], t / 4), block([-x, x], [cd - t, cd], [z0 + t, z1]), facing(plate(rect([-x, x], [z0 + t, z1]), [rect([-x + lip, x - lip], [z0 + t + lip, z1 - lip], 2 * t, 2)], t), df + t), block([-half, half], [back - pt, back], [zc - high / 2, zc + high / 2])];
    for (const z of rows) steel.push(bentAcross([[on, z - rw / 2], [on, z - rw / 2 + 3 * pt, pt], [face - e, z - rw / 2 + 4 * pt, pt], [face - e, z + rw / 2 - 4 * pt, pt], [on, z + rw / 2 - 3 * pt, pt], [on, z + rw / 2]], pt, [-rl, rl]));
    const grey: Mesh[] = [], white: Mesh[] = [];
    for (const z of [...rows.slice(1).map((v, i) => (v + rows[i]!) / 2), rows[0]! - 2 * dh]) grey.push(block([-rl, rl], [face - dd, face - dd + pt], [z - dh / 2, z + dh / 2]), ...SIDES.map((s) => k.translate(plate(rect([-rl, rl], [face - dd + pt, face]), along(-rl + dp, rl - dp, dp).map((u) => rect([u - dw / 2, u + dw / 2], [face - dd + 4 * pt, face - 4 * pt])), pt), [0, 0, z + (s * dh) / 2 - (s > 0 ? pt : 0)])));
    const sorts = q.a("device_sorts"), devices = q.l("devices") as [number, number, number, number][];
    for (const [i, z] of [rows[1]!, rows[2]!].entries()) for (const [j, [x0, w, h, d]] of devices.entries()) {
      const u = i ? -x0 - w : x0, own = sorts[j] ? white : grey, other = sorts[j] ? grey : white, n = Math.max(1, Math.round(w / mod)), step = on - (3 * d) / 4;
      own.push(block([u, u + w - e], [step, on], [z - h / 2, z + h / 2], pt), block([u, u + w - e], [on - d, step], [z - h / 4, z + h / 4]));
      for (const m of range(n)) { const mid = u + (m + 1 / 2) * mod; if (sorts[j]) other.push(block([mid - mod / 4, mid + mod / 4], [on - d - 2 * mr, on - d], [z - mr, z + 3 * mr], e)); steel.push(...SIDES.map((s) => facing(at(k.extrude(k.circleOutline(mr, 4), e), mid, z + (2 * s * h) / 5, 0), step))); }
    }
    for (const z of [rows[0]!, rows[3]!]) for (const i of range(Math.floor((5 * rl) / (3 * tw)))) { const u = (-5 * rl) / 6 + i * tw; (i % 11 === 10 ? white : grey).push(block([u + e / 2, u + tw - e / 2], [on - td, on], [z - th / 2, z + th / 2])); }
    return [made("galvanised", ...steel), made("plastic_grey", ...grey), made("sign_white", ...white)];
  },
  C_control_door(c) {
    const { a } = door(c), q = control(c), [z0, z1] = a("control") as [number, number], [rx, rz, rw, rh, ro, rd, less] = q.a("relay") as [number, number, number, number, number, number, number], [dw, dh, dz, key] = q.a("relay_face") as [number, number, number, number], [lx, lz, lp, lr, lo, drop] = q.a("lamps") as [number, number, number, number, number, number], [pw, ph, pt, low] = q.a("lamp_plate") as [number, number, number, number], [sr, sl, sw, so] = q.a("switch_size") as [number, number, number, number], lamps = [-1, 0, 1].map((i) => lx + i * lp), fit = fittings(c, a("hinges_control"), [a("lock")[3]!]);
    const hole = (g: number) => [[rx - rw / 2 + g, rx + rw / 2 - g], [rz - rh / 2 + g, rz + rh / 2 - g]] as const, thin = pt / 3, sheet = leaf(c, z0, z1, [rect([...hole(less)[0]], [...hole(less)[1]])], a("channels_control")), up = lz + drop / 2, on = (m: Mesh) => facing(m, 0);
    const face = on(at(k.roundedBox(rw, rh, ro, less, { segments: 3, bevel: ro / 4 }), rx, rz, 0)), body = block([...hole(less + pt)[0]], [0, rd], [...hole(less + pt)[1]], pt / 2), screen = on(at(k.roundedBox(dw, dh, thin, pt, { segments: 2 }), rx, rz + dz, ro)), keys = q.l("keys").map(([x, z]) => on(at(k.cylinder(key, thin, { segments: 10 }), rx + x!, rz + z!, ro))), leds = range(6).map((i) => on(at(k.box(key, key, thin), rx + rw / 2 - 2 * key, rz + dz + (5 / 2 - i) * 2 * key, ro)));
    // three lamps with a socket each on a white plate, the line that joins them, as on the drawing of a circuit
    const board = on(at(k.roundedBox(pw, ph, pt, pt, { segments: 2, bevel: thin }), lx, lz + low, 0)), lens = lamps.map((x) => turnedFront([[0, lo], [(2 * lr) / 3, (5 * lo) / 6], [(9 * lr) / 10, lo / 3], [(9 * lr) / 10, 0], [0, 0]], x, -pt, up)), rings = lamps.flatMap((x) => [bezel((9 * lr) / 10, (6 * lr) / 5, pt, x, -pt, up), bezel(lr / 4, (2 * lr) / 3, lo, x, -pt, lz - drop / 2, 14)]);
    const line = (x: number[], z: number[]) => block(x, [-pt - thin, -pt], z), mimic = [...lamps.map((x) => line([x - thin, x + thin], [lz - drop / 2 + lr, up - (6 * lr) / 5])), ...lamps.map((x) => line([x - thin, x + thin], [up + (6 * lr) / 5, up + 2 * lr])), line([lamps[0]! - lr, lamps[2]! + lr], [up + 2 * lr, up + 2 * lr + 2 * thin])];
    const knobs = q.l("switches").map(([x, z]) => k.merge(on(at(k.roundedBox((5 * sr) / 2, (5 * sr) / 2, pt, pt, { segments: 2, bevel: thin }), x!, z!, 0)), turnedFront([[0, so / 3], [(9 * sr) / 10, so / 3], [sr, so / 4], [sr, 0], [0, 0]], x!, -pt, z!), on(k.translate(k.rotate(k.roundedBox(sw, sl, (2 * so) / 3, (2 * sw) / 5, { segments: 2, bevel: thin }), [0, 0, 1], Math.PI / 5), [x!, z!, pt + so / 3]))));
    const push = q.l("push").map(([x, z]) => ({ cap: turnedFront([[0, 3 * pt], [sr / 2, 3 * pt], [(3 * sr) / 5, 2 * pt], [(3 * sr) / 5, 0], [0, 0]], x!, 0, z!), ring: bezel((3 * sr) / 5, (6 * sr) / 7, 2 * pt, x!, 0, z!) }));
    // plates for the name and for what each switch does: blank, their writing drawn as a line
    const plates = q.l("plates").map(([x, z, w, h]) => ({ card: on(at(k.roundedBox(w!, h!, thin, thin, { segments: 1 }), x!, z!, 0)), ink: on(at(k.box((3 * w!) / 5, h! / 4, thin / 2), x!, z!, thin)) }));
    return [made("paint_door", hung(c, ...sheet)), made("plastic_dark", hung(c, ...fit.black, face, body, ...knobs, ...mimic, ...plates.map((v) => v.ink))), made("bolt_steel", hung(c, ...fit.bright, ...rings, ...push.map((v) => v.ring))), made("display_green", hung(c, screen, leds[0]!, leds[1]!)), made("sign_white", hung(c, board, ...keys, ...leds.slice(2), ...lens, ...plates.map((v) => v.card))), made("button_red", hung(c, push[0]!.cap)), made("button_green", hung(c, push[1]!.cap))];
  },
};

/** One shutter, drawn where it is shut: a plate with its edges folded to the front, the ears by which it is lifted, the signs, whose flash is cut out of the yellow. */
function shade(c: C, i: 0 | 1) {
  const { a } = shutter(c), [half, high, d0, d1, edge] = a("plate") as [number, number, number, number, number], [g0, , , , hold] = a("guides") as [number, number, number, number, number], inner = g0 - (3 * hold) / 2, z = a("shut")[i]!, [sw, sh, st] = a("sign") as [number, number, number], t = d1 - d0;
  const ears = SIDES.map((s) => block([s * inner - (s > 0 ? hold : 0), s * inner + (s > 0 ? 0 : hold)], [d0 - edge, d0], [z + high / 3, z + (2 * high) / 3], t / 2)), sign = plate(triangle(sw, sh), [flash(sh)], st, st / 4);
  return [made("galvanised", block([-half, half], [d0, d1], [z, z + high]), ...[z, z + high - t].map((y) => block([-inner, inner], [d0 - edge, d0], [y, y + t])), ...ears), made("sign_yellow", ...(c.arr("power.phases") as number[]).map((x) => facing(at(sign, x, z + high / 2 - sh / 2, 0), d0)))];
}
