// The left outer wing as its sections in params/wing.toml have it, in the machine's own frame: for the wing itself and for what sits on it. And where the tail stands.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Wing } from "../../../../generator/wing.ts";
import { x } from "./place.ts";

export function outer(c: Ctx): Wing {
  const [out, back, chord, up, thick, twist] = ["out", "back", "chord", "up", "thick", "twist"].map((q) => c.arr("outer." + q)) as [number[], number[], number[], number[], number[], number[]];
  const [, lamp] = c.arr("wing.lamp") as number[];
  return { camber: c.p("wing.camber"), points: c.p("wing.points"), sections: [...out, c.p("wing.span") / 2 - lamp!].map((y, i) => ({ y, x: x(c, back[i]!), z: c.p("wing.chord_line") + up[i]!, chord: chord[i]!, thick: thick[i]!, twist: twist[i]! })) };
}
/** The front edge of the tail at the booms, behind the wing's front edge: the length over all says where its ridge ends. */
export const tailFront = (c: Ctx) => c.p("layout.length") + (c.arr("pod.rows") as number[][])[0]![0]! - c.p("tail.chord") - c.p("tail.swept");
