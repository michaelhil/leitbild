// The motor: frame with stator, rotor, bearings, flywheel, oil and air coolers. Every mesh is a set of closed solids (generator/lattice.ts),
// so the viewer can cut through it. Sizes: params/motor.toml; heights where parts meet: params/stack.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { TURN, arcBlock, atAngles, bar, bends, bridge, casing, copies, cylinder, disc, evenly, extrude, hex, hollow, hoop, lattice, lug, merge, onRound, outward, pipe, place, polar, rectFrame, rim, rotate, turned, web, type Rect, type Window } from "../../../generator/lattice.ts";

type C = Parameters<GroupModule["components"][string]>[0];
const of = (c: C) => ({ n: (k: string) => c.p(`motor.${k}`), a: (k: string) => c.arr(`motor.${k}`) as number[], l: (k: string) => c.arr(`motor.${k}`) as number[][], s: (k: string) => c.arr(`stack.${k}`) as number[], foot: c.p("stack.motor_foot") });
const up = (m: Mesh, z: number) => place(m, [0, 0, z]), range = (n: number) => [...Array(n).keys()];
/** A box given by its limits. */
const block = (c: C, x: number[], y: number[], z: number[], bevel = 0) => place(c.kit.box(x[1] - x[0], y[1] - y[0], z[1] - z[0], { bevel }), [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, z[0]]);

/** A plate standing in the plane of X and Z, its edges broken by b. */
const plate = (outline: Vec2[], t: number, b: number) => place(rotate(extrude(outline, t, { bevel: b }), [1, 0, 0], Math.PI / 2), [0, t / 2, 0]);
/** A flat cover on x = 0, pointing out along +X: y over ±half, z0 to z1, its corners rounded and its edge broken. */
const lid = (c: C, half: number, z0: number, z1: number, t: number, r: number, b: number) => place(outward(c.kit.roundedBox(z1 - z0, 2 * half, t, r, { segments: 3, bevel: b })), [0, 0, (z0 + z1) / 2]);
/** A box of bent sheet, open at both ends, between an inner and an outer row of rectangles; the four long edges have a radius. */
function sheetBox(inner: Rect[], outer: Rect[], r: number, w: number, steps: number): Mesh {
  const m = steps + 1, rows = Math.max(inner.length, outer.length);
  return lattice(4 * m, rows - 1, (i, j, s) => {
    const line = s ? outer : inner, [x, half, z0, z1] = line[Math.min(j, line.length - 1)], k = Math.floor(i / m), q = s ? r : r - w, a = Math.PI + (k + (i % m) / steps) * (Math.PI / 2);
    return [x, (k % 3 ? half - q : q - half) + q * Math.cos(a), (k < 2 ? z0 + q : z1 - q) + q * Math.sin(a)];
  }, { wrap: true });
}
/** The outer row of a flange from x0 to x1 that stands `out` beyond the rectangle, its edges broken. */
const flanged = (rect: (x: number, out: number) => Rect, x0: number, x1: number, out: number, b: number): Rect[] => [rect(x0, out - b), rect(x0 + b, out), rect(x1 - b, out), rect(x1, out - b)];
/** What closes a water connection: a blind flange with its bolts, standing on z = 0, the gasket left out. */
const blind = (c: C, r: number, pitch: number, t: number, seg: number, bolt: Mesh): [Mesh, Mesh] => [up(cylinder(r, t, { segments: seg, bevel: t / 6 }), c.p("fits.slide")), atAngles(place(bolt, [pitch, 0, t + c.p("fits.slide")]), evenly(c.p("motor.blind_bolts")))];
/** The two lifting eyes of a part that a hoist takes off, on the plane z = 0, side by side along Y. */
const eyesOn = (c: C) => { const [half, h, hole, t, at] = c.arr("motor.box_eyes") as number[], eye = rotate(lug(half, h, hole, t, (c.arr("motor.facets") as number[])[4]), [0, 0, 1], Math.PI / 2); return copies(eye, [[0, -at, 0], [0, at, 0]]); };

/** One of the two air coolers, at an angle round the motor. */
function airCooler(c: Ctx, angle: number) {
  const { n, a, l } = of(c), [, , , few] = a("facets"), b = n("broken_edge"), [cr, cn] = a("sheet_corner"), bolt = hex(l("bolts")[2]), [half, z0, z1, w, face, ft] = a("cooler"), [dHalf, , , back] = a("duct"), along = (m: Mesh) => rotate(m, [1, 0, 0], -Math.PI / 2);
  const rect = (x: number, out: number): Rect => [x, half + out, z0 - out, z1 + out], lip = dHalf - half, body = sheetBox([rect(back, -w), rect(face, -w)], [...flanged(rect, back, back + ft, lip, b), rect(back + ft, 0), rect(face - ft, 0), ...flanged(rect, face - ft, face, lip, b)], cr, w, cn);
  // the finned face: one ribbed plate with bars across
  const [finN, finD, finT, inset] = a("cooler_fins"), [bars, barH, barT] = a("cooler_bars"), yIn = half - w, snug = (cr - w) * (1 - Math.SQRT1_2), yFin = yIn - snug, xf = face - ft - inset, folds = range(2 * finN + 1), fold = (x: number, i: number): Vec2 => [x - (i % 2 ? finD : 0), yFin * (i / finN - 1)];   // the plate stays clear of the bent corners
  const fins = place(extrude([...folds.map((i) => fold(xf, i)), [xf - finD - finT, yFin], [xf - finD - finT, -yFin]], z1 - z0 - 2 * (w + snug), { crease: 20 }), [0, 0, z0 + w + snug]);
  const crossbars = range(bars).map((i) => z0 + ((z1 - z0) * (i + 1)) / (bars + 1)).map((z) => block(c, [xf, xf + barT], [-yIn, yIn], [z - barH / 2, z + barH / 2]));
  const [tr, deep, high, gap] = a("cooler_tubes"), tubes = copies(along(bar(tr, 2 * (half - w), 6)), range(deep * high).map((i): Vec3 => [(back + face) / 2 - finD + gap * ((i % deep) - (deep - 1) / 2), w - half, z0 + ((z1 - z0) * (Math.floor(i / deep) + 0.5)) / high]));
  // a water box at each end, on its tube plate
  const [plate, boxD, lap, hw] = a("cooler_header"), [pitch, boxPitch] = a("bolt_pitch"), p0 = back + ft + w, p1 = face - ft - w, q0 = z0 + lap, q1 = z1 - lap, e = half + plate, nb = Math.round((q1 - q0) / boxPitch);
  const sheet = block(c, [p0, p1], [half, e], [z0 + cr, z1 - cr], b), header = merge(block(c, [p0 + lap, p1 - lap], [e, e + boxD], [q0, q1], hw - b / 4), hollow(block(c, [p0 + lap + hw, p1 - lap - hw], [e + hw, e + boxD - hw], [q0 + hw, q1 - hw])));
  const headBolts = merge([p0 + lap / 2, p1 - lap / 2].flatMap((x) => range(nb + 1).map((i) => place(along(bolt), [x, e, q0 + ((q1 - q0) * i) / nb])))), otherEnd = (m: Mesh) => place(m, [p0 + p1, 0, 0], [0, 0, Math.PI]);
  const [so, si, sf, sft, sl, sIn] = a("cooler_stubs"), sb = sft / 6, stub = along(turned([[si, 0], [so, 0], [so, sl - sft], [sf - sb, sl - sft], [sf, sl - sft + sb], [sf, sl - sb], [sf - sb, sl], [si, sl]], few));
  const ports = (m: Mesh) => [q0 + sIn, q1 - sIn].map((z) => place(m, [(p0 + p1) / 2, e + boxD, z])), [shut, shutBolts] = blind(c, sf, (so + sf) / 2, sft, few, bolt).map((m) => along(up(m, sl)));
  // both coolers have their water at the end away from the terminal box
  const wet = angle > 0 ? (m: Mesh | Mesh[]) => merge(m) : (m: Mesh | Mesh[]) => otherEnd(merge(m)), eyes = place(eyesOn(c), [(back + face) / 2, 0, z1]);
  const mate = merge(rim(half + lip / 3, z0 - lip / 3, z1 + lip / 3, pitch).map(([y, z]) => place(outward(bolt), [face, y, z]))), there = (...m: (Mesh | Mesh[])[]) => rotate(merge(...m), [0, 0, 1], angle);
  return [
    c.kit.part("paint_cooler", there(body, crossbars, sheet, otherEnd(sheet), eyes)),
    c.kit.part("paint_box", there(header, otherEnd(header))),
    c.kit.part("pipe_steel", there(fins, tubes, wet(ports(stub)), wet(ports(shut)))),
    c.kit.part("machined_steel", there(headBolts, otherEnd(headBolts), mate, wet(ports(shutBolts)))),
  ];
}

export const components: GroupModule["components"] = {
  // One solid from the foot to the ring under the flywheel cover: foot, skirt, frame, bracket. Ribs, ducts and covers are set on it.
  C_stator(c) {
    const { n, a, l, s, foot } = of(c), [seg, iron, , , round] = a("facets"), [big, , small] = l("bolts"), bays = n("bays"), half = n("window_half"), t = n("rib"), R = n("frame_radius"), bay = TURN / bays, ribAt = evenly(bays, bay / 2), b = n("broken_edge");
    const [ro, wall] = a("shell"), [bore, footR, footH] = a("foot"), [sr, sw, waistZ, waistH] = a("skirt"), shellZ = waistZ + waistH, [g0, g1] = a("girth"), [b0, b1] = s("bracket").map((z) => z - foot), seat = s("thrust_bearing")[0] - foot, top = s("cover")[0] - foot, [ur, uw, uf] = a("upper_skirt"), fr = a("cover")[0];
    const [dHalf, d0, dWall, dFace] = a("duct"), [nHalf, n1] = a("neck"), [w0, w1] = a("skirt_window"), [f0, f1] = a("frame_window"), [u0, u1] = a("upper_window").map((z) => b1 + z), onShell = onRound(ro, seg), covered = a("skirt_covered"), blank = a("frame_closed");
    const openBays = (not: number[]) => range(bays).filter((i) => !not.includes(i)).map((i) => i * bay), inSkirt = openBays(covered), inFrame = openBays(blank), windows = (at: number[], z0: number, z1: number) => at.map((m): Window => [m, half, z0, z1]);
    const body = casing(seg, 2,
      [[bore, 0], [bore, footH], [sr - sw, footH], [sr - sw, shellZ], [ro - wall, shellZ], [ro - wall, b0], [n("bracket_bore"), b0], [n("bracket_bore"), seat], [ur - uw, seat], [ur - uw, top]],
      [[footR, 0], [footR, footH - b], [footR - b, footH], [sr, footH], [sr, waistZ], [R - b, waistZ], [R, waistZ + b], [R, shellZ - b], [R - b, shellZ], [ro, shellZ], [ro, g0], [R - b, g0], [R, g0 + b], [R, g1 - b], [R - b, g1], [ro, g1], [ro, b0], [R - b, b0], [R, b0 + b], [R, b1 - b], [R - b, b1], [ur, b1], [ur, top - uf], [fr - b, top - uf], [fr, top - uf + b], [fr, top]],
      [...[Math.PI / 2, -Math.PI / 2].map((m): Window => [m, Math.asin((dHalf - 2 * dWall) / ro), d0 + dWall, g0 - dWall]), [0, Math.asin((nHalf - dWall) / ro), d0 + dWall, n1 - dWall], ...windows(inSkirt, w0, w1), ...windows(inFrame, f0, f1), ...windows(openBays([]), u0, u1)]);
    const ducts = atAngles(rectFrame(dHalf, d0, g0, dWall, onShell, dFace, 16), [Math.PI / 2, -Math.PI / 2]), neck = rectFrame(nHalf, d0, n1, dWall, onShell, dFace, 8);
    // ribs, gussets, lifting lugs
    const long = a("long_ribs"), apart = (from: number[], these: number[]) => from.filter((x) => !these.some((y) => Math.abs(x - y) < t)), rib = (z0: number, z1: number, at: number[]) => atAngles(block(c, [ro, R], [-t / 2, t / 2], [z0, z1], t / 5), at);
    const [gH, gEnd] = a("gusset"), [lHalf, lH, lHole, lT] = a("lugs"), lugAt = a("lug_angles");
    const ribs = [atAngles(plate([[sr, footH], [footR - t, footH], [R - t, waistZ], [sr, waistZ]], t, t / 5), ribAt), rib(shellZ, g0, long), rib(shellZ, d0, apart(ribAt, long)), rib(g1, b0, ribAt), atAngles(plate([[ur, b1], [R - t, b1], [R - t, b1 + gEnd], [ur + t, b1 + gH], [ur, b1 + gH]], t, t / 5), apart(ribAt, lugAt))];
    const eyes = atAngles(place(lug(lHalf, lH, lHole, lT, round + 4), [(ur + R) / 2, 0, b1]), lugAt);
    // inspection covers with their bolts, louvres, foot bolts
    const closed = covered.map((i) => i * bay), [pT, pLap, pBolts] = a("cover_plate"), pHalf = half + pLap / sr, gaps = pBolts / 2 - 1;
    const plates = atAngles(arcBlock(sr * Math.cos(Math.PI / seg), sr + pT, w0 - pLap, w1 + pLap, -pHalf, pHalf, 10), closed);
    const plateBolts = atAngles(merge(range(gaps + 1).flatMap((i) => [w0 - pLap / 2, w1 + pLap / 2].map((z) => rotate(place(outward(hex(small)), [sr + pT, 0, z]), [0, 0, 1], (pHalf - pLap / sr / 2) * ((2 * i) / gaps - 1))))), closed);
    // a louvre: slanted blades flush with the wall, a frame on the wall that hides their ends, a dark screen behind them, boxed in to the wall, and a grey mat behind that, seen from inside
    const [pitch, deep, thin] = a("louvre"), [fOut, fLap, fLip, screenT] = a("louvre_frame"), dx = (deep / 2) * Math.cos(n("louvre_tilt")), dz = (deep / 2) * Math.sin(n("louvre_tilt")), fit = c.p("fits.slide");
    const louvres = (r: number, w: number, z0: number, z1: number, at: number[]) => {
      const flat = r * Math.cos(Math.PI / seg), wide = (r - w) * Math.sin(half), xb = flat * Math.cos(half) - dx - fit, x0 = xb - dx - fit, q = Math.round((z1 - z0) / pitch), over = half + fLap / r, clear = half - fLip / r, zs = [z0 - fLap, z0 + fLip, z1 - fLip, z1 + fLap], as = [-over, ...range(5).map((i) => clear * (i / 2 - 1)), over];
      const frame = lattice(as.length - 1, 3, (i, j, side) => polar(side ? r + fOut : flat, as[i], zs[j]), { open: (i, j) => j === 1 && i > 0 && i < as.length - 2 });
      const blade = web([[-dx, dz - thin], [dx, -dz - thin], [dx, -dz + thin], [-dx, dz + thin]], 2 * (wide - fit)), back = (x: number) => block(c, [x - screenT, x], [-wide - screenT, wide + screenT], [z0 - screenT, z1 + screenT]), box = rectFrame(wide + screenT, z0 - screenT, z1 + screenT, screenT, onRound(r - w, seg / 2), x0);
      return [frame, merge(back(x0 - screenT), range(q).map((i) => place(blade, [xb, 0, z0 + ((z1 - z0) * (i + 0.5)) / q]))), merge(box, back(x0))].map((m) => atAngles(m, at));
    };
    const low = louvres(sr, sw, w0, w1, inSkirt), high = louvres(ro, wall, f0, f1, inFrame);
    const [fb, fn] = a("foot_bolts"), footBolts = atAngles(place(hex(big, true), [fb, 0, footH]), evenly(fn, TURN / fn / 2));
    // a junction box for the instruments, with its conduits through a gland plate into the frame below it
    const [iHalf, iDeep, i0, i1, iR, iGap, iIn, iPlate] = a("instrument_box"), x0 = ro + t, atBox = (m: Mesh) => rotate(m, [0, 0, 1], n("instrument_at"));
    const iLid = place(lid(c, iHalf - t, i0 + t, i1 - t, t / 2, t, t / 8), [x0 + iDeep, 0, 0]), iBox = merge(block(c, [x0, x0 + iDeep], [-iHalf, iHalf], [i0, i1], t / 2), [i0 + t, i1 - 2 * t].map((z) => bridge(iHalf - t, onShell, () => x0, z, z + t, 4)), bridge(iHalf - t, onShell, () => x0, iIn - iPlate, iIn + iPlate, 4));
    const xc = x0 + iDeep / 2, nut = cylinder((3 * iR) / 2, t, { segments: round, bevel: t / 5 }), conduits = merge([-1, 0, 1].flatMap((k) => { const y = k * iGap; return [pipe(bends([[xc, y, i0 - t], [xc, y, iIn], [x0, y, iIn]], 3 * iR, 4), iR, 0, round), place(nut, [xc, y, i0 - t]), place(outward(nut), [x0, y, iIn])]; }));
    // iron and windings
    const [rc, oc] = a("core"), [k0, k1] = s("stator_core").map((z) => z - foot), [ringT, ringN] = a("core_rings"), rings = range(ringN).map((i) => k0 + ((k1 - k0 - ringT) * i) / (ringN - 1)).map((z) => hoop(oc, ro - wall, z, z + ringT, iron));
    const prof = l("winding"), [coils, groove] = a("coils"), slant = n("coil_slant"), reach = prof.at(-1)![0];
    const ends = lattice(coils * 2, prof.length - 1, (i, j, side) => { const [z, r0, r1] = prof[j], g = ((i % 2 ? 1 : -1) * groove) / 2; return polar(side ? r1 + g : r0 - g, (i / coils / 2) * TURN + (slant * z) / reach, z); }, { wrap: true });
    return [
      c.kit.part("paint_motor", body, ducts, neck, ribs, eyes, rings),
      c.kit.part("paint_cover", plates, low[0], high[0], atBox(iLid)),
      c.kit.part("paint_box", low[1], high[1], atBox(iBox)),
      c.kit.part("laminated_iron", hoop(rc, oc, k0, k1, iron)),
      c.kit.part("copper", up(ends, k1), place(ends, [0, 0, k0], [Math.PI, 0, 0])),
      c.kit.part("dark_fitting", low[2], high[2], atBox(conduits)),
      c.kit.part("machined_steel", footBolts, plateBolts),
    ];
  },

  C_rotor(c) {
    const { n, a, l, s } = of(c), [, iron, inside] = a("facets"), shaft = l("rotor_shaft") as Vec2[], base = s("spool")[1], [z0, z1] = s("stator_core").map((z) => z - base), r = n("rotor_core"), top = shaft.at(-1)![1];
    const seat = Math.max(...shaft.filter((p) => p[1] > z0 - r / 2 && p[1] < z1).map((p) => p[0])), [g0, g1, gh] = a("rotor_rings"), [f0, f1, ft, fh, fn] = a("rotor_fan"), [cb, cn] = a("coupling_bolts");
    // the short-circuit rings of the cage, with the fan blades on them
    const end = merge(hoop(g0, g1, 0, gh, inside, gh / 6), atAngles(block(c, [f0, f1], [-ft / 2, ft / 2], [gh, gh + fh]), evenly(fn)));
    return [
      c.kit.part("machined_steel", turned([[0, 0], ...shaft, [0, top]], inside), atAngles(place(hex(l("bolts")[0]), [cb, 0, shaft[1][1]]), evenly(cn))),
      c.kit.part("laminated_iron", hoop(seat, r, z0, z1, iron)),
      c.kit.part("copper", up(end, z1), place(end, [0, 0, z0], [Math.PI, 0, 0])),
    ];
  },

  C_lower_bearing(c) {
    const { a, l } = of(c), [, , inside, few, round] = a("facets"), [r0, r1, w, h, pipeH] = a("low_pot"), [fr, f0, f1] = a("low_flange"), [l0, lz] = a("low_lid"), [p0, p1, pz0, pz1, pn] = a("low_pads"), [hr, h0] = a("low_holder"), [cr, ct, cz, cp, cn] = a("low_coil"), half = a("pad_half")[1];
    // the ring the coupling guard hangs from, on four rods
    const [off, at, rod] = c.arr("guard.hangers") as number[], [ringHalf, ringT] = a("guard_ring"), long = (c.arr("stack.lower_bearing") as Vec2)[0] - (c.arr("stack.coupling_half") as Vec2)[0] - (c.arr("guard.heights") as Vec2)[1] - c.p("fits.slide");
    const pot = casing(inside, 1, [[r0, pipeH], [r0 + w, pipeH], [r0 + w, w], [r1 - w, w], [r1 - w, h], [hr, h], [hr, h0], [p1, h0], [p1, h], [l0, h]], [[r0, 0], [r1, 0], [r1, f0], [fr, f0], [fr, f1], [r1, f1], [r1, lz], [l0, lz]]);
    return [
      c.kit.part("paint_motor", pot),
      c.kit.part("bearing_metal", atAngles(arcBlock(p0, onRound(p1, inside / 2)(0), pz0, pz1, -half, half, 3), evenly(pn))),
      c.kit.part("pipe_steel", range(cn).map((i) => turned(c.kit.circleOutline(ct, 5).map(([x, z]): Vec2 => [cr + x, cz + i * cp + z]), few, 80))),
      c.kit.part("machined_steel", atAngles(place(hex(l("bolts")[1]), [(r1 + fr) / 2, 0, f1]), evenly(round)), up(hoop(at - ringHalf, at + ringHalf, 0, ringT, inside, ringT / 6), -long), atAngles(place(c.kit.cylinder(rod, long - ringT, { segments: 8 }), [at, 0, ringT - long]), [off, -off, Math.PI + off, Math.PI - off])),
    ];
  },

  C_thrust_bearing(c) {
    const { a, l } = of(c), [fine, , inside, , round] = a("facets"), [r0, r1, w, h, pipeH, fr, ft] = a("pot"), [l0, lz] = a("pot_lid"), [t0, t1, lo0, lo1, hi0, hi1, pn] = a("thrust_pads"), [g0, g1, gz0, gz1, gr] = a("guide_pads"), [half, gHalf] = a("pad_half");
    const pads = (ri: number, ro: number, z0: number, z1: number, ha: number, n: number) => atAngles(arcBlock(ri, ro, z0, z1, -ha, ha, n), evenly(pn));
    return [
      c.kit.part("paint_pot", casing(fine, 2, [[r0, pipeH], [r0 + w, pipeH], [r0 + w, w], [r1 - w, w], [r1 - w, h], [t1, h], [t1, hi1], [l0, hi1]], [[r0, 0], [fr, 0], [fr, ft], [r1, ft], [r1, h - 2 * w], [fr, h - 2 * w], [fr, lz], [l0, lz]])),
      c.kit.part("forged_steel", turned([[t0, w], [gr, w], [gr, gz1 + w], [g1, gz1 + w], [g1, lo0], [t0, lo0]], inside)),
      c.kit.part("machined_steel", turned(l("collar") as Vec2[], inside), ...[lz, ft].map((z) => atAngles(place(hex(l("bolts")[0]), [(r1 + fr) / 2, 0, z]), evenly(round)))),   // the water lifts the shaft against the lid
      c.kit.part("bearing_metal", pads(t0, t1, lo0, lo1, half, 2), pads(l0, t1, hi0, hi1, half, 2), pads(g0, onRound(g1, inside)(0), gz0, gz1, gHalf, 3)),
    ];
  },

  C_anti_reverse(c) {
    const { n, a, l, s } = of(c), [fine, , inside, , round] = a("facets"), [r0, tip, root, base, z0, z1] = a("ratchet"), teeth = n("teeth"), [pr, pinR, nutR] = a("pawl_pin"), under = s("flywheel")[0] - s("thrust_bearing")[1], gap = z0 - base;
    const plate = lattice(teeth * 2, 1, (i, j, side) => polar(j ? (i % 2 ? root : tip) : r0, (((i >> 1) + (i % 2) / fine) / teeth) * TURN, side ? z1 : z0), { wrap: true, crease: 30 });
    const outline = (l("pawl") as Vec2[]).map(([along, out]): Vec2 => [out, along]), each = (m: Mesh) => atAngles(place(m, [pr, 0, 0]), evenly(n("pawl_count")));
    return [
      c.kit.part("forged_steel", hoop(r0, root, 0, base, inside), plate, each(up(extrude(outline, z1 - z0 - 2 * gap), z0 + gap))),
      c.kit.part("machined_steel", each(merge(up(bar(pinR, under - z1 + gap, round), z1 - gap), up(bar(nutR, gap, 6), z0))), atAngles(place(bar(pinR, gap, 6), [(r0 + root) / 2, 0, base]), evenly(round))),
    ];
  },

  // Two plates bolted together, drawn as one solid with the joint between them.
  C_flywheel(c) {
    const { n, a, l, s } = of(c), [seg, , inside] = a("facets"), R = n("flywheel_radius"), [r, b, joint] = a("flywheel"), [z0, z1] = s("flywheel"), h = z1 - z0, [br, bn] = a("flywheel_bolts"), [nr, nh] = a("flywheel_nut"), bolt = hex(l("bolts")[0]), bore = r / Math.cos(Math.PI / (seg / 3));   // its flats clear the round shaft
    return [
      c.kit.part("forged_steel", casing(seg, 3, [[bore, 0], [bore, h]], [[R - b, 0], [R, b], [R, (h - joint) / 2], [R - joint, h / 2], [R, (h + joint) / 2], [R, h - b], [R - b, h]])),
      c.kit.part("machined_steel", hoop(r, nr, h, h + nh, inside, b), atAngles(place(bolt, [br, 0, h]), evenly(bn)), atAngles(place(bolt, [br, 0, 0], [Math.PI, 0, 0]), evenly(bn))),
    ];
  },

  C_flywheel_cover(c) {
    const { n, a, l } = of(c), [seg] = a("facets"), [fr, ro, w, ft] = a("cover"), dome = l("cover_dome") as Vec2[], z1 = dome[0][1], cols = n("cover_vent_columns"), [er, eHalf, eH, eHole, eT, en] = a("cover_eyes");
    const k = dome.findIndex((p) => p[0] < er), [p, q] = [dome[k - 1], dome[k]], ez = p[1] + ((q[1] - p[1]) * (p[0] - er)) / (p[0] - q[0]), slots = l("cover_vents").flatMap(([v0, v1]) => evenly(cols).map((m): Window => [m, n("cover_vent_half"), v0, v1]));
    const body = casing(seg, 2, [[ro - w, 0], ...dome.filter((_, i) => i < 4 || i % 2).map(([r, z]): Vec2 => [Math.max(0, r - w), z === z1 ? z : z - w])], [[fr, 0], [fr, ft - n("broken_edge")], [fr - n("broken_edge"), ft], [ro, ft], ...dome], slots);
    return [
      c.kit.part("paint_cover", body, atAngles(place(rotate(lug(eHalf, eH, eHole, eT, 12), [0, 0, 1], Math.PI / 2), [er, 0, ez - eT / 8]), evenly(en, TURN / en / 2))),
      c.kit.part("machined_steel", atAngles(place(hex(l("bolts")[2]), [(fr + ro) / 2, 0, ft]), evenly(cols, TURN / cols / 2))),
    ];
  },

  C_oil_lift_pump(c) {
    const { n, a, l, s, foot } = of(c), [seg, iron, , few, round] = a("facets"), [x0, x1, half, z, t, drop, webAt] = a("lift_shelf"), [mx, mr, ml, mh, fin] = a("lift_motor"), [pw, pr, cr, cl] = a("lift_pump"), [rx, rz, rb] = a("lift_run"), turn = (...m: (Mesh | Mesh[])[]) => rotate(merge(...m), [0, 0, 1], n("lift_at"));
    const shelf = [block(c, [x0, x1], [-half, half], [z - t, z], t / 5), ...[-1, 1].map((k) => place(web([[x0, z - t - drop], [x0 + 2 * t, z - t - drop], [x1 - t, z - 3 * t], [x1 - t, z - t], [x0, z - t]], t / 2), [0, k * webAt, 0]))];
    // along the tangent (Y): the motor, a coupling, the pump
    const along = (m: Mesh, y: number) => place(m, [mx, y, z + mh], [-Math.PI / 2, 0, 0]), teeth = few, fins = range(2 * teeth).map((i): Vec2 => { const r = i % 2 ? mr - fin : mr, at = (i / 2 / teeth) * TURN; return [r * Math.cos(at), r * Math.sin(at)]; });
    const m0 = fin - half, m1 = m0 + 2 * fin, m2 = m1 + ml, m3 = m2 + 2 * fin, p0 = m3 + cl, shield = cylinder(mr - fin / 2, 2 * fin, { segments: few + round, bevel: fin / 2 }), feet = [[m0, m1], [m2, m3]].map((y) => block(c, [mx - mr / 2, mx + mr / 2], y, [z, z + mh - mr + fin]));
    const box = block(c, [mx - mr / 3, mx + mr / 3], [m1 + ml / 4, m2 - ml / 4], [z + mh + mr, z + mh + mr + 3 * fin], fin / 4), pump = [along(bar(pr, pw, few), p0), block(c, [mx - pr, mx + pr], [p0 + fin, p0 + pw - fin], [z, z + mh - pr + fin / 8])], zp = z + mh + pr;
    const pot = onRound(a("pot")[1] / Math.cos(Math.PI / iron), iron), R = onRound(n("frame_radius") / Math.cos(Math.PI / seg), seg), lines = l("lift_pipes"), runs = lines.map(([r, y], i) => { const py = p0 + (pw * (2 * i + 1)) / 4, rise = zp + rb * (4 - 2 * i); return pipe(bends([[mx, py, zp], [mx, py, rise], [rx, y, rise], [rx, y, rz], [pot(y), y, rz]], rb, 3), r, 0, round, { end: (p) => [pot(p[1]), p[1], p[2]] }); });
    const clips = [a("girth")[1], s("bracket")[1] - foot - t].map((zc) => merge(lines.map(([r, y]) => block(c, [R(y - r), rx - r], [y - r, y + r], [zc - t, zc]))));
    return [
      c.kit.part("paint_motor", turn(shelf, along(shield, m0), along(extrude(fins, ml, { crease: 20 }), m1), along(shield, m2), feet)),
      c.kit.part("dark_fitting", turn(box, pump, along(bar(cr, cl, round), m3), clips)),
      c.kit.part("pipe_steel", turn(runs)),
    ];
  },

  C_oil_cooler(c) {
    const { n, a, l, s } = of(c), [seg, iron, inside, few, round] = a("facets"), R = n("oil_cooler_radius"), [w, fr, ft, sheet, dishH, f0] = a("oil_cooler"), [z0, z1] = s("oil_cooler"), H = z1 - z0, axis = c.p("stack.oil_cooler_axis"), mid = hex(l("bolts")[1]), flip = (m: Mesh) => place(m, [0, 0, H], [Math.PI, 0, 0]);
    const dish = l("oil_cooler_dish") as Vec2[], outer = dish.map(([r, z]): Vec2 => [r * R, z * dishH]), f1 = f0 + ft, t1 = f1 + sheet, sh = t1 + ft;
    const head = casing(inside, 2, [...dish.map(([r, z]): Vec2 => [r * (R - w), w + z * (dishH - w)]), [R - w, f1]], [...outer, [R, f0], [fr, f0], [fr, f1]]), plate = disc(fr, f1, t1, inside), shell = casing(inside, 2, [[R - w, t1], [R - w, H - t1]], [[fr, t1], [fr, sh], [R, sh], [R, H - sh], [fr, H - sh], [fr, H - t1]]);
    const ring = atAngles(merge(place(mid, [(R + fr) / 2, 0, sh]), place(mid, [(R + fr) / 2, 0, f0], [Math.PI, 0, 0])), evenly(round, TURN / round / 2));
    const [tr, gap, rows] = a("oil_tubes"), hexes = range(2 * rows + 1).map((i) => i - rows), spots = hexes.flatMap((q) => hexes.filter((r) => Math.abs(q + r) <= rows).map((r): Vec3 => [gap * (q + r / 2), (gap * r * Math.sqrt(3)) / 2, t1]));
    // the saddles that tie it to the frame
    const [b0, b1, bh, sHalf, st] = a("saddle"), shellAt = onRound(R / Math.cos(Math.PI / inside), inside), frameAt = onRound(a("shell")[0] / Math.cos(Math.PI / seg), seg);
    const saddle = (z: number) => [...[z - bh / 2, z + bh / 2 - st].map((q) => bridge(sHalf, shellAt, (y) => axis - frameAt(y), q, q + st, round)), ...[-1, 1].map((k) => lattice(1, 1, (i, j, side): Vec3 => { const y = k * (sHalf - st * (i + 1)); return [j ? axis - frameAt(y) : shellAt(y), y, side ? z + bh / 2 - st : z - bh / 2 + st]; }))];
    // oil to and from the upper bearing's pot, whose axis is the motor's
    const [po, pi, pf, pt] = a("oil_pipes"), [hz, lz, ly, ez, bend] = a("oil_pipe_run"), potAt = onRound(a("pot")[1] / Math.cos(Math.PI / iron), iron), joint = hoop(po, pf, 0, pt, few, pt / 8);
    const onPot = (p: Vec3): Vec3 => [axis - potAt(p[1]), p[1], p[2]], onCooler = (p: Vec3): Vec3 => [shellAt(p[1]), p[1], p[2]];
    const straight = pipe([[R, 0, hz], [axis - potAt(0), 0, hz]], po, pi, few, { start: onCooler, end: onPot }), bent = pipe(bends([[0, -R, lz], [0, -ly, lz], [0, -ly, ez], [axis - potAt(ly), -ly, ez]], bend, 4), po, pi, few, { start: (p) => [p[0], -shellAt(p[0]), p[2]], end: onPot });
    const joints = [place(outward(joint), [R + 2 * pt, 0, hz]), place(joint, [0, -ly, lz + 2 * bend]), place(joint, [0, -ly, ez - 2 * bend])];
    const [wo, wi, wf, wt, reach] = a("oil_water"), water = merge(pipe([[R, 0, 0], [reach, 0, 0]], wo, wi, few, { start: onCooler }), place(outward(hoop(wo, wf, 0, wt, few, wt / 6)), [reach - wt, 0, 0])), wz = (dishH + f0) / 2, [shut, shutBolts] = blind(c, wf, (wo + wf) / 2, wt, few, hex(l("bolts")[2])).map((m) => place(outward(m), [reach, 0, 0])), ends = (m: Mesh) => [wz, H - wz].map((z) => place(m, [0, 0, z], [0, 0, Math.PI]));
    return [
      c.kit.part("paint_cooler", head, flip(head), shell, saddle(b0), saddle(b1)),
      c.kit.part("pipe_steel", copies(bar(tr, H - 2 * t1, 6), spots), straight, bent, joints, ends(water), ends(shut)),
      c.kit.part("machined_steel", plate, flip(plate), ring, flip(ring), ends(shutBolts)),
    ];
  },

  // One cooler is built facing +X and set to either side; its water connections then point opposite ways.
  C_air_cooler_1: (c) => airCooler(c, Math.PI / 2),
  C_air_cooler_2: (c) => airCooler(c, -Math.PI / 2),

  C_terminal_box(c) {
    const { n, a, l } = of(c), [, , , , round] = a("facets"), bolt = outward(hex(l("bolts")[2])), face = n("terminal_face"), [half, z0, z1, w, lidT, edge] = a("terminal_box"), [cr, cn] = a("sheet_corner"), [nHalf] = a("neck"), [, , nWall, back] = a("duct"), front = face - lidT;
    const rect = (x: number, out: number): Rect => [x, half + out, z0 - out, z1 + out], hole = nHalf - nWall - half;
    const shell = sheetBox([rect(back, hole), rect(back + w, hole), rect(back + w, -w), rect(front, -w)], [rect(back, 0), rect(front - lidT, 0), ...flanged(rect, front - lidT, front, edge, lidT / 4)], cr, w, cn), cover = place(lid(c, half + edge, z0 - edge, z1 + edge, lidT, cr, lidT / 4), [front, 0, 0]);
    const [gx, gy, gt, gIn, gPitch] = a("gland_plate"), xm = (back + front) / 2, plateBolts = rim(gy - gIn, gIn - gx, gx - gIn, gPitch).map(([y, x]) => place(hex(l("bolts")[2]), [xm + x, y, z0 - gt], [Math.PI, 0, 0]));
    const [bw, bt, bl, bz, apart] = a("busbar"), phases = [-apart, 0, apart], post = l("bushings") as Vec2[], tip = back + w + post.at(-1)![1];
    return [
      c.kit.part("paint_box", shell, place(eyesOn(c), [xm, 0, z1])),
      c.kit.part("paint_cover", cover, block(c, [xm - gx, xm + gx], [-gy, gy], [z0 - gt, z0], gt / 4)),
      c.kit.part("machined_steel", merge(rim(half + edge / 2, z0 - edge / 2, z1 + edge / 2, a("bolt_pitch")[2]).map(([y, z]) => place(bolt, [face, y, z]))), plateBolts),
      c.kit.part("bearing_metal", copies(outward(turned([[0, 0], ...post], round, 70)), phases.map((y): Vec3 => [back + w, y, bz]))),
      c.kit.part("copper", phases.map((y) => block(c, [tip, tip + bt], [y - bw / 2, y + bw / 2], [bz + bw - bl, bz + bw], bt / 4))),
    ];
  },
};
