// The station: a flange in the lid that carries a doser and a sensor. Every node stands on the axis of the doser or of the sensor. Of everything hollow that hides something only the
// back half is drawn; the flange, the sensor, its plug and the box on the doser are whole. Sizes: params/station.toml.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Mesh } from "../../../generator/kit.ts";
import type { Vec2, Vec3 } from "../../../generator/math.ts";
import { hex, pierced, polar, TAU, type Corner } from "../../../generator/skin.ts";
import { arc, bar, behind, BIG, cutEdge, HAND, holed, lathe, plate, ring, slab, SMALL, wall } from "./lib/shapes.ts";

const heads = (c: Ctx, r: number, flats: number, high: number, n: number, z: number, drawn = n / 2): Mesh[] => Array.from({ length: drawn }, (_, i) => c.kit.translate(hex(c.kit, flats, high), polar(r, (i + 1 / 2) / n * TAU, z)));
const round = (r: number, [x, y]: Vec2 = [0, 0]): Vec2[] => Array.from({ length: BIG }, (_, i): Vec2 => [x + r * Math.cos(i / BIG * TAU), y + r * Math.sin(i / BIG * TAU)]);
const half = (c: Ctx, name: string) => c.p(name) / 2;

export const components: GroupModule["components"] = {
  C_station_flange(c) {
    const k = c.kit, [, high] = c.arr("flange.plate") as Vec2, [d, s] = c.arr("flange.bore") as Vec2, [r, flats, h] = c.arr("flange.bolts") as Vec3;
    return [k.part("flange_steel", k.translate(pierced(k, round(half(c, "flange.across")), [round(d, [c.p("plan.doser"), 0]), round(s, [c.p("plan.sensor"), 0])], high - c.p("look.gap")), [0, 0, c.p("look.gap")])), k.part("fastener", ...heads(c, r, flats, h, c.p("flange.bolt_count"), high, c.p("flange.bolt_count")))];
  },
  C_doser_tube(c) {
    const k = c.kit, [ri, , z0, z1] = c.arr("doser.tube") as number[], ro = half(c, "doser.across"), floor = c.p("doser.floor");
    return k.part("doser_steel", ...behind(c, plate(k, arc(ri! - c.p("look.gap")), z0!, z0! + floor), ...holed(k, ri!, ro, z0!, z1!, [c.arr("doser.inlet") as Vec2, c.arr("doser.outlet") as Vec2], c.p("doser.posts"))));
  },
  C_oxide_bed(c) {
    const k = c.kit, [ri, , z0, z1] = c.arr("bed.basket") as number[], ro = half(c, "bed.across"), [w, pitch, high] = c.arr("bed.grid") as Vec3, r = c.p("bed.grain"), [dx, dz, y0, y1] = c.arr("bed.rows") as number[], heart = c.p("bed.heart"), [co, ci, c0, c1] = c.arr("bed.collar") as number[], [tube, tx, ty] = c.arr("heater.conduit") as Vec3, g = c.p("look.gap");
    const inner = ri! - g, n = Math.floor(inner / pitch), bars = (z: number) => Array.from({ length: 2 * n + 1 }, (_, i) => { const x = (i - n) * pitch; return slab(k, [x - w / 2, 0, z], [x + w / 2, Math.sqrt(inner ** 2 - (Math.abs(x) + w / 2) ** 2), z + high]); });
    const low = z0! + high + r, rows = Math.floor((z1! - high - r - low) / dz!), one = k.sphere(r, { segments: SMALL / 2 }), grains: Mesh[] = [];
    [y0!, y1!].forEach((y, layer) => { for (let j = 0; j <= rows; j++) { const m = Math.floor((inner - r) / dx!), off = (j + layer) % 2 ? dx! / 2 : 0; for (let i = -m; i <= m; i++) { const x = i * dx! + off; if (Math.hypot(x, y) < inner - r) grains.push(k.translate(one, [x, y, low + j * dz!])); } } });
    const turn = Math.asin(heart / inner), solid = Array.from({ length: SMALL + 1 }, (_, i): Vec2 => { const a = turn + (TAU / 2 - 2 * turn) * i / SMALL; return [inner * Math.cos(a), inner * Math.sin(a)]; });
    const seal = k.translate(pierced(k, cutEdge(arc(co!), [[0, ci!]]), [Array.from({ length: SMALL }, (_, i): Vec2 => [tx + (tube + 2 * g) * Math.cos(i / SMALL * TAU), ty + (tube + 2 * g) * Math.sin(i / SMALL * TAU)])], c1! - c0!), [0, 0, c0!]);
    return [k.part("lead_oxide", ...behind(c, ...grains), plate(k, solid, z0! + high + g, z1! - high - g)), k.part("guard_steel", ...behind(c, wall(k, ri!, ro, z0!, z1!), ...bars(z0!), ...bars(z1! - high), seal))];
  },
  C_doser_heater(c) {
    const k = c.kit, [r, z0, z1] = c.arr("heater.rod") as Vec3, [w, y0, y1, high] = c.arr("heater.bar") as number[], [tube, tx, ty, top] = c.arr("heater.conduit") as number[], g = c.p("look.gap"), e = c.p("look.edge");
    return [k.part("heater_red", ...(c.arr("heater.places") as Vec2[]).map((at) => bar(k, r, z0 + g, z1, at, SMALL, 2 * e))), k.part("guard_steel", slab(k, [-w!, y0!, z0 - high!], [w!, y1!, z0], e), bar(k, tube!, z0 + g, top!, [tx!, ty!], SMALL / 2))];
  },
  C_doser_head(c) {
    const k = c.kit, [r, z0, z1] = c.arr("head.cap") as Vec3, [br, flats, h] = c.arr("head.bolts") as Vec3, [a, b, deep, top] = c.arr("head.box") as number[], [gr, long, gz] = c.arr("head.gland") as Vec3, e = c.p("look.edge");
    return [k.part("flange_steel", ...behind(c, plate(k, arc(r), z0, z1))), k.part("fastener", ...heads(c, br, flats, h, c.p("head.bolt_count"), z1)),
      k.part("box_paint", slab(k, [-a!, 0 + 2 * e, z1 + c.p("look.gap")], [b!, deep!, top!], 2 * e)), k.part("cable_black", k.translate(k.rotate(k.cylinder(gr, long, { segments: SMALL, bevel: e }), [0, 1, 0], -TAU / 4), [-a!, deep! / 2, gz]))];
  },
  C_guard_tube(c) {
    const k = c.kit, [ri, , z0, z1] = c.arr("guard.tube") as number[], ro = half(c, "guard.across");
    return k.part("guard_steel", ...behind(c, plate(k, arc(ri! - c.p("look.gap"), SMALL), z0!, z0! + (ro - ri!)), ...holed(k, ri!, ro, z0!, z1!, c.arr("guard.holes") as Vec2[], c.p("guard.posts"))));
  },
  C_sensor_valve(c) {
    const k = c.kit, [x0, x1, deep] = c.arr("valve.body") as Vec3, [a, b, d, e] = c.arr("valve.floors") as number[], bore = c.p("valve.bore"), [t, right] = c.arr("valve.sides") as Vec2, [ri, ro, top] = c.arr("valve.neck") as Vec3;
    const block = cutEdge([[x1, 0], [x1, deep], [x0, deep], [x0, 0]], [[0, bore]]), pocket: Vec2[] = [[x1, 0], [x1, deep], [x0, deep], [x0, 0], [x0 + t, 0], [x0 + t, deep - t], [x1 - right, deep - t], [x1 - right, 0]];
    return k.part("valve_steel", ...behind(c, plate(k, block, a!, b!), plate(k, pocket, b!, d!), plate(k, block, d!, e!), wall(k, ri, ro, e!, top)));
  },
  C_valve_slide(c) { const [h, deep, z0, z1] = c.arr("valve.slide") as number[], x = c.p("valve.travel"); return c.kit.part("slide_steel", ...behind(c, slab(c.kit, [x - h!, 0, z0!], [x + h!, deep!, z1!], c.p("look.edge")))); },
  C_lead_sensor(c) {
    const k = c.kit, [ri, , z0, z1] = c.arr("sensor.sheath") as number[], ro = half(c, "sensor.across"), [bore, p0, p1] = c.arr("sensor.plug") as Vec3, [col, c0, c1] = c.arr("sensor.collar") as Vec3, [si, so, s0, s1] = c.arr("sensor.seal") as number[], g = c.p("look.gap"), e = c.p("look.edge");
    return [k.part("sheath_steel", ring(k, ri!, ro, z0!, z1!, 0, HAND), ring(k, bore, ri! - g, p0, p1, e), ring(k, ro + g, col, c0, c1)), k.part("seal_ring", ring(k, si!, so!, s0!, s1!)), k.part("box_paint", k.revolve(c.arr("sensor.head") as Vec2[], { segments: HAND }))];
  },
  C_sensor_tip(c) {
    const k = c.kit, [ri, , z0, z1] = c.arr("tip.ceramic") as number[], ro = half(c, "tip.across"), [fr, f0, f1] = c.arr("tip.fill") as Vec3, [wr, w0, w1] = c.arr("tip.wire") as Vec3;
    return [k.part("ceramic", lathe(k, [[0, z0!], [ro, z0!, ro / 3], [ro, z1!], [ri!, z1!], [ri!, z0! + (ro - ri!)], [0, z0! + (ro - ri!)]] as Corner[], SMALL)), k.part("bismuth", bar(k, fr, f0 + c.p("look.gap"), f1, [0, 0], SMALL / 2)), k.part("wire_grey", bar(k, wr, w0, w1, [0, 0], SMALL / 2))];
  },
  C_sensor_plug(c) { const k = c.kit, body = c.arr("plug.body") as Vec2[], [r, top] = c.arr("plug.cable") as Vec2; return [k.part("ceramic", k.revolve(body, { segments: HAND })), k.part("cable_black", bar(k, r, body.at(-1)![1] + c.p("look.gap"), top))]; },
  C_sensor_clamp(c) {
    const k = c.kit, [ri, ro, z0, z1] = c.arr("clamp.ring") as number[], [out, flats, h, y] = c.arr("clamp.bolts") as number[];
    return [k.part("flange_steel", ...behind(c, wall(k, ri!, ro!, z0!, z1!, BIG / 2))), k.part("fastener", ...[-1, 1].map((s) => k.translate(hex(k, flats!, h!), [s * out!, y!, z1!])))];
  },
};
