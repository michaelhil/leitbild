// The 185 plates and the gaskets between them. Sizes: params/pack.toml. Plate 1 lies against the fixed cover, plate 185 against the movable
// one. Every second plate's herringbone points down (A, B, A, ...), so that the ridges of two plates cross and touch. The gasket on a plate's
// face towards the fixed cover closes the gap there round its rim and round two of the four holes: in one gap the cooling water gets in, in the
// next the service water. The gasket of gap k lies between plates k and k + 1; that of the first plate (gap 0) is only rings round all four
// holes, against the fixed cover. The last plate is an end plate without holes: the four connections are all on the fixed cover.
// Each plate hangs by a hook in its upper edge on the foot of the strip under the carrying bar, its top clear of the beam; a slot in its lower
// edge goes over the guide bar.
import type { GroupModule } from "../../../generator/assemble.ts";
import { alongX, degrees, k, plate, polygon, pressed, reader, rect, type C, type Mesh, type Vec2 } from "./draw.ts";
import { frame } from "./frame.ts";

const P = reader("plates"), GS = reader("gaskets");

function plates(c: C) {
  const f = frame(c), p = P(c), n = p.p("count"), t = p.p("thickness"), pitch = p.p("pitch"), [W, high, zb] = p.a("size") as [number, number, number], cr = p.p("corner");
  const [play, room] = p.a("notch") as [number, number], [ridge, period] = p.a("pattern") as [number, number], th = p.p("angle"), [margin, f0, f1] = p.a("field") as [number, number, number];
  const smooth = degrees(p.p("smooth")), [ww, w0, wz] = p.a("window") as [number, number, number], [flat, whole] = p.a("sides") as [number, number], [cw, ce] = GS(c).a("cord") as [number, number], ring = GS(c).p("ring");
  const r = c.p("connections.hole") / 2, heights = c.arr("connections.heights") as number[], zt = zb + high, zc = zb + high / 2, mid = f.mid, gap = pitch - t;
  // what a plate hangs on and is guided by: the strip under the beam with its foot, and the guide bar
  const [sw, sh, fw, fh] = c.arr("bar.strip") as [number, number, number, number], strip = c.p("covers.top") - (c.arr("bar.beam") as number[])[0]! - sh;
  const [gw, gh] = c.arr("guide.section") as [number, number], guideTop = c.p("guide.bottom") + gh;
  /** Middle of plate i, counted from 1 at the fixed cover. */
  const x = (i: number) => -f.t - (i - 0.5) * pitch;
  /** The outline: corners cut off; the slot over the guide bar in the lower edge; in the upper edge the hook, whose ledge lies on the foot of
   *  the strip, open on the other side so that the plate comes off tilted. */
  const slot: Vec2[] = [[-gw / 2 - room, zb], [-gw / 2 - room, guideTop + room], [gw / 2 + room, guideTop + room], [gw / 2 + room, zb]];
  const hook: Vec2[] = [[fw / 2 + play, zt], [fw / 2 + play, strip - play], [-fw / 2 - play, strip - play], [-fw / 2 - play, strip + fh], [-sw / 2 - play, strip + fh], [-sw / 2 - play, zt]];
  const outline = ([[-W / 2 + cr, zb], ...slot, [W / 2 - cr, zb], [W / 2, zb + cr], [W / 2, zt - cr], [W / 2 - cr, zt], ...hook, [-W / 2 + cr, zt], [-W / 2, zt - cr], [-W / 2, zb + cr]] as Vec2[]).map(([u, z]): Vec2 => [mid + u, z]);
  /** Where a gasket's cord runs, `e` in from the edge: round the hook and the slot as round one notch each. */
  const band = (e: number): Vec2[] => {
    const tu = fw / 2 + play + e, tz = strip - play - e, bu = gw / 2 + room + e, bz = guideTop + room + e;
    return ([[-W / 2 + e, zb + e], [-bu, zb + e], [-bu, bz], [bu, bz], [bu, zb + e], [W / 2 - e, zb + e], [W / 2 - e, zt - e], [tu, zt - e], [tu, tz], [-tu, tz], [-tu, zt - e], [-W / 2 + e, zt - e]] as Vec2[]).map(([u, z]): Vec2 => [mid + u, z]);
  };
  /** The holes of one water (cooling water at y = 0, service water at y = 2 mid); corners of the polygons so that their sides touch the round
   *  hole above, below and at the sides. */
  const ports = (side: number, sides: number, rr: number) => heights.map((z) => polygon(side ? 2 * mid : 0, z, rr, sides, sides % 4 ? 0 : Math.PI / sides));
  const holes = (sides: number) => [...ports(0, sides, r), ...ports(1, sides, r)];
  /** Phase of the pattern on plate A or B, left or right of the middle line: on A the ridges rise towards the middle (a herringbone that points
   *  up), on B they fall. Shifted so that on the cut through the cooling water connections the ridges of A and B lie half a step apart. */
  const cosT = Math.cos(th), sinT = Math.sin(th), shift = (1 / 2 - ((2 * mid * cosT) / period - Math.floor((2 * mid * cosT) / period))) / 2;
  const phase = (b: boolean, right: boolean): [number, number, number] => { const sz = b ? -1 : 1, sy = right ? 1 : -1; return [(sy * cosT) / period, (sz * sinT) / period, (-sz * zc * sinT - sy * mid * cosT) / period + shift]; };
  const field = (b: boolean) => pressed([{ field: rect(mid - W / 2 + margin, mid, f0, f1), phase: phase(b, false) }, { field: rect(mid, mid + W / 2 - margin, f0, f1), phase: phase(b, true) }], ridge / 2, t);
  /** The window of the plates drawn flat: as wide as asked, its lower and upper edge on the lines nearest to the heights asked where the
   *  pattern crosses the plate's middle, so that it ends flush with the flat sheet round it. */
  const window = (b: boolean): Vec2[] => {
    const [a, bz, cz] = phase(b, false), zAt = (m: number, y: number) => (m + 1 / 4 - cz - a * y) / bz, line = (z: number) => Math.round(bz * z + cz - 1 / 4);
    const [lo, hi] = [line(w0), line(wz)].sort((u, v) => zAt(u, 0) - zAt(v, 0)) as [number, number];
    return [[-ww, zAt(lo, -ww)], [ww, zAt(lo, ww)], [ww, zAt(hi, ww)], [-ww, zAt(hi, -ww)]];
  };
  /** A plate drawn whole: flat round its pressed field; the end plate without holes. */
  const wholePlate = (b: boolean, i: number, blind = false) => k.merge(alongX(plate(outline, [...(blind ? [] : holes(whole)), rect(mid - W / 2 + margin, mid + W / 2 - margin, f0, f1)], t, 0, smooth), [x(i) - t / 2, 0, 0]), k.translate(field(b), [x(i), 0, 0]));
  /** The gasket of one gap: the cord round the rim, and rings round the two holes of the other water. */
  const gasket = (coolingGap: boolean, sides: number) => {
    const shut = coolingGap ? 1 : 0, rings = ports(shut, sides, r + ring + cw).map((o, i) => plate(o, [ports(shut, sides, r + ring)[i]!], gap, 0, smooth));
    return k.merge(plate(band(ce), [band(ce + cw)], gap, 0, smooth), ...rings);
  };
  /** The gasket of the first plate: rings round all four holes, against the fixed cover, in the half gap there. */
  const first = () => alongX(k.merge(...[0, 1].flatMap((s) => ports(s, flat, r + ring + cw).map((o, i) => plate(o, [ports(s, flat, r + ring)[i]!], gap / 2, 0, smooth)))), [-f.t - gap / 2, 0, 0]);
  return { n, t, x, outline, holes, phase, wholePlate, gasket, first, window, ridge, smooth, flat, whole };
}

export const components: GroupModule["components"] = {
  /** All but the last two plates: drawn flat but for the window at the cut; the last of them drawn whole, as it is seen when the two behind it are out. */
  C_plate_pack(c) {
    const q = plates(c), last = q.n - 2, sheets = [false, true].map((b) => plate(q.outline, [...q.holes(q.flat), q.window(b)], q.t, 0, q.smooth)), win = [false, true].map((b) => pressed([{ field: q.window(b), phase: q.phase(b, false) }], q.ridge / 2, q.t));
    const metal: Mesh[] = [], rubber: Mesh[] = [q.first()], gaskets = [true, false].map((g) => q.gasket(g, q.flat));
    for (let i = 1; i < last; i++) metal.push(alongX(sheets[(i + 1) % 2]!, [q.x(i) - q.t / 2, 0, 0]), k.translate(win[(i + 1) % 2]!, [q.x(i), 0, 0]));
    metal.push(q.wholePlate(last % 2 === 0, last));
    for (let i = 1; i < last; i++) rubber.push(alongX(gaskets[(i + 1) % 2]!, [q.x(i + 1) + q.t / 2, 0, 0]));
    return [k.part("titanium", ...metal), k.part("gasket", ...rubber)];
  },
  /** The plate before the end plate, the one taken out, and its gasket. */
  C_plate(c) { const q = plates(c), i = q.n - 1; return k.part("titanium", q.wholePlate(i % 2 === 0, i)); },
  C_plate_gasket(c) { const q = plates(c), i = q.n - 1; return k.part("gasket", alongX(q.gasket((i - 1) % 2 === 1, q.whole), [q.x(i) + q.t / 2, 0, 0])); },
  /** The end plate, without holes, with its gasket. */
  C_end_plate(c) {
    const q = plates(c), i = q.n;
    return [k.part("titanium", q.wholePlate(i % 2 === 0, i, true)), k.part("gasket", alongX(q.gasket((i - 1) % 2 === 1, q.whole), [q.x(i) + q.t / 2, 0, 0]))];
  },
};
