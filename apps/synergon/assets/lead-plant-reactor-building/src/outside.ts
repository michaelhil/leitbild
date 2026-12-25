// What stands on the outside of the house: doors, the glass of the stair, the air stack. Numbers: params/.
import type { GroupModule } from "../../../generator/assemble.ts";

export const components: GroupModule["components"] = {
  C_doors_front: (c) => {
    const k = c.kit, out = c.arr("plan.outside") as number[], [a, b, h] = c.arr("door.lorry") as number[], [w, high] = c.arr("door.person") as number[], t = c.p("door.leaf"), stair = c.arr("plan.stair_north") as number[], y = out[3]! - 0.25, n = 7, step = h! / n;
    return [k.part("door_blue", Array.from({ length: n }, (_, i) => k.translate(k.box(b! - a!, t, step - 0.03, { bevel: 0.02 }), [(a! + b!) / 2, y, i * step + 0.015])), k.translate(k.box(w!, t, high!, { bevel: 0.02 }), [stair[0]! + 0.15 + w! / 2, y, 0])),
      k.part("steel", [a! - 0.08, b! + 0.08].map((x) => k.translate(k.box(0.16, 0.3, h! + 0.12), [x, out[3]!, 0])), k.translate(k.box(b! - a! + 0.32, 0.3, 0.16), [(a! + b!) / 2, out[3]!, h!]))];
  },
  C_stair_glass_front: (c) => {
    const k = c.kit, out = c.arr("plan.outside") as number[], [a, b, z0] = c.arr("face.glass") as number[], top = (c.arr("level.roof") as number[])[1]!, y = out[3]! + 0.1, n = 9, step = (top - z0!) / n;
    return [k.part("glass_warm", k.translate(k.box(b! - a!, 0.06, top - z0!), [(a! + b!) / 2, y, z0!])), k.part("louvre", Array.from({ length: n + 1 }, (_, i) => k.translate(k.box(b! - a! + 0.12, 0.12, 0.08), [(a! + b!) / 2, y + 0.02, z0! + i * step - 0.04])), [a!, b!].map((x) => k.translate(k.box(0.1, 0.3, top - z0!), [x, y - 0.02, z0!])))];
  },
  C_stack: (c) => {
    const k = c.kit, [x, y, r, inside] = c.arr("duct.stack") as number[], [top, foot] = c.arr("level.stack") as number[], half = c.p("cell.outside"), [wide, high] = c.arr("duct.warm_duct") as number[], at = (m: ReturnType<typeof k.box>, z: number) => k.translate(m, [x!, y!, z]);
    return [k.part("stack_pale", at(k.tube(r!, inside!, top! - foot!, { segments: 40 }), foot!)), k.part("steel", [0.4, 9.5, 18.5, top! - 0.5].map((z) => at(k.tube(r! + 0.06, r! - 0.01, 0.16, { segments: 40 }), z)), at(k.tube(r! + 0.25, r! + 0.02, 0.3, { segments: 40, bevel: 0.04 }), 0)),
      k.part("duct_metal", k.translate(k.box(-half - x!, wide!, high!, { bevel: 0.03 }), [(x! - half) / 2, y!, foot!]))];
  },
};
