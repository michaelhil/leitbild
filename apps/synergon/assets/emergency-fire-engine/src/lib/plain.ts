// The plain solids of the tipper truck (assets/tipper-truck/src/lib/plain.ts), and one more.
import type { Kit, Mesh } from "../../../../generator/kit.ts";
import type { Vec2 } from "../../../../generator/math.ts";
export * from "../../../tipper-truck/src/lib/plain.ts";

/** A drawing [aside, up] made solid between two places ahead. */
export const facing = (k: Kit, outline: Vec2[], from: number, to: number, bevel = 0): Mesh => k.translate(k.rotate(k.rotate(k.extrude(outline, to - from, { bevel }), [0, 0, 1], Math.PI / 2), [0, 1, 0], Math.PI / 2), [from, 0, 0]);
