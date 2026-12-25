// Inside the wheelhouse: a floor covering, the island between the two steering places and, at each place, two high-backed chairs on
// pedestals, a desk between them and one outside each, the low desk under the sill with three leaning screens, and the box overhead with
// its indicators. Place 1 looks towards end 1 and is drawn; place 2 is the same turned half round. The four thruster levers turn about the
// ship's Z and keep the ship's directions at both places, so that their white noses show where the thrust goes.
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";
import type { Kit, Mesh } from "../../../generator/kit.ts";
import { block, ends, post, type Six, type Vec3 } from "./lib/plain.ts";
import { planAt } from "./wheelhouse.ts";

type Vec2 = [number, number];
/** What is drawn, by colour: dark bodies, lighter edges and metal, screens, the red of the emergency stops. */
interface Parts { black: Mesh[]; edge: Mesh[]; screen: Mesh[]; red: Mesh[] }
const none = (): Parts => ({ black: [], edge: [], screen: [], red: [] });

/** A body of one outline [along, up] from one place aside to another: desks, wedges, plates on a slope. */
const across = (k: Kit, outline: Vec2[], y0: number, y1: number, bevel = 0): Mesh => k.prism(outline.map(([x, z]): Vec3 => [x, y1, z]), outline.map(([x, z]): Vec3 => [x, y0, z]), { bevel });
/** A plate on a slope that is seen from the side: from one point [along, up] to another, `thick` proud of it on the left of that way,
 *  `margin` inside its ends and sides. */
function onSlope(k: Kit, [a, b]: Vec2[], y0: number, y1: number, thick: number, margin: number): Mesh {
  const long = Math.hypot(b![0] - a![0], b![1] - a![1]), u: Vec2 = [(b![0] - a![0]) / long, (b![1] - a![1]) / long], n: Vec2 = [-u[1] * thick, u[0] * thick];
  const p: Vec2 = [a![0] + u[0] * margin, a![1] + u[1] * margin], q: Vec2 = [b![0] - u[0] * margin, b![1] - u[1] * margin];
  return across(k, [p, q, [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]], y0 + margin, y1 - margin);
}
/** A screen on a slope: its frame, and the dark glass a little proud of it. */
function screenOn(c: Ctx, into: Parts, line: Vec2[], y0: number, y1: number, margin = 0): void {
  const [, frame, glass, width] = c.arr("desk.screen") as number[];
  into.edge.push(onSlope(c.kit, line, y0, y1, frame!, margin)); into.screen.push(onSlope(c.kit, line, y0, y1, glass!, margin + width!));
}
/** A field of buttons on a level top: [from along, from aside, how many along, how many aside, from one to the next, a button's size]. */
const field = (k: Kit, [x, y, nx, ny, pitch, size]: number[], z: number, high: number): Mesh[] =>
  Array.from({ length: nx! * ny! }, (_, i) => { const a = x! + (i % nx!) * pitch!, b = y! + Math.floor(i / nx!) * pitch!; return block(k, [a, a + size!, b, b + size!, z, z + high]); });
/** A cabinet on the floor: a plinth set in, the body, a rim of the lighter colour that stands out a little, and a dark top plate that ends at `top`. */
function cabinet(c: Ctx, into: Parts, [x0, x1, y0, y1]: number[], deck: number, top: number): void {
  const k = c.kit, [kick, toe, rim, lip, plate, inset, bevel] = c.arr("desk.build") as number[], under = top - plate! - rim!;
  into.black.push(block(k, [x0! + toe!, x1! - toe!, y0! + toe!, y1! - toe!, deck, deck + kick!]), block(k, [x0!, x1!, y0!, y1!, deck + kick!, under], bevel),
    block(k, [x0! + inset!, x1! - inset!, y0! + inset!, y1! - inset!, top - plate!, top]));
  into.edge.push(block(k, [x0! - lip!, x1! + lip!, y0! - lip!, y1! + lip!, under, top - plate!], bevel));
}
/** A chair: a round foot and a column, the cushion with its middle at [x, y], and a high back that leans and narrows. */
function chair(c: Ctx, into: Parts, x: number, y: number, floor: number, deck: number): void {
  const k = c.kit, [deep, wide, pad] = c.arr("chair.box") as number[], [seat, thick, round] = c.arr("chair.seat") as number[];
  const [foot, plate, stem] = c.arr("chair.stand") as number[], n = c.p("chair.sides"), top = floor + seat!;
  into.edge.push(k.translate(k.cylinder(foot!, plate!, { segments: n, bevel: plate! / 3 }), [x, y, deck]), post(k, stem!, deck + plate!, top - pad!, n, [x, y]));
  into.black.push(k.translate(k.roundedBox(deep!, wide!, pad!, round!, { bevel: pad! / 4, segments: 3 }), [x, y, top - pad!]));
  into.black.push(k.loft((c.arr("chair.back") as number[][]).map(([up, back, part]) =>
    k.ring(k.roundedRectOutline(thick!, wide!, round!, 2), [x - deep! / 2 + thick! / 2 - back!, y, top + up!], { scale: [1, part!] }))));
}
/** A thruster lever about its joint on the desk's top: a round foot and a stem, a grip that lies along +X at nought with a white nose, and a white
 *  strip on the foot under the nose. */
const lever = (c: Ctx) => {
  const k = c.kit, [boss, high, stem] = c.arr("lever.size") as number[], n = c.p("lever.sides");
  const [wide, proud, sunk] = c.arr("lever.strip") as number[], [m0, m1] = c.arr("lever.mark") as Vec2, steps = Math.round(n / 3);
  const on = (a: number, r = boss!): Vec2 => [r * Math.cos(a), r * Math.sin(a)], forward = (m: Mesh) => k.translate(k.rotate(m, [0, 1, 0], Math.PI / 2), [0, 0, high!]);
  const low = c.p("lever.tilt"), last = Math.PI / 3, body = k.revolve([[0, 0], on(low), on((low + last) / 2), on(last), [stem!, Math.sqrt(boss! * boss! - stem! * stem!)], [stem!, high!], [0, high!]], { segments: n });
  const strip = k.loft(Array.from({ length: steps + 1 }, (_, i): Vec3[] => {
    const a = m0 + (m1 - m0) * i / steps, [x0, z0] = on(a, boss! - sunk!), [x1, z1] = on(a, boss! + proud!), w = wide! / 2;
    return [[x0, -w, z0], [x1, -w, z1], [x1, w, z1], [x0, w, z0]];
  }));
  return [k.part("desk_black", body, forward(k.revolve(c.arr("lever.grip") as Vec2[], { segments: n }))), k.part("mark_white", strip, forward(k.revolve(c.arr("lever.nose") as Vec2[], { segments: n })))];
};

export const components: GroupModule["components"] = {
  C_bridge: (c) => {
    const k = c.kit, [, , floor, roof] = c.arr("pod.box") as number[], [cover, gap] = c.arr("inside.cover") as Vec2;
    const deck = floor! + cover, top = c.p("desk.top"), [d0, d1] = c.arr("desk.along") as Vec2, [ex, ey] = c.arr("eye.at") as number[];
    const one = none(), both = none(), round = c.p("desk.sides");
    // place 1: the two chairs, the desks beside them, and on those the small screens, the fields of buttons and the emergency stops
    for (const y of [ey!, -ey!]) chair(c, one, ex!, y, floor!, deck);
    for (const [y0, y1] of c.arr("desk.across") as Vec2[]) cabinet(c, one, [d0, d1, y0, y1], deck, top);
    const [rise] = c.arr("desk.screen") as number[];
    for (const [x0, x1, y0, y1] of c.arr("desk.small") as number[][]) {
      one.black.push(across(k, [[x0!, top], [x1!, top], [x1!, top + rise!]], y0!, y1!)); screenOn(c, one, [[x0!, top], [x1!, top + rise!]], y0!, y1!);
    }
    for (const f of c.arr("desk.fields") as number[][]) one.edge.push(...field(k, f, top, c.p("desk.button")));
    const [collar, low, knob, tall] = c.arr("desk.stop") as number[];
    for (const [x, y] of c.arr("desk.stops") as Vec2[]) { one.edge.push(post(k, collar!, top, top + low!, round, [x, y])); one.red.push(post(k, knob!, top + low!, top + low! + tall!, round, [x, y])); }
    // the desk under the sill: a leaning face with the three screens, a cap of the lighter colour at the sill's height, a rail to hold on to
    const [f0, f1, g0, g1, , sill] = c.arr("desk.front") as number[], [begin, level, cap, bevel] = c.arr("desk.slope") as number[], face: Vec2[] = [[f0!, floor! + begin!], [f1! - level!, sill! - cap!]];
    one.black.push(across(k, [[f0!, deck], [f1!, deck], [f1!, sill! - cap!], face[1]!, face[0]!], g0!, g1!, bevel));
    one.edge.push(block(k, [f1! - level!, f1!, g0!, g1!, sill! - cap!, sill!]));
    for (const [y0, y1] of c.arr("desk.big") as Vec2[]) screenOn(c, one, face, y0, y1, cap);
    const [off, up, thin, set] = c.arr("desk.rail") as number[], rz = floor! + up!;
    one.edge.push(k.tubePath([[f0!, g0! + set!, rz], [f0! - off!, g0! + set!, rz], [f0! - off!, g1! - set!, rz], [f0!, g1! - set!, rz]], thin!, { segments: round / 2 }));
    // overhead: a box that hangs from the ceiling, its face looking down at the seats, with four round indicators and two small screens
    const [o0, o1, p0, p1, q0, q1] = c.arr("overhead.box") as number[], [slant, h0, h1, inset, broken] = c.arr("overhead.hang") as number[], [thick, , lining] = c.arr("pod.roof") as number[];
    const looks: Vec2[] = [[o0! + slant!, q0!], [o0!, q1!]], mid: Vec2 = [(looks[0]![0] + looks[1]![0]) / 2, (looks[0]![1] + looks[1]![1]) / 2];
    const turn = Math.atan2(looks[0]![1] - looks[1]![1], looks[1]![0] - looks[0]![0]);
    one.black.push(across(k, [looks[0]!, [o1!, q0!], [o1!, q1!], looks[1]!], p0!, p1!, broken), block(k, [h0!, h1!, p0! + inset!, p1! - inset!, q1!, roof! - thick! - lining!]));
    const [dr, dh, rim, proud, pin] = c.arr("overhead.dial") as number[], sides = c.p("overhead.sides"), needles = c.arr("overhead.needles") as number[];
    (c.arr("overhead.dials") as number[]).forEach((y, i) => {
      const put = (m: Mesh) => k.translate(k.rotate(m, [0, 1, 0], turn), [mid[0], y, mid[1]]), long = dr! - rim! - rim!;
      one.edge.push(put(k.cylinder(dr!, dh!, { segments: sides })), put(k.translate(k.rotate(k.translate(k.box(long, pin!, proud!), [long / 2, 0, 0]), [0, 0, 1], needles[i]!), [0, 0, dh! + proud!])));
      one.screen.push(put(k.cylinder(dr! - rim!, dh! + proud!, { segments: sides })));
    });
    for (const [y0, y1] of c.arr("overhead.screens") as Vec2[]) screenOn(c, one, looks, y0, y1, cap);
    // the island between the places: a cabinet, the lamp panel's switches on a dark plate, and a light mat on each half
    const isle = c.arr("desk.island") as number[], [under, plate] = c.arr("island.top") as Vec2, flat = isle[5]! - under;
    cabinet(c, both, isle, deck, flat);
    both.screen.push(block(k, [...(c.arr("island.panel") as number[]), flat, flat + plate] as unknown as Six));
    for (const f of c.arr("island.fields") as number[][]) both.edge.push(...field(k, f, flat + plate, under - plate));
    for (const m of c.arr("island.mats") as number[][]) both.edge.push(block(k, [...m, flat, flat + plate] as unknown as Six));
    const wood = k.translate(k.extrude(planAt(c, floor!, c.p("pod.wall") + gap), cover), [0, 0, floor!]);
    return [k.part("desk_black", ...both.black, ...ends(k, ...one.black)), k.part("desk_edge", ...both.edge, ...ends(k, ...one.edge)), k.part("screen_black", ...both.screen, ...ends(k, ...one.screen)),
      k.part("stop_red", ...ends(k, ...one.red)), k.part("floor_wood", wood)];
  },
  C_lever_1_a: lever, C_lever_1_b: lever, C_lever_2_a: lever, C_lever_2_b: lever,
};
