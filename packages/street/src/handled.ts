// A vehicle in somebody's hands: how its wheels, its speed and its place go on in one step, from two levers alone. It knows no road, no lane and
// no other vehicle. The traffic (traffic.ts) takes a car off its lane with it, and says more: how one that nobody holds finds back to a lane
// (`by`), and what it stops for (`spares`). Whoever moves a vehicle of its own, on any ground, takes it alone. Same input, same digits.

/** Where its middle is, m, how it is turned, rad, 0 east and to the left, its speed along that, m/s, under nought backing, and how far its front wheels
 *  are turned, rad to the left. */
export interface Handled { x: number; y: number; h: number; v: number; steer: number }
export interface Handling {
  /** Half its length, m, and its top speed, m/s. */ half: number; top: number;
  /** As lanes have them (`Lanes`): how hard a careful driver goes on or slows, m/s², and the road's grip, 1 dry. */ ease: number; grip: number;
  /** The levers, each -1 to 1: 1 all the way to the left; 1 ahead, under nought it brakes and, standing, backs. */ steer: number; go: number;
  /** The brake, 0 to 1: it slows it whichever way it goes, and holds it where it stands; stronger than `go`. */ brake?: number | undefined;
  /** Told to stop, whatever the levers say. */ stops?: boolean | undefined;
  /** m/s²: what its engine can make at the most; none: as any vehicle. */ pull?: number | undefined;
}
/** m/s² on a dry road, and rad: what a vehicle without a word of its own is, on a road that is dry. */
export const DRY = { ease: 1.5, grip: 1 } as const;
/** rad: how far its wheels turn at a speed at the most: less lock the faster it goes (no more than 4 m/s² sideways). */
export const lockAt = (half: number, v: number) => Math.min(0.55, Math.atan(4 * (1.2 * half) / Math.max(1, v * v)));

/** One step of `dt` s. With both levers at rest it does as `by` says, or, without that, comes to a stand with its wheels straight. `spares`: the
 *  speed at the most, m/s, at which it still stops before what stands in its way. `slows`: how its speed changed as its brake lamps see it, m/s² (`brakingAfter`). */
export function handled(c: Readonly<Handled>, how: Handling, dt: number, by?: { aim: number; acc: number }, spares?: (v: number, steer: number) => number): Handled & { slows: number } {
  const { half, ease, grip, go } = how; let { v, steer } = c, aim = how.steer * lockAt(half, v), acc: number;
  if (how.stops) acc = -Math.sign(v) * Math.min(6 * grip, Math.abs(v) / dt);
  else if (how.brake) acc = -Math.sign(v) * Math.min(6 * grip * how.brake, Math.abs(v) / dt);
  else if (how.steer !== 0 || go !== 0) acc = go > 0 ? Math.min(go * 1.5 * ease, how.pull ?? Infinity) : go < 0 ? (v > 0.2 ? go * 6 * grip : go) : -0.3 * Math.sign(v);
  else if (by) { aim = by.aim; acc = by.acc; }
  else acc = -Math.sign(v) * Math.min(3 * grip, Math.abs(v) / dt);
  steer += Math.sign(aim - steer) * Math.min(Math.abs(aim - steer), 0.8 * dt);
  const was = v; v = Math.max(-4, Math.min(Math.min(how.top, 40), v + acc * dt)); if (acc <= 0 && Math.abs(v) < 0.1 || go > 0 && was >= 0 && v < 0) v = 0;
  const may = v && spares ? spares(v, steer) : Infinity, spared = Math.abs(v) > may; if (spared) v = Math.sign(v) * may;
  const h = c.h + v * Math.tan(steer) / (1.2 * half) * dt;
  return { x: c.x + Math.cos(h) * v * dt, y: c.y + Math.sin(h) * v * dt, h, v, steer, slows: go > 0 && !how.brake && !spared ? 0 : (Math.abs(v) - Math.abs(was)) / dt };
}

/** m/s²: slowing more than this lights the brake lamps (less is rolling out, or the engine holding it back), for BRAKE_HOLD s at least:
 *  a driver's foot on the brake, not a lamp that flickers with every small change of speed. */
const BRAKES = 0.8, BRAKE_HOLD = 0.5;
/** s its brake lamps stay lit yet, after a step in which the size of its speed changed by `slows`, m/s². */
export const brakingAfter = (braking: number, slows: number, dt: number) => slows < -BRAKES ? BRAKE_HOLD : Math.max(0, braking - dt);
