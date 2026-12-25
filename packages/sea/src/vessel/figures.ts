// From a vessel's facts to the figures the law holds of it (law.ts), and the trade's trials sailed by the law. A fact that nobody states is
// filled by a rule from the others, and every rule used comes back as a sentence in `assumed`, for whoever sails the vessel to read.
// No vessel is known by name: only its facts are read, by the names below.
import { KNOT, range } from "./frame.ts";
import { type Figures, STEP, step, under } from "./law.ts";
import { HOLD, SEA, type Thrusters } from "./dock.ts";

/** The facts the law reads, by the names the component library gives them, and the unit each comes in here. These five must be stated:
 *  nothing sails without them. `length` is the length over all, `width` the beam, and `power` what brings it to `top-speed`. */
export const FACTS = { length: "m", width: "m", displacement: "kg", "top-speed": "m/s", power: "W" } as const;
/** The open facts: stated where somebody publishes them, and filled by a rule where not. */
export const OPEN = {
  /** The speed it usually sails at. */
  "service-speed": "m/s",
  /** The crash stop: how far it runs along its track from the order full astern until it lies dead in the water, and the speed that was
   *  measured from. Not how far it runs on with the engine stopped. */
  "stopping-distance": "m", "stopping-speed": "m/s",
  /** From full ahead to full astern: the time its engine, pitch or thrusters need. */
  "reversal-time": "s",
  /** From hard over to hard over: the time its steering needs. */
  "helm-time": "s",
  /** The tactical diameter of the turning trial: how far to the side it is when it heads the other way, helm hard over at top speed. */
  "tactical-diameter": "m",
  /** The steady circle it turns with the helm hard over at slow speed, across. Read only where no tactical diameter is stated. */
  "turning-circle": "m",
} as const;
/** What a vessel states that docks with its own thrusters (dock.ts), one ahead and one astern: all three, or none. The pull is that of each, at rest and any way; the place is how
 *  far each sits from the middle. */
export const THRUSTERS = { draught: "m", "thruster-pull": "N", "thruster-place": "m" } as const;
export type Stated = { readonly [fact in keyof typeof FACTS]: number } & { readonly [fact in keyof typeof OPEN]?: number | undefined } & { readonly [fact in keyof typeof THRUSTERS]?: number | undefined };

/** The rules, none of them fitted to a vessel. SCREW: the share of the power that reaches the water; the pull it gives at top speed counts
 *  at every speed. CIRCLE: a turning circle in lengths (ships are allowed a tactical diameter of 5; trials lie from 3 to 5). REVERSES, HELMS
 *  and ANSWERS: lengths sailed at top speed while the thrust reverses, while the helm goes from hard over to hard over (a ship's steering
 *  gear is allowed 28 s, which is two lengths of a ship of 150 m at 18 knots), and while the rate of turn comes. Full astern pulls as hard
 *  as full ahead, unless a stopping distance says otherwise. */
export const SCREW = .6, CIRCLE = 3.5, REVERSES = 2, HELMS = 2, ANSWERS = 1;

const LONG = 7200, O = { east: 0, north: 0 };

/** The stopping trial, sailed by the law: steady at a speed, then the handle full astern (or to stop: `thrust` 0, and then until it has a
 *  tenth of its speed left) until it lies dead in the water. How far it ran along its track, m, and how long it took, s. */
export const stopping = (f: Figures, from: number, thrust: -1 | 0 = -1): { reach: number; time: number } => {
  let m = under(f, O, 0, from), reach = 0;
  while (m.speed > (thrust ? 0 : from / 10) && m.t < LONG) { const next = step(f, m, { thrust, helm: 0 }); reach += range(m, next); m = next; }
  return { reach, time: m.t };
};

/** The turning trial, sailed by the law: steady at a speed, then the helm over (hard over unless said) and the thrust left as it is, until
 *  the heading has changed by so many degrees. How long that took, s, how far it came along its first course and to the side of it, m, and
 *  the speed it has left, m/s. Through 90 degrees `along` is the trade's advance; through 180, `aside` is its tactical diameter. */
export const turning = (f: Figures, from: number, through: number, helm = 1): { time: number; along: number; aside: number; speed: number } => {
  let m = under(f, O, 0, from), turned = 0;
  const hands = { thrust: m.thrust, helm };
  while (Math.abs(turned) < through && m.t < LONG) { m = step(f, m, hands); turned += m.turn * STEP; }
  if (Math.abs(turned) < through) throw new Error(`A vessel that makes ${from} m/s does not turn through ${through} degrees`);
  return { time: m.t, along: m.north, aside: Math.abs(m.east), speed: m.speed };
};

/** The value between two bounds at which a figure that grows with it meets its aim. */
const meets = (aim: number, least: number, most: number, of: (v: number) => number) => {
  for (let i = 0; i < 26; i++) { const v = (least + most) / 2; if (of(v) < aim) least = v; else most = v; }
  return (least + most) / 2;
};
const knots = (v: number) => `${(v / KNOT).toFixed(1)} knots`, metres = (v: number) => `${v < 100 ? v.toFixed(1) : Math.round(v)} m`, seconds = (v: number) => `${v < 20 ? v.toFixed(1) : Math.round(v)} s`;

/** The figures the law holds of a vessel, from its facts. Refuses a vessel whose needed facts are not all stated and above nought, and
 *  one whose stated stop or turn the law cannot sail. */
export const figures = (stated: Stated): Figures => {
  for (const fact of Object.keys(FACTS) as (keyof typeof FACTS)[]) if (!(stated[fact] > 0 && Number.isFinite(stated[fact]))) throw new Error(`A vessel states its ${fact} (${FACTS[fact]}): nothing sails without it`);
  for (const [fact, unit] of Object.entries({ ...OPEN, ...THRUSTERS })) { const v = stated[fact as keyof Stated]; if (v !== undefined && !(v > 0 && Number.isFinite(v))) throw new Error(`A vessel's ${fact} (${unit}) is above nought, or not stated at all`); }
  const { length, width, displacement, power } = stated, top = stated["top-speed"], service = stated["service-speed"] ?? top, assumed: string[] = [];
  const gains = SCREW * power / (top * displacement), answers = ANSWERS * length / top;
  assumed.push(`Full ahead brings it from rest to half its top speed in ${seconds(top * Math.atanh(.5) / gains)}: six tenths of its power are taken to reach the water, and the pull they give at top speed is taken at every speed.`);
  const reverses = stated["reversal-time"] ?? REVERSES * length / top, helms = stated["helm-time"] ?? HELMS * length / top;
  if (stated["reversal-time"] === undefined) assumed.push(`No reversal time is stated: from full ahead to full astern takes ${seconds(reverses)}, the time it sails two of its lengths at top speed.`);
  if (stated["helm-time"] === undefined) assumed.push(`No helm time is stated: from hard over to hard over takes ${seconds(helms)}, the time it sails two of its lengths at top speed.`);
  let f: Figures = { length, width, top, gains, loses: gains, reverses, helms, circle: CIRCLE * length, answers, assumed };

  const reach = stated["stopping-distance"], from = stated["stopping-speed"] ?? service;
  if (reach === undefined) assumed.push(`No stopping distance is stated: full astern is taken to pull as hard as full ahead. From ${knots(from)} it then stops in ${metres(stopping(f, from).reach)}.`);
  else {
    const run = (loses: number) => -stopping({ ...f, loses }, from).reach, least = 1e-4 * gains, most = 100 * gains;
    if (-run(most) > reach) throw new Error(`A vessel whose thrust takes ${seconds(reverses)} to reverse does not stop from ${knots(from)} in ${metres(reach)}: it runs ${metres(-run(most))} before any thrust astern would hold it`);
    if (-run(least) < reach) throw new Error(`A vessel of these facts stops from ${knots(from)} in less than ${metres(reach)} by the water alone`);
    f = { ...f, loses: meets(-reach, least, most, run) };
    if (stated["stopping-speed"] === undefined) assumed.push(`No stopping speed is stated: its stopping distance of ${metres(reach)} is taken as measured from ${stated["service-speed"] === undefined ? "top" : "service"} speed, ${knots(from)}.`);
  }
  assumed.push(`With the handle at stop it runs on ${metres(stopping(f, service, 0).reach)} from ${knots(service)} until it has a tenth of that left: nothing but the drag it has at top speed is taken to hold it.`);

  const tactical = stated["tactical-diameter"], circle = stated["turning-circle"];
  if (tactical !== undefined) {
    const aside = (c: number) => turning({ ...f, circle: c }, top, 180).aside;
    if (aside(tactical / 20) > tactical) throw new Error(`A vessel of these facts does not turn at ${knots(top)} within a tactical diameter of ${metres(tactical)}: it is pressed sideways no harder than half its weight, and its helm and its rate of turn take ${seconds(helms / 2 + answers)} to come`);
    f = { ...f, circle: meets(tactical, tactical / 20, 2 * tactical, aside) };
    if (circle !== undefined) assumed.push(`Its turning circle of ${metres(circle)} is not read: the law holds one circle at every speed, and takes the one that gives its tactical diameter of ${metres(tactical)}.`);
  } else if (circle !== undefined) f = { ...f, circle };
  else assumed.push(`No turning figure is stated: its turning circle is taken as three and a half of its lengths, ${metres(f.circle)} across.`);
  assumed.push(`Its rate of turn comes ${seconds(answers)} after the helm, the time it sails one of its lengths at top speed.`);
  const thrusters = thrustersOf(stated);
  if (thrusters === undefined) return f;
  assumed.push(`At its berth ${(thrusters.water * 100).toFixed(0)} % of its weight in water goes along with it sideways, by its length and draught, and its weight is spread as in most ships.`);
  return { ...f, thrusters };
};
const thrustersOf = (stated: Stated): Thrusters | undefined => {
  const { draught, length, displacement } = stated, pull = stated["thruster-pull"], at = stated["thruster-place"];
  // a draught alone says nothing of thrusters: a ship that carries states it too
  if (pull === undefined && at === undefined) return undefined;
  if (draught === undefined || pull === undefined || at === undefined) throw new Error(`A vessel that docks with its thrusters states ${Object.keys(THRUSTERS).join(", ")}: all of them`);
  if (at > length / 2) throw new Error("A vessel's thrusters sit no further from its middle than its ends");
  return { pull: pull / displacement, at, water: Math.PI / 2 * SEA * draught ** 2 * length / displacement, side: SEA * HOLD * draught / 2 / displacement };
};
