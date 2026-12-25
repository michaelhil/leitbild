// What brings the cable in: a lattice tower beside the table, a cabin that looks into the basket, a puller on top, the curved arm, a small crane, and the cable that runs over them.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { armLine, bar, girder } from "./lib/truss.ts";

export const components: GroupModule["components"] = {
  C_loading_tower: (c) => {
    const { kit } = c, x = c.p("tower.at"), top = c.p("tower.top"), [sx, sy, leg, brace] = c.arr("tower.size") as number[], bays = c.p("tower.bays"), sides = c.p("fine.tube"), [over, plate, high, rail, posts] = c.arr("tower.platform") as number[], foot = c.p("tower.foot");
    const corner = (i: number): Vec2 => [x + (i === 0 || i === 3 ? 1 : -1) * (sx! / 2), (i < 2 ? 1 : -1) * (sy! / 2)], z = (k: number) => Math.max(leg!, (top * k) / bays), all = [0, 1, 2, 3].map((i) => kit.translate(kit.box(leg!, leg!, top), [...corner(i), 0]));
    for (let i = 0; i < 4; i++) { const p = corner(i), q = corner((i + 1) % 4); for (let k = 0; k < bays; k++) { all.push(bar(c, [...p, z(k + 1) - leg!], [...q, z(k + 1) - leg!], brace!, sides), k % 2 ? bar(c, [...p, z(k)], [...q, z(k + 1) - leg!], brace!, sides) : bar(c, [...q, z(k)], [...p, z(k + 1) - leg!], brace!, sides)); } }
    all.push(...[0, 1, 2, 3].map((i) => kit.translate(kit.box(foot, foot, plate!), [...corner(i), 0])));
    const w = sx! + 2 * over!, d = sy! + 2 * over!, step = (n: number, k: number, long: number) => -long / 2 + rail! / 2 + (k * (long - rail!)) / n;
    const rails = [-1, 1].flatMap((s) => [kit.translate(kit.box(w, rail!, rail!), [x, s * (d - rail!) / 2, top + plate! + high!]), ...Array.from({ length: posts! + 1 }, (_, k) => kit.translate(kit.box(rail!, rail!, high!), [x + step(posts!, k, w), (s * (d - rail!)) / 2, top + plate!]))]);
    return [kit.part("yellow", ...all), kit.part("steel_grey", kit.translate(kit.box(w, d, plate!), [x, 0, top]), ...rails)];
  },
  C_ladder: (c) => {
    const { kit } = c, x = c.p("tower.at"), [sx, , leg] = c.arr("tower.size") as Vec3, top = c.p("tower.top"), [y, wide, tube, off] = c.arr("ladder.at") as number[], pitch = c.p("ladder.pitch"), at = x + sx! / 2 + leg! / 2 + off!, n = Math.floor(top / pitch);
    return kit.part("steel_grey", ...[-1, 1].map((s) => kit.translate(kit.box(tube!, tube!, top), [at, y! + (s * wide!) / 2, 0])), ...Array.from({ length: n }, (_, i) => kit.translate(kit.box(tube! / 2, wide!, tube! / 2), [at, y!, (i + 1 / 2) * pitch])));
  },
  C_cabin: (c) => {
    const { kit } = c, x = c.p("tower.at"), [sx, , leg] = c.arr("tower.size") as Vec3, [long, wide, high, z] = c.arr("cabin.size") as number[], [low, up, inset, thin] = c.arr("cabin.glass") as number[], mid = x - sx! / 2 - leg! / 2 - long! / 2, front = kit.box(thin!, wide! - 2 * inset!, up! - low!), side = kit.box(long! - 2 * inset!, thin!, up! - low!);
    return [kit.part("cabin_white", kit.translate(kit.box(long!, wide!, high!, { bevel: inset! / 4 }), [mid, 0, z!])), kit.part("glass_dark", kit.translate(front, [mid - long! / 2 - thin! / 2, 0, z! + low!]), ...[-1, 1].map((s) => kit.translate(side, [mid, s * (wide! / 2 + thin! / 2), z! + low!])))];
  },
  // the puller: a frame with an upper and a lower belt, between which the cable runs
  C_puller: (c) => {
    const { kit } = c, x = c.p("tower.at"), z = c.p("tower.top") + (c.arr("tower.platform") as Vec2)[1]!, run = (c.arr("arm.line") as Vec2)[1]!, [long, wide, belt, gap, wall, high] = c.arr("puller.size") as number[], off = c.p("puller.along"), at = (m: Parameters<typeof kit.translate>[0], y: number, up: number) => kit.translate(m, [x + off, y, up]);
    return [kit.part("drive_blue", ...[-1, 1].map((s) => at(kit.box(long!, wall!, high!), (s * (wide! - wall!)) / 2, z)), at(kit.box(long!, wide! - 2 * wall!, wall!), 0, z)), kit.part("steel_dark", at(kit.box(long! - 2 * wall!, wide! - 2 * wall!, belt!), 0, run - gap! - belt!), at(kit.box(long! - 2 * wall!, wide! - 2 * wall!, belt!), 0, run + gap!))];
  },
  C_loading_arm: (c) => {
    const { kit } = c, [half, deep, chord, brace] = c.arr("arm.section") as number[], [r, down] = c.arr("arm.rollers") as Vec2, sides = c.p("fine.tube"), line = armLine(c), from = c.p("tower.at") - c.p("arm.clear"); line[0] = { at: [from, line[0]!.at[1]], out: [0, 1] };
    const rollers = line.map(({ at, out }) => kit.translate(kit.rotate(kit.translate(kit.cylinder(r!, 2 * half!, { segments: c.p("fine.roller") }), [0, 0, -half!]), [1, 0, 0], Math.PI / 2), [at[0] - out[0] * down!, 0, at[1] - out[1] * down!]));
    return [kit.part("yellow", ...girder(c, line, half!, deep!, chord!, brace!, sides)), kit.part("steel_dark", ...rollers)];
  },
  // the cable from where it comes to the tower, through the puller, over the arm, down to the coil
  C_cable_run: (c) => {
    const line = armLine(c), last = line.at(-1)!, r = c.p("cable.radius"), run = (c.arr("arm.line") as Vec2)[1]!, z = c.p("deck.top") + (c.arr("cable.coil") as Vec2)[1]! + r, dir: Vec2 = [-last.out[1], last.out[0]], t = (z - last.at[1]) / dir[1];
    return c.kit.part("cable_black", c.kit.tubePath([[c.p("tower.at") + c.p("cable.from"), 0, run], ...line.slice(1).map(({ at }) => [at[0], 0, at[1]] as Vec3), [last.at[0] + dir[0] * t, 0, z]], r, { segments: c.p("fine.roller") }));
  },
  C_crane: (c) => {
    const { kit } = c, x = c.p("tower.at"), z = c.p("tower.top") + (c.arr("tower.platform") as Vec2)[1]!, [dx, y, r, high] = c.arr("crane.post") as number[], turn = c.p("crane.turn"), [long, deep, wide, back] = c.arr("crane.jib") as number[], [hook, line, block] = c.arr("crane.hook") as Vec3, jib = [kit.translate(kit.box(long!, wide!, deep!), [long! / 2 - back!, 0, high!]), kit.translate(kit.box(back!, 2 * wide!, 2 * deep!), [-back!, 0, high! - deep!])];
    const drop = [kit.translate(kit.box(line!, line!, hook!), [long! - 2 * back!, 0, high! - hook!]), kit.translate(kit.box(block!, block!, block!), [long! - 2 * back!, 0, high! - hook! - block!])], put = (m: Parameters<typeof kit.translate>[0]) => kit.translate(kit.rotate(m, [0, 0, 1], turn), [x + dx!, y!, z]);
    return [kit.part("yellow", put(kit.cylinder(r!, high!, { segments: c.p("fine.wheel") })), ...jib.map(put)), kit.part("steel_dark", ...drop.map(put))];
  },
};
