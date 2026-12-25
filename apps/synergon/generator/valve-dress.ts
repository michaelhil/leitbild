// What valves and their actuators carry outside: a hand wheel, a motor held by its long bolts, a box of sheet with its door, a bolted
// cover, conduits from one to the other, nameplates, a level glass, a breather; and what turns inside: the pack of a motor, toothed wheels, a worm. What pumps and motors share with them (glands, terminal
// box, ribs, lifting eye) is in machine-dress.ts. Every size and count comes in as an argument, in metres; no machine is named.
// Built about z or standing on z = 0 unless it says otherwise: who calls lays it where it belongs.
import type { Kit, Mesh } from "./kit.ts";
import type { Vec2, Vec3 } from "./math.ts";
import { arcBlock } from "./lattice.ts";
import { ribs } from "./machine-dress.ts";
import { type Corner, Skin, TAU, aim, around, bends, hex, pipe, polar, ringOf, rounded, turned } from "./skin.ts";

const X: Vec3 = [1, 0, 0];
/** Painted or cast iron, and the small bright parts on it, for two materials. */
export interface Dressed { body: Mesh; small: Mesh }

/** A hand wheel about z, the back of its hub at z = 0: `r` to the outside of its rim, `bar` the rim across, `dish` how far the rim stands
 *  before the middle of the hub; and on the rim a grip that turns, `grip` long (the small part). */
export function handWheel(k: Kit, o: { r: number; bar: number; dish: number; hub: number; high: number; bore: number; spokes: number; grip: number }): Dressed {
  const { r, bar, dish, hub, high, bore, spokes, grip } = o, mid = r - bar / 2, z = high / 2 + dish;
  const rim = turned(k, Array.from({ length: 12 }, (_, i): Vec2 => [mid + bar / 2 * Math.cos(i / 12 * TAU), z + bar / 2 * Math.sin(i / 12 * TAU)]), 64);
  const boss = turned(k, rounded([[bore, 0], [hub, 0, hub / 6], [hub, high, hub / 6], [bore, high]]), 32), from: Vec3 = [(bore + hub) / 2, 0, high / 2], to: Vec3 = [mid - from[0], 0, dish];
  const arms = around(k, aim(k, k.cylinder(bar * 0.42, Math.hypot(...to), { segments: 12, radiusTop: bar * 0.34 }), from, to), spokes);
  const at = polar(mid, TAU / spokes / 2, z), t = bar * 0.55;
  const handle = k.translate(turned(k, rounded([[0, 0], [t / 2, 0], [t / 2, grip / 8], [t * 0.8, grip / 4, t / 3], [t, grip * 0.8, t / 2], [t / 2, grip, t / 3], [0, grip]]), 16), at);
  return { body: k.merge(rim, boss, arms), small: handle };
}

/** A motor along z, its flange at z = 0, its end at `long`: flange and end shield `d` across and `shield` thick, between them the shell with
 *  its ribs, `high` lower; `rods` long bolts through both with their nuts (the small parts), and the cowl of the fan at the end. Solid, or with
 *  `inside` hollow: how thick its shell is, and the radius of the hole for the shaft in both shields. */
export function motorBody(k: Kit, o: { d: number; long: number; shield: number; high: number; ribs: number; rib: number; rods: number; flats: number; inside?: { wall: number; hole: number } }): Dressed {
  const { d, long, shield, high, rib, rods, flats } = o, r = d / 2, shell = r - high, cowl = long - shield * 2, e = high / 4;
  const skin: Corner[] = [[r, 0, e], [r, shield, e], [shell, shield], [shell, cowl - shield], [r, cowl - shield, e], [r, cowl, e], [r - high / 3, cowl], [r - high / 3, long, high], [0, long]], q = o.inside;
  const hollow: Corner[] = q ? [[0, long - q.wall / 2], [r - high / 3 - q.wall / 2, long - q.wall / 2, high / 2], [r - high / 3 - q.wall / 2, cowl], [q.hole, cowl], [q.hole, cowl - shield], [shell - q.wall, cowl - shield], [shell - q.wall, shield], [q.hole, shield], [q.hole, 0]] : [[0, 0]];
  const profile = turned(k, rounded([...hollow, ...skin]), 48);
  const step = TAU / rods, near = (a: number) => { const q = ((a % step) + step) % step; return Math.min(q, step - q); };
  const fins = ribs(k, { n: o.ribs, r: shell, high: high * 0.8, t: rib, z0: shield - e, z1: cowl - shield + e, sink: high / 6 }, (a) => near(a) > (high + rib) / r / 2);
  const bolt = k.merge(k.translate(k.cylinder(high / 4, cowl - shield * 2, { segments: 12 }), [r - high / 2, 0, shield]), k.translate(hex(k, flats, flats / 2), [r - high / 2, 0, shield]), k.translate(hex(k, flats, flats / 2), [r - high / 2, 0, cowl - shield - flats / 2]));
  return { body: k.merge(profile, fins), small: around(k, bolt, rods) };
}

/** What is inside such a motor, about z: the pack of the stator from `z0` to `z1` in a shell of the inner radius `shell`, the heads of its winding,
 *  `head` long at both ends, the rotor in the bore, and the shaft from `s0` to `s1`. `air` is the gap round the rotor. */
export function motorInside(k: Kit, o: { shell: number; bore: number; air: number; z0: number; z1: number; head: number; shaft: number; s0: number; s1: number }): { stator: Mesh; winding: Mesh; rotor: Mesh; shaft: Mesh } {
  const { shell, bore, air, z0, z1, head, shaft, s0, s1 } = o, deep = shell - bore, ends = (a: number, b: number) => ringOf(k, bore + deep / 6, shell - deep / 3, a, b, 48, deep / 8);
  return { stator: ringOf(k, bore, shell - air, z0, z1, 48), winding: k.merge(ends(z0 - head, z0 - air / 2), ends(z1 + air / 2, z1 + head)), rotor: ringOf(k, shaft + air / 2, bore - air, z0, z1, 48), shaft: k.translate(k.cylinder(shaft, s1 - s0, { segments: 24, bevel: shaft / 8 }), [0, 0, s0]) };
}

/** A wheel with straight teeth about z, from z = 0 up: `r` where its teeth meet those of the other, `up` and `down` how far they go beyond it and
 *  below it, `play` between two teeth that meet, `bore` its hole. A tooth stands at the angle `start`. */
export function toothed(k: Kit, o: { r: number; up: number; down: number; play: number; teeth: number; wide: number; bore: number; start?: number }): Mesh {
  const { r, up, down, play, teeth, wide, bore } = o, step = TAU / teeth, slope = Math.tan(Math.PI / 9), half = step / 4 - play / 2 / r, crest = half - up * slope / r, root = half + down * slope / r, s = new Skin();
  const row = (z: number) => s.loop(Array.from({ length: teeth }, (_, i) => { const a = (o.start ?? 0) + i * step; return [polar(r - down, a - root, z), polar(r + up, a - crest, z), polar(r + up, a + crest, z), polar(r - down, a + root, z)]; }).flat());
  const a = row(0), b = row(wide), low = s.circle(bore, 0, 48), high = s.circle(bore, wide, 48);
  s.strip(a, b); s.zip(low, a); s.zip(high, b); s.strip(low, high);
  return s.solid(k, 35);
}

/** The thread of a worm about z, right hand, its middle at z = 0 and `long` in all: `r` where it meets the teeth of its wheel, `up` and `down`
 *  beyond and below; `lead` from one turn to the next. At z = 0 its crest looks towards the angle `start`. */
export function wormThread(k: Kit, o: { r: number; up: number; down: number; lead: number; long: number; start: number }): Mesh {
  const { r, up, down, lead, long, start } = o, n = 24, rows = Math.round(long / 2 / lead * n), s = new Skin();
  // every row lies one point further round than the last: so the lines of the net run along the thread
  const at = (turn: number) => { const d = Math.abs(((turn % n) + n * 3 / 2) % n - n / 2); return d <= n / 6 ? r + up : d >= n / 3 ? r - down : r + up - (up + down) * (d - n / 6) / (n / 6); };
  const rings = Array.from({ length: rows * 2 + 1 }, (_, i) => s.loop(Array.from({ length: n }, (_, q) => polar(at(i - rows - q), start + q / n * TAU, (i - rows) * lead / n))));
  for (let i = 0; i < rows * 2; i++) s.strip(rings[i]!, rings[i + 1]!);
  s.fan(rings[0]!, [0, 0, -rows * lead / n]); s.fan(rings.at(-1)!, [0, 0, rows * lead / n]);
  return s.solid(k, 40);
}

/** A closed box of sheet with rounded edges, hollow, standing on z = 0. */
export function sheetBox(k: Kit, long: number, deep: number, high: number, corner: number, wall: number): Mesh {
  const of = (t: number) => k.translate(k.roundedBox(long - 2 * t, deep - 2 * t, high - 2 * t, corner - t, { segments: 4, bevel: (corner - t) / 3 }), [0, 0, t]), m = of(wall);
  return k.merge(of(0), { ...m, normals: m.normals.map((x) => -x), indices: m.indices.map((_, i, all) => all[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]!) });
}

/** The door of a cabinet: upright, its back at y = 0 and looking towards -y, its foot at z = 0. `hinges` barrels, `hinge` across, on its edge at
 *  -x, and `locks` that a key turns by a quarter near its edge at +x (both the small parts). */
export function cabinetDoor(k: Kit, o: { wide: number; high: number; thick: number; corner: number; hinges: number; hinge: number; locks: number; lock: number }): Dressed {
  const { wide, high, thick, corner, hinges, hinge, locks, lock } = o, body = k.translate(k.rotate(k.roundedBox(wide, high, thick, corner, { segments: 4, bevel: thick / 3 }), X, Math.PI / 2), [0, 0, high / 2]);
  const barrel = k.cylinder(hinge / 2, hinge * 5, { segments: 12, bevel: hinge / 8 }), up = (i: number, n: number) => high * (i + 1 / 2) / n;
  const key = aim(k, k.merge(k.cylinder(lock / 2, lock / 6, { segments: 24, bevel: lock / 24 }), k.translate(k.box(lock * 0.7, lock / 5, lock / 5, { bevel: lock / 30 }), [0, 0, lock / 6])), [0, 0, 0], [0, -1, 0]);
  return { body, small: k.merge(...Array.from({ length: hinges }, (_, i) => k.translate(barrel, [-wide / 2, -thick / 2, up(i, hinges) - hinge * 2.5])), ...Array.from({ length: locks }, (_, i) => k.translate(key, [wide / 2 - lock * 0.8, -thick, up(i, locks)]))) };
}

/** A cover held by bolts, standing on z = 0: a rim `wide` and `deep`, `rim` thick, and on it a raised middle up to `high`; bolts of `flats`
 *  along its edge, `along` on the long sides and `across` on the short ones (the small parts). */
export function boltedCover(k: Kit, o: { wide: number; deep: number; rim: number; high: number; corner: number; flats: number; along: number; across: number }): Dressed {
  const { wide, deep, rim, high, corner, flats, along, across } = o, u = wide / 2 - flats * 0.8, v = deep / 2 - flats * 0.8, head = k.translate(hex(k, flats, flats * 0.6), [0, 0, rim]);
  const places: Vec3[] = [...Array.from({ length: along }, (_, i) => -u + 2 * u * i / (along - 1)).flatMap((x): Vec3[] => [[x, v, 0], [x, -v, 0]]), ...Array.from({ length: across - 2 }, (_, i) => -v + 2 * v * (i + 1) / (across - 1)).flatMap((y): Vec3[] => [[u, y, 0], [-u, y, 0]])];
  const body = k.merge(k.roundedBox(wide, deep, rim, corner, { segments: 4, bevel: rim / 5 }), k.translate(k.roundedBox(wide - flats * 3.4, deep - flats * 3.4, high - rim, corner, { segments: 4, bevelTop: (high - rim) / 3 }), [0, 0, rim]));
  return { body, small: k.merge(...places.map((p) => k.translate(head, p))) };
}

/** A conduit along a line with its corners bent by `bend`: the tube, `d` across, and a nut of `flats` over each of its ends (the small parts),
 *  which stands a twentieth of its height beyond the end. */
export function conduit(k: Kit, path: Vec3[], d: number, bend: number, flats: number, seg = 16): Dressed {
  const line = path.length > 2 ? bends(path, bend, 5) : path, high = flats * 0.6, out = high / 20;
  const nut = (at: Vec3, next: Vec3) => { const v = next.map((x, i) => x - at[i]!) as Vec3, l = Math.hypot(...v); return aim(k, hex(k, flats, high), at.map((x, i) => x - v[i]! / l * out) as Vec3, v); };
  return { body: pipe(k, line, d / 2, d * 0.42, seg), small: k.merge(nut(path[0]!, path[1]!), nut(path.at(-1)!, path.at(-2)!)) };
}

/** A nameplate: upright, its back at y = 0 and looking towards -y, its middle at the origin: the plate, and `rows` lines on it that stand for
 *  writing (the small parts). */
export function nameplate(k: Kit, wide: number, high: number, thick: number, rows: number): Dressed {
  const row = high / (rows + 1), line = (i: number) => { const long = wide * (i % 2 ? 0.55 : 0.78); return k.translate(k.box(long, thick / 2, row * 0.4), [(long - wide * 0.78) / 2, -thick * 5 / 4, high / 2 - (i + 1) * row - row * 0.2]); };
  return { body: k.translate(k.box(wide, thick, high, { bevel: thick / 4 }), [0, -thick / 2, -high / 2]), small: k.merge(...Array.from({ length: rows }, (_, i) => line(i))) };
}
/** The same on a round body about z of the radius `r`, its middle at z = 0 and at the angle `turn`. */
export function roundPlate(k: Kit, r: number, turn: number, wide: number, high: number, thick: number, rows: number): Dressed {
  const a = wide / r / 2, row = high / (rows + 1), line = (i: number) => { const long = i % 2 ? 0.55 : 0.78, z = high / 2 - (i + 1) * row; return arcBlock(r + thick, r + thick * 3 / 2, z - row / 5, z + row / 5, turn - a * 0.78, turn - a * 0.78 + 2 * a * long, 6); };
  return { body: arcBlock(r, r + thick, -high / 2, high / 2, turn - a, turn + a, 8), small: k.merge(...Array.from({ length: rows }, (_, i) => line(i))) };
}

/** A level glass: upright, its back at y = 0 and looking towards -y, its foot at z = 0: the frame, and the glass in it (the small part). */
export function levelGlass(k: Kit, wide: number, deep: number, high: number): Dressed {
  return { body: k.translate(k.box(wide, deep, high, { bevel: deep / 4 }), [0, -deep / 2, 0]), small: k.translate(k.box(wide * 0.36, deep / 4, high * 0.76, { bevel: deep / 16 }), [0, -deep * 9 / 8, high * 0.12]) };
}

/** A breather with its cap, standing on z = 0: `d` across the cap, `high` over all. */
export const breather = (k: Kit, d: number, high: number): Mesh => turned(k, rounded([[0, 0], [d / 3, 0], [d / 3, high / 2], [d / 2, high / 2], [d / 2, high * 0.8, d / 16], [d / 3, high, d / 16], [0, high]]), 32);

/** A clip that holds a tube along z of the radius `r` against what lies towards -x: a band `wide` high, `t` thick, and its foot that reaches to `-to`. */
export const clip = (k: Kit, r: number, to: number, wide: number, t: number): Mesh => k.merge(turned(k, [[r, 0], [r + t, 0], [r + t, wide], [r, wide]], 20), k.translate(k.box(to - r - t / 2, wide, wide, { bevel: t / 4 }), [-(to + r + t / 2) / 2, 0, 0]));
