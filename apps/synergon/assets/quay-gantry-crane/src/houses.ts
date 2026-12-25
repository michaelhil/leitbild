// What stands on the girder: the machinery house, three electrical houses, and the frame that lifts machines out of the first.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { bays, slab, stand } from "./lib/steel.ts";

/** A ribbed house on its floor frame: walls, roof, door and air inlet on the walkway's side. */
function house(c: Ctx, [x0, x1, half, high]: number[], floor: number): { walls: Mesh[]; pale: Mesh[] } {
  const { kit: k } = c, [rw, rd, rp] = c.arr("house.rib") as number[], [over, thick] = c.arr("house.roof") as Vec2, [dw, dh, dt] = c.arr("house.door") as number[], [lw, lh, lf, lt] = c.arr("house.louvre") as number[], top = floor + high!;
  const walls = [slab(k, [x0!, x1!], [-half!, half!], [floor, top])], pale = [slab(k, [x0! - over, x1! + over], [-half! - over, half! + over], [top, top + thick])];
  if (c.p("fine.detail")) {
    const nx = bays(x1! - x0!, rp!), ny = bays(2 * half!, rp!), door = x0! + dw!, inlet = x1! - lw!;
    for (let i = 0; i <= nx; i++) { const x = x0! + rw! / 2 + ((x1! - x0! - rw!) * i) / nx; for (const s of [1, -1]) walls.push(slab(k, [x - rw! / 2, x + rw! / 2], s > 0 ? [half!, half! + rd!] : [-half! - rd!, -half!], [floor, top])); }
    for (let i = 0; i <= ny; i++) { const y = -half! + rw! / 2 + ((2 * half! - rw!) * i) / ny; walls.push(slab(k, [x0! - rd!, x0!], [y - rw! / 2, y + rw! / 2], [floor, top]), slab(k, [x1!, x1! + rd!], [y - rw! / 2, y + rw! / 2], [floor, top])); }
    pale.push(slab(k, [door - dw! / 2, door + dw! / 2], [-half! - dt!, -half!], [floor + over, floor + over + dh!]), slab(k, [inlet - lw! / 2, inlet + lw! / 2], [-half! - lt!, -half!], [floor + lf!, floor + lf! + lh!]));
  }
  return { walls, pale };
}
const top = (c: Ctx) => (c.arr("girder.box") as number[])[4]!;

export const components: GroupModule["components"] = {
  C_machinery_house: (c) => {
    const { kit: k } = c, [d0, d1, dy, dt] = (c.arr("house.deck") as number[][])[0]!, floor = top(c) + dt!, { walls, pale } = house(c, c.arr("house.machinery") as number[], floor);
    return [k.part("house_dark", ...walls), k.part("steel_pale", slab(k, [d0!, d1!], [-dy!, dy!], [top(c), floor]), ...pale)];
  },
  C_electrical_houses: (c) => {
    const { kit: k } = c, [dx, dy, dt] = (c.arr("house.deck") as number[][])[1]!, floor = top(c) + dt!, all = (c.arr("house.electrical") as number[][]).map((h) => ({ h, ...house(c, h, floor) }));
    return [k.part("house_dark", ...all.flatMap((a) => a.walls)), k.part("steel_pale", ...all.flatMap(({ h, pale }) => [slab(k, [h[0]! - dx!, h[1]! + dx!], [-h[2]! - dy!, h[2]! + dy!], [top(c), floor]), ...pale]))];
  },
  C_service_frame: (c) => {
    const { kit: k } = c, [x, y, t, z, ty] = c.arr("frame.post") as number[], [foot, r] = c.arr("frame.brace") as Vec2, [a0, a1, aw, ah] = c.arr("frame.arm") as number[], [hl, hw, hh, hx] = c.arr("frame.hoist") as number[], [jx, jr, jz, jl, jt, inset] = c.arr("frame.jib") as number[], n = c.p("fine.round");
    const deck = top(c) + (c.arr("house.deck") as number[][])[0]![3]!, steel: Mesh[] = [], mid = (m: number, w: number): Vec2 => [m - w / 2, m + w / 2];
    for (const s of [1, -1]) steel.push(slab(k, mid(x!, t!), mid(s * y!, ty!), [deck, z!]), stand(k, [foot, s * y!, deck], [x!, s * y!, z! - ty!], r, n));
    steel.push(slab(k, mid(x!, t!), [-y! - ty! / 2, y! + ty! / 2], [z!, z! + ty!]), slab(k, [a0!, a1!], mid(0, aw!), [z! + ty!, z! + ty! + ah!]));
    steel.push(k.translate(k.cylinder(jr!, jz!, { segments: n }), [jx!, 0, deck]), slab(k, [jx! - jr!, jx! + jl!], mid(0, jt!), [deck + jz!, deck + jz! + jt!]));
    return [k.part("steel_pale", ...steel), k.part("rail_orange", slab(k, mid(hx!, hl!), mid(0, hw!), [z! + ty! - hh!, z! + ty!]), slab(k, mid(jx! + jl! - inset!, jt! * 2), mid(0, jt! * 2), [deck + jz! - jt! * 2, deck + jz!]))];
  },
};
