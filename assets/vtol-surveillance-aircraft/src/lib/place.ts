// What every group needs: from the lengths in params/, which count back from the wing's front edge, to the machine's own x; a part and its mirror image; and how
// what was built upward is laid along the machine.
import type { Ctx } from "../../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../../generator/kit.ts";

/** The machine's x of what lies so far behind the wing's front edge. */
export const x = (c: Ctx, back: number) => c.p("layout.front") - back;
/** What stands on the left, and the same on the right. */
export const pair = (k: Kit, ...left: Mesh[]): Mesh[] => [...left, ...left.map((m) => k.mirrorY(m))];
export const isLeft = (c: Ctx) => c.id.includes("left");
/** Drawn on the left: here, or on the other side. */
export const onSide = (c: Ctx, m: Mesh) => (isLeft(c) ? m : c.kit.mirrorY(m));
/** Built upward from nought: now it lies along the machine, from `from` back to wherever it ends, its first end ahead. */
export const laid = (c: Ctx, m: Mesh, from: number, y: number, z: number): Mesh => c.kit.translate(c.kit.rotate(m, [0, 1, 0], -Math.PI / 2), [x(c, from), y, z]);
