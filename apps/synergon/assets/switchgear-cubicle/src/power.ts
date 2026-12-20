// What carries the current in the cubicle and what holds it. Drawn in [across, depth, height] (sheet.ts); sizes: params/power.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import { bends } from "../../../generator/skin.ts";
import { SIDES, across, at, bent, bentAcross, block, facing, facingBack, hexTo, hollow, k, made, plate, range, reader, rect, rod, round, shed, spindle, turnedBack, type C, type Corner, type Mesh, type Vec2, type Vec3 } from "./sheet.ts";

const power = reader("power"), bars = reader("bars"), sleeve = reader("sleeve"), post = reader("post"), ct = reader("transformer"), earthing = reader("earthing"), cables = reader("cables");
const phases = (c: C) => power(c).a("phases");

/** Flat copper bar along a line in [depth, height], its long edges broken. */
const copper = (line: Corner[], wide: number, thick: number, edge: number, x: number) => across(k.extrude(bent(line, thick), wide, { bevel: edge }), x - wide / 2);
/** A bolt through something between two depths: head with washer to one side, nut and the end of the thread to the other. */
function bolted(c: C, x: number, z: number, front: number, back: number, small = 1): Mesh {
  const [flats, head, end, washer] = bars(c).a("bolt").map((v) => v * small) as number[], ring = (m: Mesh) => k.merge(k.cylinder(flats! * (5 / 8), washer!, { segments: 10 }), k.translate(m, [0, 0, washer!]));
  return k.merge(facing(at(ring(hexTo(flats!, head!)), x, z, 0), front), facingBack(at(ring(k.merge(hexTo(flats!, head!), k.cylinder(flats! * (3 / 10), head! + end! - washer!, { segments: 8 }))), -x, z, 0), back));
}
const four = (w: number, h = w) => SIDES.flatMap((s) => SIDES.map((q) => [(s * w) / 2, (q * h) / 2] as Vec2));

export const components: GroupModule["components"] = {
  C_bus_bars(c) {
    const b = bars(c), [w, t, e] = b.a("section"), half = b.p("bus_half");
    return made("copper", ...b.l("bus").map(([z, d]) => block([-half, half], [d! - w! / 2, d! + w! / 2], [z! - t! / 2, z! + t! / 2], e)));
  },
  C_branches(c) {
    const b = bars(c), [w, t, e] = b.a("section"), bus = b.l("bus"), [back, end, onCt] = b.a("back"), [ph, pt, pb] = b.a("pad"), r = b.p("bend"), [ww, wUp, wLow] = b.a("wrap"), [zl, zu] = power(c).a("sleeve_heights"), [c1, cz, cf] = b.a("cable_bar"), [tw, tt, tLow, hole] = b.a("tab"), [eh, et, ehalf, ed, ez] = b.a("earth"), [cw, ct2, cLow, cd] = b.a("earth_contact"), th = ct(c).a("terminals");
    const metal: Mesh[] = [], bolts: Mesh[] = [], plastic: Mesh[] = [];
    phases(c).forEach((x, i) => {
      const [zb, db] = bus[i] as number[], top = zb! + t!;
      metal.push(copper([[db! - w! / 2, top], [back!, top, r], [back!, zu!, r], [end! + pt! / 2, zu!]], w!, t!, e!, x), copper([[end! + pt! / 2, zl!], [onCt!, zl!, r], [onCt!, b.p("lower_end")]], w!, t!, e!, x));
      for (const z of [zl!, zu!]) { metal.push(block([x - w! / 2, x + w! / 2], [end!, end! + pt!], [z - ph! / 2, z + ph! / 2], e)); for (const [u, v] of four(pb!, ph! * (2 / 3))) bolts.push(facingBack(at(k.merge(k.cylinder(b.a("bolt")[0]! * (5 / 8), b.a("bolt")[3]!, { segments: 10 }), k.translate(hexTo(b.a("bolt")[0]!, b.a("bolt")[1]!), [0, 0, b.a("bolt")[3]!])), -x - u, z + v, 0), end! + pt!)); }
      plastic.push(block([x - w! / 2 - ww!, x + w! / 2 + ww!], [back! - t! / 2 - ww!, back! + t! / 2 + ww!], [wLow!, top - wUp!], e));
      for (const u of SIDES) bolts.push(upright(c, x + (u * w!) / 4, db!, zb! - t! / 2, top + t! / 2));
      // down to the cables
      metal.push(copper([[onCt!, c1!], [onCt!, cz!, r], [cf!, cz!]], w!, t!, e!, x));
      for (const d of b.a("tab_depths")) metal.push(facing(k.translate(plate([[-tw! / 2, cz! - t! / 2], [-tw! / 2, tLow! + tw! / 4], [-tw! / 4, tLow!], [tw! / 4, tLow!], [tw! / 2, tLow! + tw! / 4], [tw! / 2, cz! - t! / 2]], [round(0, hole!, tw! / 6, 12)], tt!, e! / 2), [x, 0, 0]), d + tt! / 2));
      metal.push(block([x - ct2! / 2, x + ct2! / 2], [cd! - cw! / 2, cd! + cw! / 2], [cLow!, zl! - t! / 2], e));
      bolts.push(...[th[0]!, th[1]!].flatMap((z) => [facing(at(k.merge(k.cylinder(b.a("bolt")[0]! * (5 / 8), b.a("bolt")[3]!, { segments: 10 }), k.translate(hexTo(b.a("bolt")[0]!, b.a("bolt")[1]!), [0, 0, b.a("bolt")[3]!])), x, z, 0), onCt! - t! / 2)]));
    });
    const [fw, ft, fl] = b.a("earth_feet"), floor = c.arr("room.sheet")[0]!;
    metal.push(block([-ehalf!, ehalf!], [ed! - et! / 2, ed! + et! / 2], [ez!, ez! + eh!], e! / 2));
    for (const s of SIDES) { const x = s * (ehalf! - eh!); bolts.push(bolted(c, x, ez! + eh! / 2, ed! - et! / 2, ed! + et! / 2 + ft!, 3 / 5), bentAcross([[ed! + et! / 2 + ft! / 2, ez! + eh!], [ed! + et! / 2 + ft! / 2, floor + ft! / 2, ft!], [ed! + et! / 2 + fl!, floor + ft! / 2]], ft!, [x - fw! / 2, x + fw! / 2]), ...[ed! + et! / 2 + (2 * fl!) / 3].map((d) => at(k.merge(k.cylinder(fw! / 4, ft!, { segments: 10 }), k.translate(hexTo(fw! / 3, ft! * (5 / 3)), [0, 0, ft!])), x, d, floor + ft!))); }
    return [made("copper", ...metal), made("bolt_steel", ...bolts), made("resin_wrap", ...plastic)];
  },
  // sleeves closed at the back, each with its contact inside
  C_fixed_contacts(c) {
    const s = sleeve(c), wall = c.arr("room.breaker_room")[1], [ro, ri, long, end] = s.a("outer"), [fw, ft, fr] = s.a("flange"), [rr, rt, rp] = s.a("ribs"), [, , , core, e] = s.a("contact"), t = c.arr("room.sheet")[0];
    const ribs = [1, 2, 3].map((i) => t + ft! + i * rp! * (8 / 7)), outside = ribs.flatMap((d) => shed(ro!, rr!, d, rt!));
    const tube = k.revolve(([[ri! + 2 * e! / 4, 0], [ro! - e! / 2, 0], [ro!, e! / 2], ...outside, [ro!, long! - 2 * e!], [ro! - 2 * e!, long!], [core!, long!], [core!, long! - end!], [ri! - e!, long! - end!], [ri!, long! - end! - e!], [ri!, e! / 2], [ri! + 2 * e! / 4, 0]] as Vec2[]), { segments: 24 });
    const flange = facingBack(plate(rect([-fw! / 2, fw! / 2], [-fw! / 2, fw! / 2], fr!), [round(0, 0, ro!, 30)], ft!, e! / 2), t), places = phases(c).flatMap((x) => power(c).a("sleeve_heights").map((z): Vec3 => [x, wall, z]));
    return made("resin_red", ...places.map((p) => k.translate(k.merge(turnedBack(tube, 0, 0, 0), flange), p)));
  },
  // the silvered studs in them, which the fingers of the breaker close on: a node of their own, so that a cut shows them apart
  C_contact_studs(c) {
    const s = sleeve(c), wall = c.arr("room.breaker_room")[1]!, long = s.a("outer")[2]!, [cr, c0, c1, core, e] = s.a("contact");
    const stud = k.revolve([[0, c0!], [cr! - 2 * e!, c0!], [cr! - e! * (3 / 5), c0! + e! * (3 / 5)], [cr!, c0! + 2 * e!], [cr!, c1! - e!], [cr! - e!, c1!], [core!, c1!], [core!, long], [0, long]], { segments: 24 });
    return made("contact_silver", ...phases(c).flatMap((x) => power(c).a("sleeve_heights").map((z) => k.translate(turnedBack(stud, 0, 0, 0), [x, wall, z]))));
  },
  // three posts under the breaker room carry the cable bars; a plate with three rings lets the bus bars through
  C_insulators(c) {
    const p = post(c), b = bars(c), t = b.a("section")[1]!, [core, ro, half, metal] = p.a("radius"), [d, cap, end] = p.a("place"), top = c.arr("room.breaker_room")[0] - c.arr("room.sheet")[0], z0 = b.a("cable_bar")[1]! + t / 2, n = p.p("rib_count"), a = z0 + end!, h = top - cap! - end! - a;
    const body = k.revolve([[0, 0], [metal! * (8 / 7), 0], ...range(n).flatMap((i): Vec2[] => { const z = (h * (i + 0.5)) / n; return [[core!, z - half! * (9 / 10)], [ro!, z], [core!, z + half! * (9 / 10)]]; }), [metal! * (8 / 7), h], [0, h]], { segments: 20 });
    const red = phases(c).map((x) => at(body, x, d!, a)), steel = phases(c).flatMap((x) => [at(k.cylinder(metal!, end!, { segments: 20 }), x, d!, z0), at(k.cylinder(metal!, end!, { segments: 20 }), x, d!, top - cap! - end!), block([x - core! * (3 / 2), x + core! * (3 / 2)], [d! - core! * (3 / 2), d! + core! * (3 / 2)], [top - cap!, top], cap! / 4)]);
    const [x0, x1, d0, d1, b0, b1, r] = p.a("bushing"), [rl, rh, rw, rout] = p.a("bushing_ring"), bus = b.l("bus"), slot = (z: number, y: number, g: number) => k.obroundOutline(2 * (rl! + g), 2 * (rh! + g), 5).map(([u, v]): Vec2 => [u + y, v + z]);
    const board = across(plate(rect([d0!, d1!], [b0!, b1!], r!), bus.map(([z, y]) => slot(z!, y!, 0)), x1! - x0!, (x1! - x0!) / 6), x0!), rings = bus.map(([z, y]) => k.translate(k.rotate(across(plate(slot(z!, y!, rw!), [slot(z!, y!, 0)], rout!, rout! / 3), 0), [0, 0, 1], 0), [x0! - rout!, 0, 0]));
    const heads = [b0! + r!, (b0! + b1!) / 2 - r! * 7, (b0! + b1!) / 2 + r! * 7, b1! - r!].flatMap((z) => [d0! + r!, d1! - r!].map((y) => k.translate(k.rotate(hexTo(c.arr("frame.bolt")[0], c.arr("frame.bolt")[1]), [0, 1, 0], -Math.PI / 2), [x0!, y, z])));
    return [made("resin_red", ...red, board, ...rings), made("bolt_steel", ...steel, ...heads)];
  },
  C_current_transformers(c) {
    const q = ct(c), [w, h, deep] = q.a("size"), [back, z0] = q.a("place"), [lo, hi, tw, far] = q.a("terminals"), [e, gd, gh, base] = q.a("shape"), [bw, bh, bo, bx] = q.a("small_box"), [pw, pHigh, pz] = q.a("plate"), [lw, lt] = q.a("loop"), front = back! - deep!, face = front + far!, b = bars(c).a("section");
    const one: Mesh = k.merge(facing(at(k.roundedBox(w!, h!, deep! - far! - base!, e!, { segments: 3, bevel: e! * (3 / 5) }), 0, z0! + h! / 2, 0), back! - base!), ...[lo!, hi!].map((z) => facing(at(plate(rect([-tw! * (5 / 7), tw! * (5 / 7)], [-tw! / 2, tw! / 2], e! * (4 / 5)), [rect([-lw! / 2, lw! / 2], [-lt! / 2, lt! / 2])], far!, e! / 4), 0, z, 0), face)),
      ...[-1, 0, 1].map((i) => facing(at(k.extrude(rect([-w! * (4 / 9), w! * (4 / 9)], [-gh! / 6, gh! / 6], gh! / 7, 2), gd! + e! * (3 / 5), { bevelTop: gd! * (3 / 10) }), 0, (lo! + hi!) / 2 + i * gh! * (5 / 8), 0), face + e! * (3 / 5))));
    const { ring, loop } = inner(c), steel = k.merge(facing(at(k.extrude(rect([-w! / 2 + e! / 2, w! / 2 - e! / 2], [-h! / 2 + e! / 2, h! / 2 - e! / 2], e! / 2), base!), 0, z0! + h! / 2, 0), back!));
    const top = z0! + h!, cover = at(k.roundedBox(bw!, bh!, bo!, e! / 3, { bevel: e! / 6 }), 0, back! - bx!, top), screws = SIDES.map((s) => at(hexTo(e! * (7 / 10), e! / 4), 0, back! - bx! + (s * bh!) / 4, top + bo!)), name = facing(at(k.roundedBox(pw!, pHigh!, b[2]! / 2, b[2]!), 0, pz!, 0), face);
    const all = (m: Mesh) => phases(c).map((x) => at(m, x, 0, 0));
    return [made("resin_red", ...all(k.merge(one, cover, hollow(loop(0)), ...ring.map((m) => hollow(m(0)))))), made("galvanised", ...all(k.merge(steel, name, ...screws)))];
  },
  // what is cast into them: the bar the current takes, from terminal to terminal, and two iron rings round it with their windings
  C_transformer_cores(c) {
    const { ring, loop, cores, ends } = inner(c), all = (m: Mesh) => phases(c).map((x) => at(m, x, 0, 0));
    return [made("copper", ...all(k.merge(loop(1), ...ends, ...ring.map((m, i) => k.merge(m(1), hollow(cores[i]!)))))), made("bolt_steel", ...all(k.merge(...cores)))];
  },

  // what stands still of it: the two brackets with the bearings
  C_earthing_switch(c) {
    const q = earthing(c), [r, , d, z] = q.a("shaft"), [x, rb, long, t] = q.a("bearing"), wall = c.arr("room.breaker_room")[1] + c.arr("room.sheet")[0], top = c.arr("room.breaker_room")[0];
    const side: Vec2[] = [[wall, top - t!], [wall + 3 * t!, top - t!], [d! + rb!, z! + rb! * (3 / 5)], [d! + rb!, z! - rb! * (3 / 5)], [d! + rb! * (3 / 5), z! - rb! * (11 / 10)], [d! - rb! * (4 / 5), z! - rb! * (11 / 10)], [wall, z! + rb! / 5]];
    return made("galvanised", ...SIDES.flatMap((s) => [across(plate(side, [round(d!, z!, r! * (4 / 3), 20)], t!), s * x! - t! / 2), across(k.translate(k.tube(rb!, r! + c.p("breaker.play"), long!, { segments: 18 }), [d!, z!, 0]), s * x! - long! / 2), block([s * x! - 5 * t!, s * x! + 5 * t!], [wall, wall + t!], [top - 8 * t!, top - t!], t! / 4)]));
  },
  // the shaft with its three pairs of blades, drawn open; its node stands on the axis
  C_earthing_blades(c) {
    const q = earthing(c), [r, half] = q.a("shaft"), [long, wide, t, gap] = q.a("blade"), [hr, hl] = q.a("hub"), [sr, wire, sx, sl] = q.a("spring"), turns = q.p("spring_turns"), [g0, g1, tooth] = q.a("gear"), apex = q.a("drive")[1]!, teeth = q.p("gear_teeth"), open = q.p("open_at");
    const shape: Vec2[] = [...range(9).map((i): Vec2 => [long! - wide! / 2 + (wide! / 2) * Math.sin((i / 8) * Math.PI), (-wide! / 2) * Math.cos((i / 8) * Math.PI)]), [-hr! * 0.5, wide! / 2], [-hr! * 0.5, -wide! / 2]], pair = k.merge(...SIDES.map((s) => across(k.extrude(shape, t!, { bevel: t! / 6 }), s > 0 ? gap! / 2 : -gap! / 2 - t!)));
    const washers = k.merge(...SIDES.map((s) => k.translate(k.rotate(k.merge(k.cylinder(wide! * (4 / 11), t! * 0.5, { segments: 16, bevel: t! / 5 }), k.translate(hexTo(wide! * (2 / 5), t! * (9 / 10)), [0, 0, t! * 0.5])), [0, 1, 0], (s * Math.PI) / 2), [s * (gap! / 2 + t!), long! - wide! * (3 / 4), 0])));
    const tilt = (m: Mesh) => k.rotate(m, [1, 0, 0], open), at3 = (m: Mesh) => phases(c).map((x) => k.translate(tilt(m), [x, 0, 0]));
    const hub = k.merge(...SIDES.map((s) => spindle(hr!, s > 0 ? [gap! / 2 + t!, hl! / 2 + t!] : [-hl! / 2 - t!, -gap! / 2 - t!], 0, 0, 20, t! / 4))), coil = k.tubePath(range(turns * 12 + 1).map((i): Vec3 => [sx! + (sl! * i) / (turns * 12), sr! * Math.cos((i / 12) * 2 * Math.PI), sr! * Math.sin((i / 12) * 2 * Math.PI)]), wire!, { segments: 6, crease: 80 });
    return [made("bolt_steel", spindle(r!, [-half!, apex - g0!], 0, 0, 20, r! / 8), k.translate(k.rotate(bevelWheel(g0!, g1!, tooth!, teeth, 0), [0, 1, 0], Math.PI / 2), [apex - g0!, 0, 0]), ...at3(washers), ...phases(c).map((x) => k.translate(hub, [x, 0, 0])), coil), made("copper", ...at3(pair)), ];
  },
  // the shaft for the lever, from the strip between the doors back to the wheels
  C_earthing_shaft(c) {
    const q = earthing(c), [r, , , d0, d1, sq] = q.a("drive"), [g0, g1, tooth] = q.a("gear"), apex = q.a("shaft")[2]!, teeth = q.p("gear_teeth");
    return made("bolt_steel", rod(r!, [d0! + 2 * sq!, apex - g0!], 0, 0, 16), block([-sq! / 2, sq! / 2], [d0!, d0! + 2 * sq!], [-sq! / 2, sq! / 2], sq! / 10), k.translate(k.rotate(bevelWheel(g0!, g1!, tooth!, teeth, 0.5), [1, 0, 0], -Math.PI / 2), [0, apex - g0!, 0]), rod(r! * (17 / 10), [(d0! + d1!) * (6 / 13), (d0! + d1!) / 2], 0, 0, 20, r! / 5));
  },
  // the slide over the hole for the lever, with the sign for earth on it
  C_earthing_slide(c) {
    const [w, h, t] = earthing(c).a("slide"), s = t! * (3 / 5), bar = (x: number, z: number) => rect([-x, x], [z - s, z + s]), sign: Vec2[] = [[-s, 11 / 5 * s], [-s, w! * (2 / 5)], [s, w! * (2 / 5)], [s, 11 / 5 * s], [w! * (5 / 9), 11 / 5 * s], [w! * (5 / 9), 0], [-w! * (5 / 9), 0], [-w! * (5 / 9), 11 / 5 * s]];
    return made("bolt_steel", facing(plate(rect([-w!, w!], [-h! / 2, h! / 2], 2 * t!, 4), [sign, bar(w! / 3, -(13 / 5) * s), bar(w! * (2 / 13), -(31 / 5) * s)], t!, t! / 4), 0), block([-w! * (7 / 10), w! * (7 / 10)], [-4 * t!, -t! * (9 / 10)], [h! / 2 - (12 / 5) * t!, h! / 2 - t! * (11 / 10)], t! / 3));
  },

  C_cables(c) {
    const q = cables(c), r = power(c).p("cable_radius"), off = power(c).p("cable_offset"), [z0, z1, rr, taper] = q.a("ends"), [pw, pt, br, top] = q.a("lug"), [sr, sz, sb] = q.a("screen"), core = q.p("core"), [, tt, , hole] = bars(c).a("tab"), [eh, et, , ed, ez] = bars(c).a("earth");
    const grey: Mesh[] = [], red: Mesh[] = [];
    for (const x of phases(c)) for (const [i, d] of power(c).a("cable_depths").entries()) {
      const y = d - off; grey.push(at(k.tube(r - c.p("breaker.play"), core, z0! + taper!, { segments: 18 }), x, y, 0));
      red.push(at(k.revolve([[core, 0], [r + br! / 10, 0], [rr!, taper!], [rr!, z1! - z0! - 2 * taper!], [br! + br! / 6, z1! - z0!], [core, z1! - z0!], [core, 0]], { segments: 18 }), x, y, z0!));
    }
    return [made("cable_grey", ...grey), made("resin_red", ...red)];
  },
  // their copper, from the floor up through the insulation to the lug on its tab; the lugs of the earth leads
  C_cable_cores(c) {
    const q = cables(c), off = power(c).p("cable_offset"), z1 = q.a("ends")[1]!, rr = q.a("ends")[2]!, [pw, pt, br, top] = q.a("lug"), sr = q.a("screen")[0]!, core = q.p("core"), [, tt, , hole] = bars(c).a("tab"), [eh, et, , ed, ez] = bars(c).a("earth"), metal: Mesh[] = [];
    for (const x of phases(c)) for (const [i, d] of power(c).a("cable_depths").entries()) {
      const y = d - off; metal.push(at(k.cylinder(core, z1, { segments: 14 }), x, y, 0));
      metal.push(at(k.cylinder(br!, hole! - z1 - pw! * (5 / 11), { segments: 14, bevel: br! / 6 }), x, y, z1), facing(k.translate(k.extrude(rect([-pw! / 2, pw! / 2], [hole! - pw! * (3 / 4), top!], pw! * (3 / 10)), pt!, { bevel: pt! / 6 }), [x, 0, 0]), d - tt! / 2));
      metal.push(bolted(c, x, hole!, d - tt! / 2 - pt!, d + tt! / 2));
      const side = i ? x + (21 * rr) / 10 : x - (21 * rr) / 10, r = power(c).p("cable_radius"), [, sz, sb] = q.a("screen"), before = y - c.arr("frame.clamp")[1]! - 3 * sr!, low = ez! + eh! * (8 / 5), line: Vec3[] = [[x, y - r - sr! / 2, sz!], [x + (side - x) * (3 / 10), before, sz!], [side, before, sz! - sb!], [side, before, low], [side, ed! + sb!, low], [side, ed! + et! / 2 + 2 * sr!, ez! + eh! * 0.5 + 2 * sr!]];
      metal.push(k.tubePath(bends(line, sb! * (5 / 11), 3), sr!, { segments: 6, crease: 80 }));
      metal.push(facing(at(k.extrude(rect([-2 * sr!, 2 * sr!], [-2 * sr!, 3 * sr!], sr!), sr! * (3 / 5)), side, ez! + eh! * 0.5, 0), ed! + et! / 2 + sr! * (3 / 5)), bolted(c, side, ez! + eh! * 0.5, ed! - et! / 2, ed! + et! / 2 + sr! * (3 / 5), 3 / 5));
    }
    return made("contact_silver", ...metal);
  },
};

/** What lies inside a transformer, drawn once for the hollow in the resin (0) and once for what fills it (1), a hair smaller. */
function inner(c: C) {
  const q = ct(c), [lo, hi, , far] = q.a("terminals"), face = q.a("place")[0]! - q.a("size")[2]! + far!, [bw, bt, depth, r] = q.a("loop"), [ri, ro, high, gap, wind] = q.a("ring"), mid = (lo! + hi!) / 2, h = wind! / 40;
  const loop = (n: number) => across(k.extrude(bent([[face, hi!], [depth!, hi!, r!], [depth!, lo!, r!], [face, lo!]], bt! - 2 * n * h), bw! - 2 * n * h), -bw! / 2 + n * h);
  const places = SIDES.map((s) => mid + (s * (high! + gap!)) / 2), tube = (a: number, b: number, z0: number, z1: number) => at(k.tube(b, a, z1 - z0, { segments: 24 }), 0, depth!, z0);
  return { loop, ends: [lo!, hi!].map((z) => block([h - bw! / 2, bw! / 2 - h], [face - far!, face], [z + h - bt! / 2, z - h + bt! / 2])), ring: places.map((z) => (n: number) => tube(ri! + n * h, ro! - n * h, z - high! / 2 + n * h, z + high! / 2 - n * h)), cores: places.map((z) => tube(ri! + wind!, ro! - wind!, z - high! / 2 + wind!, z + high! / 2 - wind!)) };
}

/** A bolt that stands upright through two bars lying on one another. */
function upright(c: C, x: number, d: number, z0: number, z1: number): Mesh {
  const [flats, head, end, washer] = bars(c).a("bolt"), disc = k.cylinder(flats! * (5 / 8), washer!, { segments: 10 });
  return k.merge(at(k.merge(disc, k.translate(hexTo(flats!, head!), [0, 0, washer!]), k.translate(k.cylinder(flats! * (3 / 10), head! + end!, { segments: 10 }), [0, 0, washer!])), x, d, z1), at(k.merge(disc, k.translate(hexTo(flats!, head!), [0, 0, -head!])), x, d, z0 - washer!));
}
/** A bevel wheel standing on its wide end, for a pair at a right angle: the cone's apex lies at the height of its wide radius. */
function bevelWheel(wide: number, narrow: number, tooth: number, teeth: number, turn: number): Mesh {
  const ring = (r: number, z: number): Vec3[] => range(teeth).flatMap((i) => [[0, -1], [(2 / 9), 0], [0.5, 0], [(5 / 7), -1]].map(([u, v]): Vec3 => { const a = ((i + u! + turn ) / teeth) * 2 * Math.PI, q = r + v! * tooth * (r / wide); return [q * Math.cos(a), q * Math.sin(a), z]; }));
  return k.loft([ring(wide - tooth / 5, 0), ring(narrow, wide - narrow)], { crease: 40 });
}
