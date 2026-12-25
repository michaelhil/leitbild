// The outboard engine: clamp bracket on the transom, swivel bracket that tilts on it, engine and drive that turn in it, propeller.
import type { GroupModule } from "../../../generator/assemble.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { softBox } from "../../../generator/panels.ts";
import { propeller } from "../../../generator/rotor.ts";
import { rounded, turned, TAU, type Corner } from "../../../generator/skin.ts";

export const components: GroupModule["components"] = {
  C_clamp_bracket: (c) => {
    const { kit } = c, [inner, thick, plate, low, high, boss] = c.arr("engine.clamp") as number[], pivot = c.arr("engine.pivot") as Vec3, n = c.p("fine.round"), lean = -c.p("hull.transom_lean");
    const side = kit.rotate(kit.translate(kit.rotate(kit.extrude(c.arr("engine.cheek") as Vec2[], thick!), [1, 0, 0], TAU / 4), [0, inner! + thick!, 0]), [0, 1, 0], lean);
    const between = kit.rotate(kit.translate(kit.box(plate!, 2 * inner!, low! - high!), [-plate! / 2, 0, -low!]), [0, 1, 0], lean), pin = kit.translate(kit.rotate(kit.cylinder(boss!, thick! / 2, { segments: n }), [1, 0, 0], -TAU / 4), [pivot[0], inner! + thick!, pivot[2]]);
    return kit.part("engine_leg", side, kit.mirrorY(side), between, pin, kit.mirrorY(pin));
  },
  C_swivel_bracket: (c) => {
    const { kit } = c, [tube, long, high, half, r, down, up] = c.arr("engine.swivel") as number[], inner = (c.arr("engine.clamp") as number[])[0]!, axis = c.arr("engine.steer_axis") as Vec3, n = c.p("fine.round");
    return kit.part("engine_leg", kit.translate(kit.rotate(kit.cylinder(tube!, 2 * inner, { segments: n }), [1, 0, 0], TAU / 4), [0, inner, 0]), kit.translate(kit.box(long!, 2 * half!, 2 * high!), [-long! / 2, 0, -high!]), kit.translate(kit.cylinder(r!, down! + up!, { segments: n }), [axis[0], 0, -down!]));
  },
  C_drive_unit: (c) => {
    const { kit } = c, n = c.p("fine.round"), [p0, p1, ph, pl, pu, pe] = c.arr("engine.pan") as number[], [nr, n0, n1] = c.arr("engine.neck") as Vec3, [f0, f1, fh, fl, fu] = c.arr("engine.foot") as number[];
    const [a0, a1, ah, az, at, ar] = c.arr("engine.plate") as number[], [nose, shaft] = c.arr("engine.shaft") as Vec2, oval = kit.ellipseOutline(1, 1, 2 * n);
    const leg = kit.loft((c.arr("engine.leg") as number[][]).map(([z, x, rx, ry]) => kit.ring(oval, [x!, 0, z!], { scale: [rx!, ry!] })).reverse(), { crease: c.p("fine.crease") });
    const plate = kit.translate(kit.extrude(rounded([[a0!, -ah!, ar], [a1!, -ah!, ar! / 2], [a1!, ah!, ar! / 2], [a0!, ah!, ar]] as Corner[]), at!), [0, 0, az!]);
    const gear = kit.translate(kit.rotate(turned(kit, c.arr("engine.case") as Vec2[], n), [0, 1, 0], -TAU / 4), [nose, 0, shaft]), thick = c.p("engine.skeg_thick");
    const skeg = kit.translate(kit.rotate(kit.extrude(c.arr("engine.skeg") as Vec2[], thick), [1, 0, 0], TAU / 4), [0, thick / 2, 0]);
    return kit.part("engine_leg", kit.translate(softBox(p1! - p0!, 2 * ph!, pu! - pl!, pe!), [(p0! + p1!) / 2, 0, pl!]), kit.translate(kit.cylinder(nr, n1 - n0, { segments: n }), [0, 0, n0]), kit.translate(kit.box(f1! - f0!, 2 * fh!, fu! - fl!), [(f0! + f1!) / 2, 0, fl!]), leg, plate, gear, skeg);
  },
  C_cowl: (c) => {
    const { kit } = c, [x0, x1, half, top, e] = c.arr("engine.cowl") as number[], low = (c.arr("engine.pan") as number[])[4]!, [up, high, out] = c.arr("engine.band") as Vec3, at = (z: number): Vec3 => [(x0! + x1!) / 2, 0, z];
    return [kit.part("engine_dark", kit.translate(softBox(x1! - x0!, 2 * half!, top! - low, e!, 4), at(low))), kit.part("engine_band", kit.translate(kit.extrude(rounded([[x0! - out, -half! - out, e! + out], [x1! + out, -half! - out, e! + out], [x1! + out, half! + out, e! + out], [x0! - out, half! + out, e! + out]] as Corner[]), high), [0, 0, low + up]))];
  },
  C_propeller: (c) => {
    const { kit } = c, r = c.p("propeller.across") / 2, pitch = c.p("propeller.pitch"), [hr, hl, back] = c.arr("propeller.hub") as Vec3, n = c.p("fine.round"), rows = (c.arr("propeller.blade") as number[][]).map((b) => b.map((v) => v * r));
    // the helper's propeller turns about z with its first blade along x and pushes along z; ours turns about x and pushes ahead, right-handed: its own z points
    // ahead. The hub reaches aft from the joint.
    const { blades } = propeller(kit, { stations: rows.map(([out, chord, thick, behind]) => [out!, chord!, thick!, behind!] as const), pitch: rows.map(([out]) => Math.atan(pitch / (TAU * out!))), bolt: 0, off: [0, 0, 0], hang: 0, tip: 0, way: 1, points: c.p("propeller.points"), soft: 2 });
    const aft = (m: Parameters<typeof kit.rotate>[0]) => kit.rotate(m, [0, 1, 0], -TAU / 4);
    return kit.part("propeller_bright", aft(kit.cylinder(hr, hl, { segments: n, bevel: hr / 5 })), ...blades.map((b) => kit.translate(kit.rotate(b, [0, 1, 0], TAU / 4), [-back, 0, 0])));
  },
};
