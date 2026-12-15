// The breaker on its truck, drawn in [across, depth, height] from its own origin (sheet.ts); sizes: params/breaker.toml.
import type { GroupModule } from "../../../generator/assemble.ts";
import { casing } from "../../../generator/lattice.ts";
import { bends } from "../../../generator/skin.ts";
import { SIDES, across, along, at, bentAcross, bentUp, block, facing, facingBack, hexTo, k, made, mirror, plate, range, reader, rect, rod, round, spindle, turnedBack, type C, type Mesh, type Vec2, type Vec3 } from "./sheet.ts";

const breaker = reader("breaker"), truck = reader("truck"), bar = reader("bar"), drive = reader("drive"), pole = reader("pole"), arm = reader("arm"), plug = reader("plug");
const BACK = Math.PI / 2, phases = (c: C) => c.arr("power.phases") as number[], three = (c: C, m: Mesh) => phases(c).map((x) => at(m, x, 0, 0));
/** An upright turned part on a pole's axis. */
const onAxis = (c: C, profile: Vec2[], n = 32) => at(k.revolve(profile, { segments: n }), 0, pole(c).a("column")[0]!, 0);
const hollowed = (ri: number, ro: number, z0: number, z1: number, e = 0): Vec2[] => [[ri, z0], [ro - e, z0], [ro, z0 + e], [ro, z1 - e], [ro - e, z1], [ri, z1], [ri, z0]];
/** A tapped hexagon head on a face to the front, with its washer. */
const head = (c: C, s = 1) => { const [f, h] = drive(c).a("bolt"); return k.merge(k.cylinder(f! * s * (5 / 8), h! * s * (2 / 9), { segments: 10 }), k.translate(hexTo(f! * s, h! * s), [0, 0, h! * s * (2 / 9)])); };
const coil = (r: number, wire: number, x: number, d: number, z0: number, z1: number, turns: number) => k.tubePath(range(turns * 10 + 1).map((i): Vec3 => [x + r * Math.cos((i / 10) * 2 * Math.PI), d + r * Math.sin((i / 10) * 2 * Math.PI), z0 + ((z1 - z0) * i) / (turns * 10)]), wire, { segments: 5, crease: 80 });

export const components: GroupModule["components"] = {
  C_truck(c) {
    const q = truck(c), [X, h, d0, d1, t] = q.a("frame"), [beam, lip, canal] = q.a("beams"), [nw, n0, n1] = q.a("nut"), [wr, wz, w0, w1, wa] = q.a("wheel"), [cx, c0, c1, z0, z1, ct] = q.a("carrier"), [hole, ow, oh] = q.a("carrier_holes"), [gx, gz, gr, g0, g1] = breaker(c).a("guide_pins"), sr = bar(c).a("screw")[0]!, play = breaker(c).p("play"), [ox, ohx, ohd, op, or] = q.a("floor_holes") as number[], [cp, cw, cm, crr] = q.a("carrier_windows") as number[], [bx, bz] = q.a("carrier_bolts") as number[];
    const yellow: Mesh[] = [], bright: Mesh[] = [];
    // frame: two side beams, a front and a back one, a channel for the screw, sheet below
    for (const s of SIDES) yellow.push(facingU([[X! - t! / 2, lip!], [X! - t! / 2, t! / 2, t!], [X! - beam!, t! / 2]], s, t!, d0! + t!, d1! - t!), facingU([[X! - t! / 2, h! - lip!], [X! - t! / 2, h! - t! / 2, t!], [X! - beam!, h! - t! / 2]], s, t!, d0! + t!, d1! - t!), block([s * X! - (s > 0 ? t! : 0), s * X! + (s > 0 ? 0 : t!)], [d0! + t!, d1! - t!], [lip!, h! - lip!]), block([s * canal! / 2 - (s > 0 ? 0 : t!), s * canal! / 2 + (s > 0 ? t! : 0)], [d0! + t!, c1! - beam!], [t!, h! - t!]));
    yellow.push(facing(plate(rect([-X!, X!], [0, h!]), [round(0, gz!, sr * (6 / 5), 20)], t!, t! / 4), d0! + t!), facing(plate(rect([-X!, X!], [0, h!]), [], t!), d1!), k.translate(plate(rect([-X! + beam!, X! - beam!], [d0! + t!, d1! - t!]), SIDES.flatMap((s) => along(op!, d1! - op!, op!).map((d) => rect([s * ox! - ohx!, s * ox! + ohx!], [d - ohd!, d + ohd!], or!, 2))), t!), [0, 0, 0]));
    bright.push(facing(plate(rect([-nw! / 2, nw! / 2], [gz! - nw! / 2 + t! / 2, gz! + nw! / 2 - t!]), [round(0, gz!, sr + play, 16)], n1! - n0!, t! / 3), n1!));
    for (const s of SIDES) { bright.push(turnedBack(k.revolve([[0, 0], [gr!, 0], [gr!, g1! - g0! - gr! * (3 / 5)], [gr! * 0.5, g1! - g0!], [0, g1! - g0!]], { segments: 14 }), s * gx!, g0!, gz!)); for (const d of q.a("wheel_depths")) bright.push(spindle(wr!, [w0!, w1!].map((x) => s * x).sort((a, b) => a - b), d, wz!, 24, wr! / 5), spindle(wa!, [X!, w1! + t!].map((x) => s * x).sort((a, b) => a - b), d, wz!, 12)); }
    // the carrier under the poles
    const xs = phases(c), d = pole(c).a("column")[0]!, top = plate(rect([-cx!, cx!], [c0!, c1!]), xs.map((x) => round(x, d, hole!, 22)), ct!);
    yellow.push(k.translate(top, [0, 0, z1! - ct!]), facing(plate(rect([-cx!, cx!], [z0!, z1! - ct!]), xs.map((x) => rect([x - ow! / 2, x + ow! / 2], [(z0! + z1!) / 2 - oh!, (z0! + z1!) / 2 + oh!], 2 * ct!, 2)), ct!), c0! + ct!), facing(plate(rect([-cx!, cx!], [z0!, z1! - ct!]), [-(3 / 2), -0.5, 0.5, 3 / 2].map((i) => rect([i * cp! - cw!, i * cp! + cw!], [z0! + cm!, z1! - cm! - ct!], crr!, 2)), ct!, ct! / 4), c1!));
    for (const s of SIDES) yellow.push(across(plate([[c0! + ct!, z0!], [c1! - ct!, z0!], [c1! - ct!, z1! - ct!], [c0! + ct!, z1! - ct!]], [round((c0! + c1!) / 2, (z0! + z1!) / 2, cm!, 18)], ct!), s > 0 ? cx! - ct! : -cx!));
    for (const x of xs) for (const s of SIDES) bright.push(facingBack(at(head(c, 4 / 5), -(x + s * bx!), z0! + bz!, 0), c1!));
    return [made("truck_steel", ...yellow), made("bolt_steel", ...bright)];
  },

  C_front_bar(c) {
    const q = bar(c), [W, h, d0, d1, t] = q.a("size"), [ro, ri, c0, c1] = q.a("collar"), [s0, s1, sz0, sz1] = q.a("handle_slot"), [, k0, k1, kz0, kz1] = q.a("catch"), z = breaker(c).a("guide_pins")[1]!, play = breaker(c).p("play"), X = W! / 2;
    const slots = SIDES.map((s) => rect([s * s0!, s * s1!].sort((a, b) => a - b), [sz0!, sz1!], (sz1! - sz0!) / 2, 5));
    const body = [facing(plate(rect([-X, X], [0, h!]), [round(0, z, ri!, 18), ...slots], t!, t! / 4), d0! + t!), block([-X, X], [d0! + t!, d1!], [0, t!]), block([-X, X], [d0! + t!, d1!], [h! - t!, h!], t! / 5), facing(plate(rect([-X, X], [t!, h! - t!]), [round(0, z, ri!, 18)], t!), d1!), ...SIDES.map((s) => across(plate(rect([d0! + t!, d1! - t!], [t!, h! - t!]), [rect([k0! - play, k1! + play], [kz0! - play, kz1! + play])], t!), s > 0 ? X - t! : -X))];
    const collar = turnedBack(k.revolve([[ri!, 0], [ro! * (9 / 10), 0], [ro!, ro! / 10], [ro!, c1! - c0!], [ri!, c1! - c0!], [ri!, 0]], { segments: 24 }), 0, c0!, z);
    return made("truck_steel", ...body, collar);
  },
  C_left_handle: (c) => latch(c, -1),
  C_right_handle: (c) => latch(c, 1),
  // the screw the crank turns: it stays with the bar and runs in the nut of the truck; its node stands on its axis
  C_screw(c) {
    const [crest, root, end, sq, d0, d1] = bar(c).a("screw"), lead = breaker(c).p("screw_lead"), n = Math.floor((end! - d1! - lead) / lead), thread = range(n).flatMap((i): Vec2[] => { const d = d1! + lead * (i + 0.5); return [[root!, d], [crest!, d + lead / 4], [crest!, d + lead * 0.5], [root!, d + lead * (3 / 4)]]; });
    return made("bolt_steel", turnedBack(k.revolve([[0, d0! + 2 * sq!], [crest! * (15 / 16), d0! + 2 * sq!], [crest! * (15 / 16), d1!], ...thread, [root!, end! - root! / 2], [root! * (3 / 5), end!], [0, end!]], { segments: 10 }), 0, 0, 0), block([-sq! / 2, sq! / 2], [d0!, d0! + 2 * sq!], [-sq! / 2, sq! / 2], sq! / 9));
  },

  C_spring_drive(c) {
    const q = drive(c), [X, z0, z1, d0, d1, t] = q.a("box"), [bd, b0, b1] = q.a("box_back"), [cx, cz0, cz1, cd, cr, ct] = q.a("cover"), [p0, p1, pz0, pz1, pt] = q.a("panel"), [sx, s0, s1, sd, st, sf, sl] = q.a("shield"), slot = q.a("lever_slot"), [lw, lh, ld] = q.a("lever"), bs = q.l("buttons"), [bz0, bz1, bo, bc] = q.a("button_shape"), [g0, g1, n0, n1, deep] = q.a("signs"), pl = q.a("plate"), [, , edge] = q.a("bolt"), [mh, ms, mv, mw, dg, dp, dw] = q.a("marks") as number[], thin = t! / 4, play = breaker(c).p("play");
    const light: Mesh[] = [], grey: Mesh[] = [], dark: Mesh[] = [], bolts: Mesh[] = [], zinc: Mesh[] = [];
    // box: sides, back with openings for the levers, top, bottom, front frame
    const side: Vec2[] = [[d0! + t!, z0!], [bd!, z0!], [bd!, b0!], [d1!, b1!], [d1!, z1! - t!], [d0! + t!, z1! - t!]], xs = phases(c), [, , , , , ] = [0], openW = truck(c).a("carrier_holes")[1]!, oz = [truck(c).a("carrier")[3]!, truck(c).a("carrier")[4]!];
    for (const s of SIDES) light.push(across(plate(side, [], t!), s > 0 ? X! - t! : -X!));
    light.push(block([-X! + t!, X! - t!], [d0! + t!, d1!], [z1! - t!, z1!], t! / 4), block([-X! + t!, X! - t!], [d0! + t!, bd! - t!], [z0!, z0! + t!]), facing(plate(rect([-X! + t!, X! - t!], [z0! + t!, b0!]), xs.map((x) => rect([x - openW / 2, x + openW / 2], [(oz[0]! + oz[1]!) / 2 - truck(c).a("carrier_holes")[2]!, (oz[0]! + oz[1]!) / 2 + truck(c).a("carrier_holes")[2]!], 4 * t!, 3)), t!), bd!), bentAcross([[bd! - t! / 2, b0!], [d1! - t! / 2, b1!], [d1! - t! / 2, z1! - t!]], t!, [-X! + t!, X! - t!]));
    light.push(facing(plate(rect([-X!, X!], [z0!, z1!]), [rect([-cx! + 4 * cr!, cx! - 4 * cr!], [cz0! + cr!, cz1! - 2 * cr!], cr!)], t!, t! / 4), d0! + t!));
    for (const x of SIDES) for (const z of [z0! + edge! * (7 / 10), z1! - edge!]) bolts.push(facing(at(head(c), x * (X! - edge!), z, 0), d0!));
    // cover: a moulded tray with the slot, the signs and the counter let in
    const windows = [rect([slot[0]!, slot[1]!], [slot[2]!, slot[3]!], 2 * t!, 3), ...bs.map((b) => rect([b[0]!, b[1]!], [g0!, g1!], t!, 2)), rect([bs[1]![0]!, bs[1]![1]!], [n0!, n1!], t!, 2)];
    light.push(facing(plate(rect([-cx!, cx!], [cz0!, cz1!], cr!, 4), windows, ct!, ct! * (5 / 11)), cd! + ct!), facing(plate(rect([-cx!, cx!], [cz0!, cz1!], cr!, 4), [rect([-cx! + ct!, cx! - ct!], [cz0! + ct!, cz1! - ct!], cr! - ct! / 2, 4)], d0! - cd! - ct!), d0!));
    grey.push(facing(plate(rect([p0!, p1!], [pz0!, pz1!], cr! / 2, 4), windows.map((w) => w), pt!, pt! / 3), cd!));
    for (const x of SIDES) for (const z of [cz0! + edge! * (4 / 5), cz1! - edge! * (4 / 5)]) bolts.push(facing(at(head(c, 4 / 5), x * (cx! - edge! * (4 / 5)), z, 0), cd!));
    // winding lever in its slot
    dark.push(block([slot[0]! - t!, slot[1]! + t!], [cd! + ct!, cd! + ct! + t!], [slot[2]! - t!, slot[3]! + t!]), block([(slot[0]! + slot[1]! - lw!) / 2, (slot[0]! + slot[1]! + lw!) / 2], [ld!, cd! + ct!], [slot[2]! + lw! / 3, slot[2]! + lw! / 3 + lh!], 4 * t! / 2), ...range(6).map((i) => block([(slot[0]! + slot[1]! - lw!) / 2 - t! / 2, (slot[0]! + slot[1]! + lw!) / 2 + t! / 2], [ld! - t! / 2, ld! + 2 * t!], [slot[3]! - 8 * t! - i * 5 * t!, slot[3]! - 6 * t! - i * 5 * t!], t! / 2)));
    // buttons in their collars; signs behind their windows
    const button = (b: number[]) => facing(at(k.roundedBox(b[1]! - b[0]! - t!, bz1! - bz0! - t!, bo!, 3 * t!, { bevel: t! }), (b[0]! + b[1]!) / 2, (bz0! + bz1!) / 2, 0), cd! - pt!), collar = (b: number[]) => facing(plate(rect([b[0]! - bc!, b[1]! + bc!], [bz0! - bc!, bz1! + bc!], 2 * bc!, 4), [rect([b[0]!, b[1]!], [bz0!, bz1!], 3 * t!, 4)], bo! * (7 / 10), t! / 2), cd! - pt!);
    dark.push(...bs.map(collar));
    const tag = (x: number[], z: number[]) => block([x[0]! - t!, x[1]! + t!], [cd! + deep! + t!, cd! + deep! + 2 * t!], [z[0]! - t!, z[1]! + t!]), f = cd! + deep! + t!, mid = (b: number[]) => (b[0]! + b[1]!) / 2, gz = (g0! + g1!) / 2, zig: Vec2[] = range(8).map((i): Vec2 => [mid(bs[1]!) - mh! + i * ms!, gz + (i % 2 ? mv! : -mv!)]);
    const wound = k.merge(...zig.slice(1).map((v, i) => { const u = zig[i]!, l = Math.hypot(v[0] - u[0], v[1] - u[1]); return facing(k.translate(k.rotate(k.box(l + mw!, mw!, thin), [0, 0, 1], Math.atan2(v[1] - u[1], v[0] - u[0])), [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, 0]), f); })), digits = range(5).map((i) => block([bs[1]![0]! + dg! + i * dp!, bs[1]![0]! + dg! + dw! + i * dp!], [f - t! / 2, f], [(n0! + n1!) / 2 - dp!, (n0! + n1!) / 2 + dp!]));
    dark.push(wound, tag(bs[1]!, [n0!, n1!]));
    // shield: a plate over the box, two strips beside it, edges folded to the front, stiffened at the top
    zinc.push(facing(plate([[-sx!, sl!], [-X!, sl!], [-X!, s0!], [X!, s0!], [X!, sl!], [sx!, sl!], [sx!, s1!], [-sx!, s1!]], [], st!), sd! + st!), ...SIDES.map((s) => bentUp(mirror([[sx! - st! / 2, sd!], [sx! - st! / 2, sf! + st! / 2, st!], [sx! - 6 * st!, sf! + st! / 2]], s), st!, [sl!, s1!])), bentAcross([[sd!, s1! - st! / 2], [sf! + st! / 2, s1! - st! / 2, st!], [sf! + st! / 2, s1! - 6 * st!]], st!, [-sx! + 7 * st!, sx! - 7 * st!]));
    for (const s of SIDES) for (const z of [s0! + edge!, s1! - 2 * edge!]) bolts.push(facing(at(head(c, 4 / 5), s * (sx! - (8 / 5) * edge!), z, 0), sd!));
    // inside: the spiral spring in its drum, the motor with its gear, blocks of contacts, releases, the spring that opens
    const [dr, dx0, dx1, dd, dz] = q.a("spring_drum"), [mr, mx0, mx1, md, mz] = q.a("motor"), steel: Mesh[] = [], black: Mesh[] = [];
    const turned = (profile: Vec2[], x: number, d: number, z: number, n = 32) => k.translate(k.rotate(k.revolve(profile, { segments: n }), [0, 1, 0], Math.PI / 2), [x, d, z]);
    steel.push(turned(hollowed(dr! * (15 / 16), dr!, 0, dx1! - dx0!), dx0!, dd!, dz!), turned([[0, 0], [dr! * (15 / 16), 0], [dr! * (15 / 16), 2 * t!], [0, 2 * t!]], dx1! - 2 * t!, dd!, dz!), turned([[0, 0], [dr! / 7, 0], [dr! / 7, dx1! - dx0! + 8 * t!], [0, dx1! - dx0! + 8 * t!]], dx0! - 8 * t!, dd!, dz!, 18));
    // the spiral spring of the drive, wound: a thin band of spring steel in eight turns close round the arbour, its outer end hooked to the drum
    const turns = 8, per = 16, wind = range(turns * per + 1).map((i): Vec2 => { const a = (i / per) * 2 * Math.PI, r = dr! * (1 / 4 + (16 * i) / (25 * turns * per)); return [r * Math.cos(a), r * Math.sin(a)]; }), band = wind.map(([x, y]): Vec2 => { const r = Math.hypot(x, y); return [x * (1 + dr! / (36 * r)), y * (1 + dr! / (36 * r))]; });
    black.push(k.translate(k.rotate(k.extrude([...wind, ...band.reverse()], (dx1! - dx0!) * (3 / 4)), [0, 1, 0], Math.PI / 2), [dx0! + 2 * t!, dd!, dz!]));
    const gear = (r: number, n: number): Vec2[] => range(n * 2).map((i) => { const a = (i / (2 * n)) * 2 * Math.PI, q = i % 2 ? r : r * (13 / 14); return [q * Math.cos(a), q * Math.sin(a)]; });
    steel.push(k.translate(k.rotate(k.extrude(gear(dr! , 30), 5 * t!, { crease: 20 }), [0, 1, 0], Math.PI / 2), [dx1! + 3 * t!, dd!, dz!]), k.translate(k.rotate(k.extrude(gear(mr! * (5 / 8), 12), 5 * t!, { crease: 20 }), [0, 1, 0], Math.PI / 2), [dx1! + 3 * t!, md!, mz!]));
    black.push(turned([[0, 0], [mr! * (4 / 5), 0], [mr!, mr! / 5], [mr!, mx1! - mx0! - mr! * (3 / 10)], [mr! * (7 / 10), mx1! - mx0!], [0, mx1! - mx0!]], mx0!, md!, mz!, 26), ...q.l("blocks").flatMap((b, i) => i > 1 ? [block([b[0]!, b[1]!], [b[2]!, b[3]!], [b[4]!, b[5]!], 2 * t!)] : []));
    const [or, ow, ox, od, oz0, oz1] = q.a("opening_spring"); black.push(coil(or!, ow!, ox!, od!, oz0!, oz1!, q.p("spring_turns"))); steel.push(...[oz0! - 4 * t!, oz1!].map((z) => block([ox! - or! * (6 / 5), ox! + or! * (6 / 5)], [od! - or! * (6 / 5), od! + or! * (6 / 5)], [z, z + 4 * t!], t!)));
    const creamy: Mesh[] = []; for (const b of q.l("blocks").slice(0, 2)) { const n = 7; for (const i of range(n)) creamy.push(block([b[0]! + ((b[1]! - b[0]!) * i) / n + t! / 5, b[0]! + ((b[1]! - b[0]!) * (i + 1)) / n - t! / 5], [b[2]!, b[3]!], [b[4]!, b[5]!])); steel.push(...range(7).flatMap((i) => [b[4]! + 5 * t!, b[5]! - 5 * t!].map((z) => facing(at(k.cylinder((7 / 5) * t!, t!, { segments: 8 }), b[0]! + ((b[1]! - b[0]!) * (i + 0.5)) / n, z, 0), b[2]!)))); }
    // bearings of the shaft at both sides
    const [shr, , shd, shz] = q.a("shaft"); for (const s of SIDES) steel.push(across(plate(rect([shd! - 3 * shr!, shd! + 3 * shr!], [shz! - 3 * shr!, shz! + 3 * shr!], shr!), [round(shd!, shz!, shr! + play, 18)], 2 * t!), s > 0 ? X! - 3 * t! : -X! + t!));
    return [made("paint_mech", ...light), made("plastic_dark", ...dark, ...black), made("bolt_steel", ...bolts, ...steel), made("shield_steel", ...zinc, ...grey), made("button_red", button(bs[0]!)), made("button_green", button(bs[1]!)), made("sign_white", facing(k.extrude(rect([pl[0]!, pl[1]!], [pl[2]!, pl[3]!], t!, 2), pl[4]!), cd!), tag(bs[1]!, [g0!, g1!]), ...creamy, ...digits)];
  },
  // the sign for open and closed behind its window: it goes with the contacts
  C_state_sign(c) {
    const q = drive(c), t = q.a("box")[5]!, b = q.l("buttons")[0]!, [g0, g1] = q.a("signs"), h = g1! - g0!, x = (b[0]! + b[1]!) / 2, f = 0;
    const ring = facing(k.translate(plate(k.circleOutline(h * (4 / 11), 20), [k.circleOutline(h / 4, 20)], t / 4), [0, 0, 0]), f), stroke = facing(at(k.box(t, h * (7 / 10), t / 4), 0, -h, 0), f);
    return [made("sign_white", block([-(b[1]! - b[0]!) / 2 - t, (b[1]! - b[0]!) / 2 + t], [0, t / 2], [-(3 / 2) * h - t / 2, h / 2 + t / 2])), made("plastic_dark", ring, stroke)];
  },
  // the shaft with a lever for each pole; its node stands on its axis
  C_drive_shaft(c) {
    const [r, half, d, z] = drive(c).a("shaft"), [ld, lz, w, t, rr] = drive(c).a("shaft_lever"), dd = ld! - d!, dz = lz! - z!, a = Math.atan2(dz, dd), n: Vec2 = [-Math.sin(a), Math.cos(a)];
    const o: Vec2[] = [[n[0] * w! * (4 / 5) - Math.cos(a) * w! * 0.5, n[1] * w! * (4 / 5) - Math.sin(a) * w! * 0.5], [-n[0] * w! * (4 / 5) - Math.cos(a) * w! * 0.5, -n[1] * w! * (4 / 5) - Math.sin(a) * w! * 0.5], [dd * (3 / 4) - n[0] * rr!, dz - rr! * (3 / 10)], [dd + rr! * (7 / 10), dz - rr! * (3 / 5)], [dd + rr! * (7 / 10), dz + rr! * (3 / 5)], [dd * (3 / 4) + n[0] * rr!, dz + rr! * (3 / 5)]];
    const lever = k.merge(...SIDES.map((s) => across(k.extrude(o, t! * (3 / 5), { bevel: t! / 10 }), s * t! - t! * (3 / 10))), spindle(rr! * (3 / 4), [-t! * (9 / 14), t! * (9 / 14)], dd, dz, 18));
    return made("truck_steel", ...phases(c).map((x) => at(lever, x, 0, 0)), spindle(r!, [-half!, half!], 0, 0, 22, r! / 8));
  },

  // the resin columns with their hollow necks
  C_pole(c) {
    const q = pole(c), [d, R, z0, z1, ri, hi] = q.a("column"), [fr, fh, fe] = q.a("foot"), [rr, rt, rp, rz] = q.a("foot_ribs"), [nr, nd, cr, ct, core] = q.a("neck"), zs = q.a("arm_heights"), w = core! * (8 / 7), half = Math.asin(w / ri!), play = breaker(c).p("play");
    const ribs = [0, 1, 2, 3].flatMap((i): Vec2[] => { const z = rz! + i * rp!; return [[R!, z - rt!], [rr!, z], [R!, z + rt!]]; });
    const shell = casing(36, 1, [[ri!, z0!], [ri!, hi!]], [[fr! - fe!, z0!], [fr!, z0! + fe!], [fr!, z0! + fh! - fe!], [fr! - fe!, z0! + fh!], [R!, z0! + fh! + fe! / 2], ...ribs, [R!, hi!]], zs.map((z) => [BACK, half, z - w, z + w]));
    const dome = k.revolve([[0, hi!], [R!, hi!], [R!, hi! + (z1! - hi!) * (2 / 5)], [R! * (6 / 7), hi! + (z1! - hi!) * (3 / 4)], [R! * (2 / 3), hi! + (z1! - hi!) * (13 / 14)], [R! * (2 / 5), z1!], [0, z1!]], { segments: 36 });
    const neck = zs.map((z) => turnedBack(k.revolve([[core! + play, ri!], [nr!, ri!], [nr!, nd! - d! - ct! * (8 / 5)], [cr!, nd! - d! - ct!], [cr!, nd! - d! - fe! / 2], [cr! - fe! / 2, nd! - d!], [core! + play, nd! - d!], [core! + play, ri!]], { segments: 24 }), 0, 0, z));
    return made("resin_red", ...three(c, at(k.merge(shell, dome, ...neck), 0, d!, 0)));
  },
  C_vacuum_bottle(c) {
    const q = pole(c), [ro, ri, z0, z1, e] = q.a("bottle"), [sr, st, s0, s1] = q.a("shield"), [b1, b0, bz0, bz1] = q.a("bellows"), n = q.p("bellows_folds"), stem = q.a("discs")[2]! + breaker(c).p("play");
    const outer = range(n * 2 + 1).map((i): Vec2 => [i % 2 ? b1! : b0! + st!, bz0! + ((bz1! - bz0!) * i) / (2 * n)]), inner = outer.map(([r, z]): Vec2 => [r - st!, z]).reverse();
    return [made("ceramic", ...three(c, onAxis(c, hollowed(ri!, ro!, z0! + e!, z1! - e!), 28))), made("bolt_steel", ...three(c, onAxis(c, hollowed(stem, ro!, z0!, z0! + e!, e! / 4), 28)), ...three(c, onAxis(c, hollowed(stem, ro!, z1! - e!, z1!, e! / 4), 28)), ...three(c, onAxis(c, [...outer, ...inner, outer[0]!], 18)), ...three(c, onAxis(c, hollowed(sr! - st!, sr!, s0!, s1!), 24)))];
  },
  // what carries the current through the pole and stands still: the fixed disc with its way to the upper arm, the band and the way to the lower one
  C_fixed_disc(c) {
    const q = pole(c), [d, , , , ri] = q.a("column"), [r, t, stem, z] = q.a("discs"), [tr, tz] = q.a("terminal"), z1 = q.a("bottle")[3]!, [, nd, , , core] = q.a("neck"), [lo, hi] = q.a("arm_heights"), [br, bh, bz, bw, bt] = q.a("band");
    const top = onAxis(c, [[0, z!], [r! - t! / 4, z!], [r!, z! + t! / 4], [r!, z! + t!], [stem!, z! + t!], [stem!, z1! + t! / 12], [tr!, z1! + t! / 12], [tr!, tz!], [0, tz!]], 24), low = rod(core!, [d! + ri! * (5 / 8), nd!], 0, lo!, 22);
    const layers = [0, 1, 2].map((i) => bentAcross([[d! + br! * (3 / 4), bz! - bh! / 2 - i * bt! * (7 / 5) + bt! * (7 / 5)], [d! + ri! * (5 / 7), bz! - bh! / 2 - i * bt! * (7 / 5) + bt! * (7 / 5), 4 * bt!], [d! + ri! * (6 / 7) - i * bt! * 0.5, lo! + core! / 5]], bt!, [-bw! / 2 * (3 / 5), bw! / 2 * (3 / 5)]));
    return made("copper", ...three(c, k.merge(top, rod(core!, [d! + tr! * (3 / 5), nd!], 0, hi!, 22), low, onAxis(c, hollowed(stem! + breaker(c).p("play"), br!, bz! - bh!, bz!, t! / 8), 24), ...layers)));
  },
  // what moves 10 mm: disc, stem, insulating rod
  C_moving_contacts(c) {
    const q = pole(c), [r, t, stem, zf] = q.a("discs"), gap = q.p("gap"), [pr, p0, p1, sr] = q.a("push_rod"), [, lz, , , rr] = drive(c).a("shaft_lever"), top = zf! - gap;
    return [made("copper", ...three(c, onAxis(c, [[0, p1! - t! / 2], [stem!, p1! - t! / 2], [stem!, top - t!], [r!, top - t!], [r!, top - t! / 4], [r! - t! / 4, top], [0, top]], 24))), made("insulation", ...three(c, onAxis(c, [[0, p0!], [pr! * (4 / 5), p0!], [pr!, p0! + pr! / 5], [pr!, p1! - pr! / 5 - t! / 2], [pr! * (4 / 5), p1! - t! / 2], [0, p1! - t! / 2]], 24))), made("bolt_steel", ...three(c, onAxis(c, [[0, lz! + rr! * (7 / 9)], [sr!, lz! + rr! * (7 / 9)], [sr!, p0!], [0, p0!]], 18)))];
  },

  // six arms: copper with its head and the ring of sprung fingers
  C_contact_arm(c) {
    const q = arm(c), [r, d0, d1, hr, d2] = q.a("copper"), [f0, f1, a, b, w, hollowR] = q.a("finger"), n = q.p("finger_count"), [sr, wire, s0, s1] = q.a("springs"), places = phases(c).flatMap((x) => pole(c).a("arm_heights").map((z): Vec3 => [x, 0, z])), all = (m: Mesh) => places.map((p) => k.translate(m, p));
    const body = turnedBack(k.revolve([[0, d0!], [r!, d0!], [r!, d1!], [hr! * (15 / 16), d1!], [hr!, d1! + hr! / 16], [hr!, d2! - hr! / 16], [hr! * (15 / 16), d2!], [hr! * (2 / 5), d2!], [hr! * (4 / 11), d2! - hr! / 10], [0, d2! - hr! / 10]], { segments: 24 }), 0, 0, 0);
    const L = b! - a!, o: Vec2[] = [[f0!, a! + L / 30], [f0!, d2! - L / 50], [hollowR!, d2! + (1 / 13) * L], [hollowR!, b! - (5 / 16) * L], [f0!, b! - L / 5], [f0!, b! - L / 13], [f0! + L / 16, b!], [f1! - L / 10, b!], [f1!, b! - L / 10], [f1!, a! + L / 14], [f1! - L / 14, a!]];
    // a finger is drawn in [radius, depth] and pushed to its width round the axis
    const finger = k.translate(k.rotate(k.extrude(o, w!), [1, 0, 0], Math.PI / 2), [0, w! / 2, 0]), ring = k.merge(...range(n).map((i) => k.rotate(finger, [0, 0, 1], (i / n) * 2 * Math.PI)));
    const hoop = (d: number) => k.revolve([...k.circleOutline(wire!, 4).map(([u, v]): Vec2 => [sr! + u, d + v]), [sr! + wire!, d]], { segments: 22, crease: 80 });
    return [made("copper", ...all(body)), made("contact_silver", ...all(turnedBack(k.merge(ring, hoop(s0!), hoop(s1!)), 0, 0, 0)))];
  },
  C_arm_sleeve(c) {
    const q = arm(c), [r, d0] = q.a("copper"), [R, d1, cr, ct] = q.a("sleeve"), n = ct! / 4, play = breaker(c).p("play"), places = phases(c).flatMap((x) => pole(c).a("arm_heights").map((z): Vec3 => [x, 0, z]));
    const m = turnedBack(k.revolve([[r! + play, d0!], [cr! - n, d0!], [cr!, d0! + n], [cr!, d0! + ct! - n], [cr! - n, d0! + ct!], [R!, d0! + ct! * (7 / 5)], [R!, d1! - ct! * (13 / 10)], [cr! - n, d1! - ct! * (9 / 10)], [cr!, d1! - ct! * (3 / 5)], [cr!, d1! - n], [cr! - n, d1!], [r! + play, d1!], [r! + play, d0!]], { segments: 24 }), 0, 0, 0);
    return made("resin_red", ...places.map((p) => k.translate(m, p)));
  },

  C_control_plug(c) {
    const q = plug(c), [x0, x1, d0, d1, z0, z1, r] = q.a("body"), [ho, hi, pitch, hd, hz, hx, hs] = q.a("hose"), top = drive(c).a("box")[2]!, zm = (z0! + z1!) / 2, dm = (d0! + d1!) / 2;
    const body = [facing(at(k.roundedBox(x1! - x0!, (z1! - z0!) * (5 / 8), d1! - d0!, r!, { bevel: r! / 3 }), (x0! + x1!) / 2, zm + (z1! - z0!) * (3 / 16), 0), d1!), facing(at(k.roundedBox((x1! - x0!) * (6 / 7), (z1! - z0!) * (5 / 12), (d1! - d0!) * (4 / 5), r! / 2, { bevel: r! / 4 }), (x0! + x1!) / 2, z0! + (z1! - z0!) * (3 / 14), 0), d1!), facing(at(k.cylinder((z1! - z0!) * (4 / 11), r! * (4 / 5), { segments: 20, bevel: r! / 4 }), x1! - (z1! - z0!) * (3 / 4), zm, 0), d0!), facing(at(k.cylinder((z1! - z0!) / 10, r!, { segments: 12 }), x1! - (z1! - z0!) * (3 / 4), zm, 0), d0! - r! * (3 / 5))];
    const gland = [spindle(ho! * (5 / 4), [x0! - (11 / 5) * r!, x0! + r!], hd!, zm, 20, r! / 3), at(k.cylinder(ho! * (13 / 10), hz! - top - ho! * (3 / 5), { segments: 20, bevel: r! / 4 }), hs!, hd!, top), k.translate(k.sphere(ho! * (13 / 10), { segments: 18 }), [hs!, hd!, hz!])];
    const line = bends([[hs!, hd!, hz!], [hx!, hd!, hz!], [hx!, hd!, zm], [x0! - r!, hd!, zm]], (zm - hz!) / 2, 14), path: Vec3[] = [], rad: number[] = [];
    let left = 0; for (let i = 0; i + 1 < line.length; i++) { const a = line[i]!, b = line[i + 1]!, l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); let s = left; for (; s < l; s += pitch! / 2) { const u = s / l; path.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]); rad.push(path.length % 2 ? ho! : hi!); } left = s - l; }
    return [made("plastic_grey", ...body), made("rubber", ...gland, k.tubePath(path, rad, { segments: 8, crease: 80 }))];
  },
};

/** A handle on its slide, whose other end is the catch; the slide runs inside the front bar. */
function latch(c: C, s: 1 | -1): ReturnType<typeof made> {
  const q = bar(c), [W, , d0, , t] = q.a("size"), [h0, h1, hz, hd, hr] = q.a("handles"), [co, k0, k1, kz0, kz1] = q.a("catch"), X = W! / 2, foot = d0! + 3 * t!, off = (a: number, b: number) => [s * a, s * b].sort((u, v) => u - v);
  const grip = k.tubePath(bends([[s * h0!, foot, hz!], [s * h0!, hd! + hr!, hz!], [s * h1!, hd! + hr!, hz!], [s * h1!, foot, hz!]], 2 * hr!, 5), hr!, { segments: 12, crease: 80 });
  return made("bolt_steel", grip, block(off(h0! - (3 / 2) * hr!, h1! + (3 / 2) * hr!), [foot - t!, foot + t!], [hz! - hr!, hz! + hr!], t! / 4), block(off(h1!, X + co!), [k0!, k1!], [kz0!, kz1!], t! / 2));
}

/** Bent sheet along the depth: its line in [across, height], on one side of the middle. */
function facingU(line: [number, number, number?][], s: number, t: number, d0: number, d1: number): Mesh {
  const m = bentUp(mirror(line, s), t, [0, d1 - d0]);   // drawn in [across, height], pushed up; laid down so that up runs to the front
  return k.translate(k.rotate(m, [1, 0, 0], Math.PI / 2), [0, d1, 0]);
}
