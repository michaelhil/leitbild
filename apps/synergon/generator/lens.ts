// The eyes and the small lamps of machines, from 2 to 50 mm across. A lens is dark and deep: rings that step down to a domed glass, never a flat bright disc.
// Every size is an argument. It stands on z = 0 and looks along z; what it is set into has no hole, so it is drawn whole, with a floor of its own.
import type { Kit, Mesh } from "./kit.ts";
import type { Vec2 } from "./math.ts";
import { mix, turned } from "./skin.ts";

export interface Lens {
  radius: number; /** Where the rim ends, above z = 0. */ high: number; /** How wide the rim is. */ rim: number;
  /** How far under the rim the glass begins, and in how many steps. */ deep: number; steps: number; /** The glass's radius, and how far its middle stands out. */ glass: number; dome: number; corners: number;
}
/** `rings`: the rim with its steps; `glass`: the dome in it, a solid of its own, for a material of its own. */
export function lens(k: Kit, l: Lens): { rings: Mesh; glass: Mesh } {
  const floor = l.high - l.deep, inner = l.radius - l.rim, c = l.rim / 4, g = l.glass, d = l.dome;
  if (!(floor > 0 && g < inner && d > 0 && d <= g && d < l.deep)) throw new Error(`lens: rim ${inner} inside, glass ${g}, dome ${d}, ${l.deep} deep of ${l.high}: the glass has to lie inside and under the rim, on a floor`);
  const steps = Array.from({ length: l.steps }, (_, i): Vec2[] => { const z = l.high - (l.deep * (i + 1)) / l.steps; return [[mix(inner, g, i / l.steps), z], [mix(inner, g, (i + 1) / l.steps), z]]; }).flat();
  const R = (g * g + d * d) / (2 * d), wide = Math.asin(Math.min(1, g / R)), n = 5;
  const dome = Array.from({ length: n + 1 }, (_, i): Vec2 => { const a = wide * (1 - i / n); return i === n ? [0, floor + d] : [R * Math.sin(a), floor + d - R + R * Math.cos(a)]; });
  return { rings: turned(k, [[0, 0], [l.radius, 0], [l.radius, l.high - c], [l.radius - c, l.high], [inner, l.high], ...steps, [0, floor]], l.corners), glass: turned(k, [[0, floor], ...dome], l.corners, { crease: 80 }) };
}
/** A small lamp: the same with one step and a glass nearly as wide as the rim leaves room; its `glass` is what shines. */
export const lamp = (k: Kit, radius: number, high: number, corners: number) => lens(k, { radius, high, rim: radius * 0.16, deep: high * 0.6, steps: 1, glass: radius * 0.8, dome: Math.min(radius * 0.8, high * 0.5), corners });
