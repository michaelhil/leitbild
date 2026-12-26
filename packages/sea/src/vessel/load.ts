// How a ship floats with what it carries: how deep, how far down by the head or the stern, how far over to a side, how stiffly it stands and how slowly it rolls. From
// weights, each at its place, and from the ship's own table of what its hull displaces at each draught (every ship carries one). The law of motion (law.ts) then has a
// heavier ship gather way and lose it more slowly (`laden`).
// Places are metres ahead of the middle of the ship's length, to port and above the keel; angles are radians: heel to starboard and trim by the head are above nought.
import type { Figures } from "./law.ts";

export interface Weight { readonly mass: number; readonly ahead: number; readonly port: number; readonly up: number }
/** The ship's table, a list for each quantity and an entry for each draught, rising: draught, m; displacement, kg; the metacentre above the keel, across and along, m; the
 *  middle of the water it displaces and the middle of its waterline, both m ahead of amidships. */
export interface Table { readonly draught: readonly number[]; readonly displacement: readonly number[]; readonly metacentre: readonly number[]; readonly "metacentre-along": readonly number[]; readonly buoyancy: readonly number[]; readonly flotation: readonly number[] }
export interface Hull { /** Between perpendiculars, m. */ readonly between: number; readonly width: number }
/** `draught`: amidships, m; `aft` and `fore`: at the perpendiculars. `centre`: of all weight above the keel, m. `stiff`: the metacentric height, m. `roll`: the time of one roll over and back, s. */
export interface Float { readonly displacement: number; readonly draught: number; readonly aft: number; readonly fore: number; readonly trim: number; readonly heel: number; readonly centre: number; readonly stiff: number; readonly roll: number }

const G = 9.81;
/** A quantity of the table at a displacement, straight between two entries. */
const at = (t: Table, what: keyof Table, mass: number) => { const d = t.displacement; let i = 0; while (i + 2 < d.length && d[i + 1]! <= mass) i++; const k = (mass - d[i]!) / (d[i + 1]! - d[i]!); return t[what][i]! + (t[what][i + 1]! - t[what][i]!) * k; };

/** All weights as one, at their common middle. */
export const together = (all: readonly Weight[]): Weight => { let mass = 0, a = 0, p = 0, u = 0; for (const w of all) { mass += w.mass; a += w.mass * w.ahead; p += w.mass * w.port; u += w.mass * w.up; } return { mass, ahead: a / mass, port: p / mass, up: u / mass }; };

/** How it floats, at rest in still water. Refuses a load the table does not reach to, and one with which the ship would not stay upright. The time of a roll is that of the
 *  rule for ships' stability (IMO resolution A.562(14)): twice a coefficient times the breadth over the root of the metacentric height. */
export function floats(table: Table, hull: Hull, weights: readonly Weight[]): Float {
  const all = together(weights), m = all.mass, d = table.displacement; if (!(m >= d[0]! && m <= d.at(-1)!)) throw new Error(`A ship of ${Math.round(m / 1000)} t floats outside its table, which goes from ${Math.round(d[0]! / 1000)} to ${Math.round(d.at(-1)! / 1000)} t`);
  const draught = at(table, "draught", m), stiff = at(table, "metacentre", m) - all.up; if (stiff <= 0) throw new Error(`A ship loaded so would not stay upright: the middle of its weight lies ${(-stiff).toFixed(2)} m too high`);
  const slope = (all.ahead - at(table, "buoyancy", m)) / (at(table, "metacentre-along", m) - all.up), middle = draught - slope * at(table, "flotation", m), half = hull.between / 2;
  return { displacement: m, draught: middle, aft: middle - slope * half, fore: middle + slope * half, trim: Math.atan(slope), heel: Math.atan(-all.port / stiff), centre: all.up, stiff, roll: 2 * (.373 + .023 * hull.width / draught - .043 * hull.between / 100) * hull.width / Math.sqrt(stiff) };
}

/** A tank for ballast: the most it holds, kg, and where its middle lies. All tanks here lie on the centreline: ballast lifts no list. */
export interface Aims { /** The least draught amidships, m. */ readonly draught: number; /** The least metacentric height, m. */ readonly stiff: number; /** How much deeper the stern should lie than the bow, m, and how far off that is well. */ readonly stern: number; readonly within: number; /** The most it may weigh in all, kg. */ readonly most: number }
/** Water taken into the tanks as an officer would: no more than it needs to lie deep enough, stand stiffly enough and trim well. Each tank with what is in it. */
export function ballast(table: Table, hull: Hull, weights: readonly Weight[], tanks: readonly Weight[], aims: Aims, portion = 25_000): Weight[] {
  const in_ = tanks.map(() => 0), base = together(weights), mass = () => in_.reduce((a, b) => a + b, base.mass);
  const wants = () => { const all = together([base, ...tanks.flatMap((t, i) => in_[i] ? [{ ...t, mass: in_[i]! }] : [])]), m = all.mass, stiff = at(table, "metacentre", m) - all.up, by = (at(table, "buoyancy", m) - all.ahead) / (at(table, "metacentre-along", m) - all.up) * hull.between;
    return 4 * Math.max(0, aims.stiff - stiff) + 2 * Math.max(0, aims.draught - at(table, "draught", m)) + Math.max(0, Math.abs(by - aims.stern) - aims.within); };
  for (let now = wants(); now > 1e-6 && mass() + portion <= aims.most;) {
    let best = -1, least = now; for (let i = 0; i < tanks.length; i++) { if (in_[i]! + portion > tanks[i]!.mass) continue; in_[i]! += portion; const w = wants(); in_[i]! -= portion; if (w < least - 1e-9) { least = w; best = i; } }
    if (best < 0) break; in_[best]! += portion; now = least;
  }
  return tanks.map((t, i) => ({ ...t, mass: in_[i]! }));
}

/** What a ship weighs, kg, and how deep it lies, m: as its facts state it, or afloat with a load (`floats`). */
export type Weighs = Pick<Float, "displacement" | "draught">;
/** The figures of the law for a ship that weighs something else than its facts say: the same pull moves another mass, to another top speed. At its berth the same thrusters push that
 *  mass, and the water beside it goes by its new draught (figures.ts). */
export const laden = (f: Figures, stated: Weighs, now: Weighs, top: number): Figures => {
  const mass = stated.displacement / now.displacement, deep = now.draught / stated.draught, k = f.thrusters;
  return { ...f, top, gains: f.gains * mass * f.top / top, loses: f.loses * mass, answers: f.answers * f.top / top, ...(k && { thrusters: { ...k, pull: k.pull * mass, water: k.water * mass * deep ** 2, side: k.side * mass * deep } }) };
};

/** How far a turn lays it over, to the outside: what presses it sideways acts at the middle of its weight, and the water holds it at half its draught. `speed` m/s, `turn` degrees a second to starboard. */
export const leans = (s: Float, speed: number, turn: number) => -Math.atan(speed * turn * Math.PI / 180 * (s.centre - s.draught / 2) / (G * s.stiff));
/** How much of a roll is lost to the water: a share of what would bring it to rest without swinging. */
export const DAMPED = .1;
/** A roll one step on: how far over, rad, and how fast; towards where it would lie at rest. */
export const rolled = ([over, pace]: readonly [number, number], rest: number, roll: number, dt: number): [number, number] => { const w = 2 * Math.PI / roll, v = pace + (w * w * (rest - over) - 2 * DAMPED * w * pace) * dt; return [over + v * dt, v]; };
