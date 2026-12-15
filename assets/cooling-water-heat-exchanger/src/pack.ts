// The 185 plates and the gaskets between them. Sizes: params/pack.toml. Plate 1 lies against the fixed cover, plate 185 against the movable
// one. Every second plate is turned over (A, B, A, ...): its herringbone points down, so that the ridges of two plates cross and touch. The
// gasket on a plate's face towards the fixed cover closes the gap there round its rim and round two of the four holes: in one gap the
// cooling water gets in, in the next the service water. The gasket of gap k lies between plates k and k + 1.
import type { GroupModule } from "../../../generator/assemble.ts";
import { alongX, degrees, k, plate, polygon, pressed, reader, rect, type C, type Mesh, type Vec2 } from "./draw.ts";
import { frame } from "./frame.ts";

const P = reader("plates"), GS = reader("gaskets");

function plates(c: C) {
  const f = frame(c), p = P(c), n = p.p("count"), t = p.p("thickness"), pitch = p.p("pitch"), [W, high, zb] = p.a("size") as [number, number, number], cr = p.p("corner");
  const [w1, d1, w2, d2] = p.a("notch") as [number, number, number, number], [ridge, period] = p.a("pattern") as [number, number], th = p.p("angle"), [margin, f0, f1] = p.a("field") as [number, number, number];
  const smooth = degrees(p.p("smooth")), [ww, w0, wz] = p.a("window") as [number, number, number], [cool, service, whole] = p.a("sides") as [number, number, number], [cw, ce] = GS(c).a("cord") as [number, number], ring = GS(c).p("ring");
  const r = c.p("connections.hole") / 2, heights = c.arr("connections.heights") as number[], zt = zb + high, zc = zb + high / 2, mid = f.mid, gap = pitch - t;
  /** Middle of plate i, counted from 1 at the fixed cover. */
  const x = (i: number) => -f.t - (i - 0.5) * pitch;
  /** The outline of a plate: corners cut off, a slot in the middle of the upper and the lower edge; `step` makes the slot narrower deeper in. */
  const outline = (step: boolean): Vec2[] => {
    const slot = (z: number, way: number): Vec2[] => step
      ? [[-w1 / 2, z], [-w1 / 2, z + way * d1], [-w2 / 2, z + way * d1], [-w2 / 2, z + way * (d1 + d2)], [w2 / 2, z + way * (d1 + d2)], [w2 / 2, z + way * d1], [w1 / 2, z + way * d1], [w1 / 2, z]]
      : [[-w1 / 2, z], [-w1 / 2, z + way * (d1 + d2)], [w1 / 2, z + way * (d1 + d2)], [w1 / 2, z]];
    const o: Vec2[] = [[-W / 2 + cr, zb], ...slot(zb, 1), [W / 2 - cr, zb], [W / 2, zb + cr], [W / 2, zt - cr], [W / 2 - cr, zt], ...slot(zt, -1).reverse(), [-W / 2 + cr, zt], [-W / 2, zt - cr], [-W / 2, zb + cr]];
    return o.map(([u, z]) => [mid + u, z]);
  };
  /** The four holes: cooling water at y = 0, service water at y = 2 mid; corners of the polygons so that their sides touch the round hole
   *  above, below and at the sides. */
  const ports = (side: number, sides: number, rr: number) => heights.map((z) => polygon(side ? 2 * mid : 0, z, rr, sides, sides % 4 ? 0 : Math.PI / sides));
  const holes = (fine: boolean) => [...ports(0, fine ? whole : cool, r), ...ports(1, fine ? whole : service, r)];
  /** Phase of the pattern on plate A or B, left or right of the middle line: on A the ridges rise towards the middle (a herringbone that points
   *  up), B is A turned over. Shifted so that on the cut through the cooling water connections the ridges of A and B lie half a step apart. */
  const cosT = Math.cos(th), sinT = Math.sin(th), shift = (1 / 2 - ((2 * mid * cosT) / period - Math.floor((2 * mid * cosT) / period))) / 2;
  const phase = (b: boolean, right: boolean): [number, number, number] => { const sz = b ? -1 : 1, sy = right ? 1 : -1; return [(sy * cosT) / period, (sz * sinT) / period, (-sz * zc * sinT - sy * mid * cosT) / period + shift]; };
  const field = (b: boolean) => pressed([{ field: rect(mid - W / 2 + margin, mid, f0, f1), phase: phase(b, false) }, { field: rect(mid, mid + W / 2 - margin, f0, f1), phase: phase(b, true) }], ridge / 2, t);
  /** A plate drawn whole: flat round its pressed field. */
  const wholePlate = (b: boolean, i: number) => k.merge(alongX(plate(outline(true), [...holes(true), rect(mid - W / 2 + margin, mid + W / 2 - margin, f0, f1)], t, 0, smooth), [x(i) - t / 2, 0, 0]), k.translate(field(b), [x(i), 0, 0]));
  /** The gasket of one gap: the cord round the rim, and rings round the two holes of the other water. */
  const gasket = (coolingGap: boolean, fine: boolean) => {
    const band = (e: number): Vec2[] => fine ? k.offsetOutline(outline(true), e) : (() => { const sl = (z: number, way: number): Vec2[] => [[-w1 / 2 - e, z + way * e], [-w1 / 2 - e, z + way * (d1 + d2 + e)], [w1 / 2 + e, z + way * (d1 + d2 + e)], [w1 / 2 + e, z + way * e]];
      return ([[-W / 2 + e, zb + e], ...sl(zb, 1), [W / 2 - e, zb + e], [W / 2 - e, zt - e], ...sl(zt, -1).reverse(), [-W / 2 + e, zt - e]] as Vec2[]).map(([u, z]): Vec2 => [mid + u, z]); })();
    const shut = coolingGap ? 1 : 0, sides = fine ? whole : coolingGap ? service : cool;
    const rings = ports(shut, sides, r + ring + cw).map((o, i) => plate(o, [ports(shut, sides, r + ring)[i]!], gap, 0, smooth));
    return k.merge(plate(band(ce), [band(ce + cw)], gap, 0, smooth), ...rings);
  };
  return { n, t, x, outline, holes, phase, field, wholePlate, gasket, window: rect(-ww, ww, w0, wz), ridge, smooth };
}

export const components: GroupModule["components"] = {
  /** All plates but the last, drawn flat but for the window at the cut; the last of them drawn whole, as it is seen when the cover is back. */
  C_plate_pack(c) {
    const q = plates(c), sheet = plate(q.outline(false), [...q.holes(false), q.window], q.t, 0, q.smooth), win = [false, true].map((b) => pressed([{ field: q.window, phase: q.phase(b, false) }], q.ridge / 2, q.t));
    const metal: Mesh[] = [], rubber: Mesh[] = [], gaskets = [true, false].map((g) => q.gasket(g, false));
    for (let i = 1; i < q.n - 1; i++) metal.push(alongX(sheet, [q.x(i) - q.t / 2, 0, 0]), k.translate(win[(i + 1) % 2]!, [q.x(i), 0, 0]));
    metal.push(q.wholePlate((q.n - 1) % 2 === 0, q.n - 1));
    for (let i = 1; i < q.n - 1; i++) rubber.push(alongX(gaskets[(i + 1) % 2]!, [q.x(i + 1) + q.t / 2, 0, 0]));
    return [k.part("titanium", ...metal), k.part("gasket", ...rubber)];
  },
  C_plate(c) { const q = plates(c); return k.part("titanium", q.wholePlate(q.n % 2 === 0, q.n)); },
  C_plate_gasket(c) { const q = plates(c); return k.part("gasket", alongX(q.gasket((q.n - 1) % 2 === 1, true), [q.x(q.n) + q.t / 2, 0, 0])); },
};
