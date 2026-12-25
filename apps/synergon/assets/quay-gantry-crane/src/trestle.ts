// The trestle (legs, beams, ties, tubes, the apex over the waterside legs) and the girder that hangs in it.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2 } from "../../../generator/math.ts";
import { across, beam, lug, rod, slab, stations } from "./lib/steel.ts";

export const components: GroupModule["components"] = {
  C_trestle: (c) => {
    const { kit: k } = c, half = c.p("rail.gauge") / 2, y = c.p("legs.across"), knees = c.arr("legs.knee") as Vec2, [hx, hy, h0, h1] = c.arr("legs.head") as number[], meet = c.p("legs.meet"), [ux, uy] = c.arr("legs.upper") as Vec2, n = c.p("fine.round");
    const [sx, sy, s0, s1] = c.arr("sill.beam") as number[], [cx, c0, c1] = c.arr("cross.beam") as number[], [gx, gy] = c.arr("cross.saddle") as Vec2, top = (c.arr("girder.box") as number[])[4]!;
    const steel: Mesh[] = [], pins: Mesh[] = [], sides = [1, -1];
    [["legs.waterside", half], ["legs.landside", -half]].forEach(([key, x], i) => {
      const [lx, ly] = c.arr(key as string) as Vec2, at = x as number, knee = knees[i]!;
      steel.push(slab(k, [at - sx! / 2, at + sx! / 2], [-sy! / 2, sy! / 2], [s0!, s1!]), slab(k, [at - cx! / 2, at + cx! / 2], [-y, y], [c0!, c1!]), slab(k, [at - gx / 2, at + gx / 2], [-gy / 2, gy / 2], [top, c0!]));
      for (const s of sides) steel.push(slab(k, [at - lx / 2, at + lx / 2], [s * y - ly / 2, s * y + ly / 2], [s1!, knee]));
    });
    steel.push(slab(k, [half - hx! / 2, half + hx! / 2], [-hy! / 2, hy! / 2], [h0!, h1!]));
    for (const s of sides) steel.push(beam(k, [half, s * y, knees[0] - uy / 2], [half, s * meet, (h0! + h1!) / 2], ux, uy));
    const inner = half - (c.arr("legs.waterside") as Vec2)[0] / 2, outer = -half + (c.arr("legs.landside") as Vec2)[0] / 2, [tw, t0, t1] = c.arr("ties.beam") as number[], [tr, tz] = c.arr("ties.tube") as Vec2, [dr, d0, d1] = c.arr("ties.diagonal") as number[], [kr, kz] = c.arr("ties.knee") as Vec2;
    steel.push(slab(k, [outer, inner], [-y - tw! / 2, -y + tw! / 2], [t0!, t1!]), rod(k, [outer, y, tz], [inner, y, tz], tr, n));
    const [ar, ay, a0, a1] = c.arr("tubes.top") as number[], [br, by, b0, bx, b1] = c.arr("tubes.back") as number[], [tr0, ty, t2, tx, t3] = c.arr("tubes.strut") as number[], [fx, fy, ft] = c.arr("tubes.foot") as number[], rear = half - hx! / 2;
    for (const s of sides) steel.push(rod(k, [outer, s * y, d0!], [inner, s * y, d1!], dr!, n), rod(k, [outer, s * y, kz], [inner, s * y, kz], kr, n), rod(k, [outer, s * y, a0!], [rear, s * ay!, a1!], ar!, n), rod(k, [-half, s * y, b0!], [bx!, s * by!, b1!], br!, n), rod(k, [rear, s * ty!, t2!], [tx!, s * ty!, t3!], tr0!, n));
    for (const x of [bx!, tx!]) steel.push(slab(k, [x - fx! / 2, x + fx! / 2], [-fy! / 2, fy! / 2], [top, top + ft!]));
    // the apex: the forestays' plates and pins, the sheaves of the boom's hoist, the masts
    const [inside, lt, lr] = c.arr("apex.lug") as number[], [st, , , pr] = c.arr("stays.bar") as number[], e = c.p("fine.eye"), [mr, my, mz] = c.arr("apex.mast") as number[], [rr, rt, ry] = c.arr("apex.sheaves") as number[], crown = h1!;
    for (const s of sides) {
      (c.arr("stays.apex") as Vec2[]).forEach(([px, pz], i) => {      // a plate reaches back under the head's middle; one that hangs lower than the head reaches up into it
        const lane = (c.arr("stays.lane") as Vec2[])[i]![0], ly = lane - inside!, from = ly - lt! / 2, to = lane + st!;
        steel.push(k.translate(lug(k, lr!, pr!, half - px, [-lr!, Math.max(lr!, h0! + lt! - pz)], s * ly, lt!, e), [px, 0, pz])); pins.push(across(k, px, pz, s > 0 ? [from, to] : [-to, -from], pr!, e));
      });
      steel.push(k.translate(k.cylinder(mr!, mz! - crown, { segments: c.p("fine.small") }), [half, s * my!, crown]));
      pins.push(across(k, half, crown + rr!, [s * ry! - rt! / 2, s * ry! + rt! / 2], rr!, n));
    }
    steel.push(k.translate(k.cylinder(mr!, mz! - crown, { segments: c.p("fine.small") }), [half, 0, crown]));
    return [k.part("steel_pale", ...steel), k.part("steel_dark", ...pins)];
  },
  C_girder: (c) => {
    const { kit: k } = c, [x0, x1, half, z0, z1] = c.arr("girder.box") as number[], [fy, ft] = c.arr("girder.flange") as Vec2, [ty, tw, th] = c.arr("girder.track") as number[], [rt, rd, rp] = c.arr("girder.rib") as number[];
    const [hx, hz] = c.arr("hinge.at") as Vec2, [cy, ct, cr, back] = c.arr("hinge.cheek") as number[], [pr, p0, p1] = c.arr("hinge.pin") as number[], e = c.p("fine.eye"), body = [slab(k, [x0!, x1!], [-half!, half!], [z0!, z1!]), slab(k, [x0!, x1!], [-fy, fy], [z0! - ft, z0!])], pins: Mesh[] = [], tracks: Mesh[] = [];
    for (const s of [1, -1]) {
      body.push(k.translate(lug(k, cr!, pr!, -back!, [-2 * cr!, z1! - hz], s * cy!, ct!, e), [hx, 0, hz]));
      pins.push(across(k, hx, hz, s > 0 ? [p0!, p1!] : [-p1!, -p0!], pr!, e));
      tracks.push(slab(k, [x0!, x1!], [s * ty! - tw! / 2, s * ty! + tw! / 2], [z0!, z0! + th!]));
      if (c.p("fine.detail")) for (const x of stations(x0!, x1! - back!, rp!)) body.push(slab(k, [x - rt! / 2, x + rt! / 2], s > 0 ? [half!, half! + rd!] : [-half! - rd!, -half!], [z0!, z1!]));
    }
    return [k.part("boom_yellow", ...body), k.part("steel_dark", ...pins, ...tracks)];
  },
};
