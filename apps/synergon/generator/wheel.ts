// A wheel on a soft tyre, of any size: the tyre with bars over its shoulders, the dished rim with hub cap and nuts. Every size is an argument.
// It is drawn round z, its middle at nought, its outer face up. The bars of one shoulder are those of the other turned over, so the same wheel fits both sides.
import type { Kit, Mesh } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";
import { around, hex, rounded, TAU, turned } from "./skin.ts";

export interface Tyre {
  /** Over the bars. */ radius: number; /** Over all. */ width: number;
  /** Where it sits on the rim: [radius, from the middle to each side]. */ bead: Vec2; /** Where its side bulges most: [radius, rounding]. */ side: Vec2; /** [half the width of the flat tread, rounding of the shoulder]. */ tread: Vec2;
  /** Round each shoulder. `past`: how far a bar begins beyond the middle; `down`: the radius where it ends on the side, `fade` high there; `lean`: how far round the wheel it runs, radians. */
  bars: { count: number; high: number; foot: number; top: number; past: number; down: number; fade: number; lean: number }; corners: number;
}
export function tyre(k: Kit, t: Tyre): Mesh {
  const b = t.bars, R = t.radius - b.high, half = t.width / 2 - b.fade, [bead, seat] = t.bead, [bulge, soft] = t.side, [tread, round] = t.tread;
  const profile = rounded([[bead, -seat], [bulge, -half, soft], [R, -tread, round], [R, tread, round], [bulge, half, soft], [bead, seat]]);
  // a bar follows the profile from the middle of the tread over the shoulder, its height measured outward from the rubber
  const line: Vec2[] = [[R, -b.past], ...profile.filter(([r, z]) => z > 0 && r >= b.down)], far = [0];
  for (let i = 1; i < line.length; i++) far.push(far[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]));
  const rings = line.map(([r, z], i): Vec3[] => {
    const p = line[Math.max(0, i - 1)]!, q = line[Math.min(line.length - 1, i + 1)]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]), out: Vec2 = [(q[1] - p[1]) / l, (p[0] - q[0]) / l], s = far[i]! / far.at(-1)!, a = s * b.lean;
    const left = line.length - 1 - i, high = left ? (left === 1 ? (b.high + b.fade) / 2 : b.high) : b.fade, at = (d: number, w: number): Vec3 => { const R1 = r + out[0] * d; return [R1 * Math.cos(a) - w * Math.sin(a), R1 * Math.sin(a) + w * Math.cos(a), z + out[1] * d]; };
    return [at(-b.fade, -b.foot / 2), at(-b.fade, b.foot / 2), at(high, b.top / 2), at(high, -b.top / 2)];
  });
  const bar = k.loft(rings), other = k.rotate(bar, [1, 0, 0], Math.PI);
  return k.merge(turned(k, profile, t.corners), around(k, bar, b.count), around(k, other, b.count, TAU / b.count / 2));
}

export interface Rim {
  /** The edge that holds the tyre: [radius, width]. */ lip: Vec2; /** The tyre's bead. */ bead: Vec2; /** The disc: [height of its outer face, thickness]. */ dish: Vec2; /** Radius inside the edge, and at the disc. */ well: Vec2;
  /** [radius, how far it stands out of the disc, rounding]. */ hub: Vec3; /** [radius of their circle, across flats, height]. */ nuts: Vec3; count: number; /** The stub behind: [radius, how far down from the middle]. */ axle: Vec2; corners: number;
}
export function rim(k: Kit, m: Rim): Mesh[] {
  const [lip, wide] = m.lip, [bead, seat] = m.bead, end = seat + wide, [face, thick] = m.dish, back = face - thick, [mouth, inner] = m.well, [hub, out, soft] = m.hub, [pitch, flats, high] = m.nuts, [axle, down] = m.axle, c = wide / 4;
  const body = turned(k, rounded([[0, -down], [axle, -down], [axle, back], [inner, back], [mouth, -end], [lip, -end, c], [lip, -seat, c], [bead, -seat], [bead, seat], [lip, seat, c], [lip, end, c], [mouth, end], [inner, face], [hub, face], [hub, face + out, soft], [0, face + out]], false, 0), m.corners);
  return [body, around(k, k.translate(hex(k, flats, high), [pitch, 0, face]), m.count)];
}
