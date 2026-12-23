// The shell's radii below and above its cone: the vessel is drawn with them, and what hangs in it or is painted on it.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Vec2 } from "../../../../generator/math.ts";

export function walls(c: Ctx) { const [a, b] = c.arr("shell.walls") as Vec2, low = c.p("shell.lower_width") / 2, high = c.p("shell.upper_width") / 2; return { low: { in: low - a, out: low }, high: { in: high - b, out: high } }; }
