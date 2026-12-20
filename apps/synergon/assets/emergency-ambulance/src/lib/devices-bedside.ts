// What stands on the worktop beside the patient and looks at the aisle: monitor and defibrillator, suction unit.
// x runs along the worktop, y to the wall, z = 0 is the worktop. "The case" is the device without what hangs on it.
import type { Ctx } from "../../../../generator/assemble.ts";
import { box, cylinder, extrude, merge, place, rotate, type Mesh, type Part } from "../../../../generator/kit.ts";
import { bends } from "../../../../generator/lattice.ts";
import type { Vec2, Vec3 } from "../../../../generator/math.ts";
import { softBox, softRect } from "../../../../generator/panels.ts";
import { rounded, type Corner } from "../../../../generator/skin.ts";
import { across, band, face, flow, gauge, hose, key, keys, knob, oval, plate, range, screen, sizes, strand, surround, turned, vec } from "./devices-parts.ts";

const feet = ([x, y, r, h, n]: number[], at: number, yc: number) => merge([-x!, x!].flatMap((dx) => [-y!, y!].map((dy) => place(cylinder(r!, h!, { segments: n }), [at + dx, yc + dy, 0]))));
/** What holds a device in the vehicle: a plate that hooks on the two fixing rails of the wall, and a tray with a lip.
 *  The rails are the saloon's; the plate's front and the tray are the device's own. Frame: the device's place. */
function bracket(c: Ctx, thing: string, spot: string): Mesh {
  const { a } = sizes(c, "bracket"), [w, z0, z1, r, t] = a("plate"), [x, tray, front, y] = c.arr(`${thing}.bracket`) as number[], [tt, lip] = a("tray"), [hx, hw, hh] = a("hooks"), [, py, pz] = c.arr(`layout.${spot}`) as number[], [low, high, , deep] = c.arr("cabinets.rails") as number[];
  const on = face(y! + t!, 0), end = (c.arr("cabinets.wall") as number[])[0]! - deep! - py!, hooks = [low!, high!].flatMap((z) => [-hx!, hx!].map((dx) => place(box(hw!, end - y! - t! / 2, hh!), [dx, (end + y! + t! / 2) / 2, z - pz! - hh! / 2])));
  const sheet = across([[front!, 0], [y! + t!, 0], [y! + t!, tt!], [front! + tt!, tt!], [front! + tt!, lip!], [front!, lip!]], -tray!, tray!, tt! / 5);
  return place(merge(plate(on, [-w! / 2, z0!, w! / 2, z1!, r!, t!]), hooks, sheet), [x!, 0, 0]);
}
/** A handle over a case: up, across, down, in the plane of x and z. */
const arch = ([y, z0, z1, half, bend]: number[], x: number, section: Vec2[]) => strand(bends([[x - half!, y!, z0!], [x - half!, y!, z1!], [x + half!, y!, z1!], [x + half!, y!, z0!]], bend!, 6), section, [0, 1, 0]);

export function monitor(c: Ctx): Part[] {
  const { n, a, l } = sizes(c, "monitor"), k = c.kit, half = a("size")[0]! / 2, side = l("side") as Corner[], outline = rounded(side);
  const lean = Math.atan2(side[3]![0] - side[0]![0], side[3]![1] - side[0]![1]), on = face(side[0]![0], side[0]![1], lean), move = (m: Mesh) => place(m, vec(a("shift")));
  const guard = [-1, 1].map((s) => band(outline, l("guard"), (p, q, d) => [s * (half - d), p, q]));
  const [sa, sb, sw, sh, st, t] = a("screen"), front = a("front"), d = front[5]!, [kr] = a("knob"), [ka, kb] = a("knob_at");
  const grip = arch(a("handle"), 0, oval(a("grip")[0]!, a("grip")[1]!)), seam = band(outline.map(([p, q]): Vec2 => [q, p]), l("seam"), (q, p, e) => [e, p, q]);
  // what hangs on its left end: the pouch, and the cables that run from their sockets into it
  const [pw, pd, ph, pr, py, pz] = a("pouch"), px = -half - pw! / 2, [fl, ft] = a("flap"), pouch = place(softBox(pw!, pd!, ph!, pr!, 2), [px, py!, pz!]), flap = place(softBox(pw! + 2 * ft!, pd! + 2 * ft!, fl!, pr!, 2), [px, py!, pz! + ph! + ft! - fl!]);
  const [cy, cr, plugR, plugL, over, apart] = a("cables"), top = pz! + ph! + over!, plugs: Mesh[] = [], leads: Mesh[] = [];
  a("sockets").forEach((z, i) => {
    const out = -half - plugL! * 2, big = i === a("sockets").length - 1 ? 2 : 1, y = py! + (i - 1) * apart!;
    plugs.push(place(cylinder(plugR! * big, plugL!, { segments: 8, bevel: plugL! / 5 }), [-half, cy!, z], [0, -Math.PI / 2, 0]));
    leads.push(hose(flow([[-half - plugL! / 2, cy!, z], [out, cy!, z + plugL! / 2], [px, cy! + apart! / 4, (z + top) / 2], [px, (cy! + y) / 2, top], [px, y, top - 2 * over!]], 3), cr! * big, 6));
  });
  const casing = across(outline, -half + l("guard")[0]![1]!, half - l("guard")[0]![1]!, n("edge"));
  return [
    k.part("case_grey", move(merge(casing, keys(on, a("soft_keys"), d), keys(on, a("row_keys"), d), keys(on, a("big_keys"), d), on.put(knob(a("knob")), ka!, kb!, d), leads))),
    k.part("trim_dark", move(merge(guard, grip, seam, plate(on, front), surround(on, sa!, sb!, sw!, sh!, st!, d, d + t!), on.put(cylinder(kr! + st!, t! / 2, { segments: 20 }), ka!, kb!, d), plugs, pouch, flap, feet(a("feet"), 0, 0))), bracket(c, "monitor", "patient_monitor")),
    k.part("screen_vitals", move(on.put(screen(sw!, sh!, t! / 2), sa!, sb!, d))),
  ];
}

export function suction(c: Ctx): Part[] {
  const { n, a, l } = sizes(c, "suction"), k = c.kit, [deep, y, edge] = a("case"), on = face(y!, 0), back = y! + deep!;
  const casing = face(back, 0).put(extrude(rounded(l("outline") as Corner[]), deep!, { bevel: edge! }), 0, 0), [b0, b1, b2, b3, br, bt] = a("back"), rear = face(back, 0).put(extrude(softRect(b0!, b1!, b2!, b3!, br!, 3), bt!, { bevel: edge! }), 0, 0);
  const bow = strand(flow(l("handle").map(([x, z]): Vec3 => [x!, n("handle_place"), z!]), 3), oval(a("grip")[0]!, a("grip")[1]!), [0, 1, 0]), move = (m: Mesh) => place(m, vec(a("shift"))), [cx, cy, cz, sides] = a("canister"), jar = place(turned(l("jar"), sides!), [cx!, cy!, cz!]), lid = place(turned(l("lid"), sides!), [cx!, cy!, cz!]);
  const [gx, gz] = a("gauge_at"), { rim, dial } = gauge(a("gauge")), [kx, kz] = a("knob_at"), [kr, kh] = a("knob"), mark = on.put(key(a("mark")[0]!, kr! / 2, a("mark")[1]!), kx!, kz! + kr! / 2, kh! - a("mark")[1]! / 2), ticks = keys(face(a("ticks_front")[0]!, 0), a("ticks"), 0, box);
  const [tr, tn] = a("tube"), [lx, ly, lz, lr, turns, pitch, steps] = a("coil"), loops = range(turns! * steps! + 1).map((i): Vec3 => { const t = (2 * Math.PI * i) / steps!; return [lx! - lr! * Math.cos(t), ly! - (pitch! * i) / steps!, lz! - lr! * Math.sin(t)]; });
  const tube = hose([...flow([...l("tube_path").map(vec), loops[0]!, loops[steps! / 4]!], 3).slice(0, -3), ...loops.slice(1)], tr!, tn!), short = hose(flow(l("short_path").map(vec), 3), tr!, tn!), holder = place(turned(l("holder"), sides!), [cx!, cy!, cz!]), [tl, tw] = a("tip"), end = loops.at(-1)!, tip = place(rotate(turned(l("tip_shape"), tn!), [0, 1, 0], Math.PI / 2 + tl!), [end[0] - tw!, end[1], end[2]]);
  const [px, pz, pr, pl] = a("peg"), peg = on.put(cylinder(pr!, pl!, { segments: 8 }), px!, pz!);
  return [
    k.part("bag_dark", move(merge(casing, rear, bow, lid, holder, mark, ticks, on.put(rim, gx!, gz!), peg, feet(a("feet"), 0, y! + deep! / 2))), bracket(c, "suction", "suction_unit")),
    k.part("lamp_clear", move(merge(jar, on.put(dial, gx!, gz!), on.put(knob(a("knob")), kx!, kz!), keys(on, a("lamps"), 0, box), tube, short, tip))),
  ];
}
