// The trolley under the girder, with the driver's cab and the spreader on its ropes. Everything is drawn where the crane parks it.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { cabin } from "./lib/cab.ts";
import { across, ladder, rod, slab } from "./lib/steel.ts";

const both = [1, -1], mid = (m: number, w: number): Vec2 => [m - w / 2, m + w / 2], side = (s: number, from: number, to: number): Vec2 => s > 0 ? [from, to] : [-to, -from];
export const components: GroupModule["components"] = {
  C_trolley: (c) => {
    const { kit: k } = c, [x0, x1, y0, y1, z0, z1] = c.arr("trolley.frame") as number[], w = c.p("trolley.beam"), [hb, hf, hl, h0, h1, hz] = c.arr("trolley.hanger") as number[], [wr, w0, w1, wz] = c.arr("trolley.wheel") as number[], n = c.p("fine.round");
    const [d0, d1, dt] = c.arr("trolley.deck") as number[], [sr, st, sx, sy, sz] = c.arr("trolley.sheave") as number[], [tw, tout, th] = c.arr("trolley.tow") as number[], at = (c.arr("spreader.at") as Vec3)[0], [l0, l1, ly, lt] = c.arr("trolley.landing") as number[], steel: Mesh[] = [], dark: Mesh[] = [];
    for (const s of both) {
      steel.push(slab(k, [x0!, x1!], side(s, y0!, y1!), [z0!, z1!]));
      for (const x of [hb!, hf!]) { steel.push(slab(k, mid(x, hl!), side(s, h0!, h1!), [z1!, hz!])); dark.push(across(k, x, wz!, side(s, w0!, w1!), wr!, n), across(k, x, wz!, side(s, w1!, h0!), c.p("trolley.axle"), c.p("fine.small"))); }
      for (const e of both) dark.push(across(k, at + e * sx!, sz!, mid(s * sy!, st!), sr!, n));
    }
    for (const x of c.arr("trolley.cross") as number[]) steel.push(slab(k, mid(x, w), [-y0!, y0!], [z0!, z1!]));
    steel.push(slab(k, [x0!, x0! + tw!], [y1!, tout!], [z1! - th!, z1!]));
    return [k.part("steel_pale", ...steel), k.part("steel_dark", ...dark), k.part("grating", slab(k, [d0!, d1!], [-y0!, y0!], [z1! - dt!, z1!]), slab(k, [l0!, l1!], [ly!, -y1!], [z1! - lt!, z1!])), k.part("rail_orange", ...(c.arr("trolley.ladders") as number[][]).flatMap(([x, y, from, to]) => ladder(k, [x!, y!, from!], [x!, y!, to!], "x", c.arr("trolley.ladder") as number[])))];
  },
  C_operator_cab: (c) => {
    const { kit: k } = c, { light, glass, dark } = cabin(c), [hx, hy, ht] = c.arr("cab.hanger") as Vec3, top = (c.arr("cab.size") as Vec3)[2], under = (c.arr("trolley.frame") as number[])[4]! - (c.arr("cab.at") as Vec3)[2];
    for (const s of both) for (const e of both) dark.push(slab(k, mid(e * hx, ht), mid(s * hy, ht), [top, under]));
    const [sx0, sx1, sy, sz0, sz1] = c.arr("cab.step") as number[], [ox, , oz] = c.arr("cab.at") as Vec3, wide = (c.arr("cab.size") as Vec3)[1];
    return [k.part("cab_light", ...light), k.part("glass_clear", ...glass), k.part("house_dark", ...dark), k.part("grating", slab(k, [sx0! - ox, sx1! - ox], [sy!, -wide / 2], [sz0! - oz, sz1! - oz]))];
  },
  C_spreader: (c) => {
    const { kit: k } = c, [bx, by, b0, b1] = c.arr("spreader.beam") as number[], [aw, ay, a0, a1] = c.arr("spreader.arm") as number[], off = c.p("spreader.arms"), [ex, e0, e1, ez0, ez1] = c.arr("spreader.end") as number[], [lr, lx, ly, ll] = c.arr("spreader.lock") as number[];
    const [gw, gt, gh] = c.arr("spreader.guide") as number[], [hx, hy, h0, h1] = c.arr("spreader.block") as number[], [pt, px, py] = c.arr("spreader.links") as number[], body: Mesh[] = [], dark: Mesh[] = [], n = c.p("fine.small");
    const [sr, st, sx, sy] = c.arr("trolley.sheave") as number[];
    body.push(slab(k, mid(0, bx!), [-by!, by!], [b0!, b1!]), slab(k, mid(0, hx!), mid(0, hy!), [h0!, h1!]));
    for (const s of both) {
      body.push(slab(k, mid(0, ex!), side(s, e0!, e1!), [ez0!, ez1!]));
      for (const e of both) {
        body.push(slab(k, mid(e * off, aw!), side(s, by!, ay!), [a0!, a1!]), slab(k, side(e, ex! / 2, ex! / 2 + gt!), side(s, e1! - gw!, e1!), [ez0!, ez0! + gh!]));
        dark.push(k.translate(k.cylinder(lr!, ll!, { segments: n }), [e * lx!, s * ly!, 0]), slab(k, mid(e * px!, pt! / 2), mid(s * py!, pt!), [b1!, h0!]), across(k, e * sx!, h1! + sr! / 2, mid(s * sy!, st!), sr! / 2, c.p("fine.round")));
      }
    }
    return [k.part("rail_orange", ...body), k.part("steel_dark", ...dark)];
  },
  C_hoist_ropes: (c) => {
    const { kit: k } = c, [r, half] = c.arr("ropes.wire") as Vec2, [sr, , sx, sy, sz] = c.arr("trolley.sheave") as number[], [x, y, z] = c.arr("spreader.at") as Vec3, from = z + (c.arr("spreader.block") as number[])[3]! + sr!, wires: Mesh[] = [];
    for (const e of both) for (const s of both) for (const f of both) wires.push(rod(k, [x + e * sx! + f * half, y + s * sy!, from], [x + e * sx! + f * half, y + s * sy!, sz! - sr!], r, c.p("fine.small")));
    return k.part("steel_dark", ...wires);
  },
};
