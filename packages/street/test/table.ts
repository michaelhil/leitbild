// What a unit does for every input in every state it can be in: the cells of the table in the README ("A unit and the hands"). Given
// an engine (this one, or an older one for `tools/hands-table.ts record`), it plays one cell and says what came of it.
import { createHash } from "node:crypto";

/** The states a unit can stand or drive in, and how each is reached; `lever`: the levers held through the cell, until an input changes them. */
export const STATES = ["placed", "let go", "turned", "arrived", "stopped", "speed", "lever", "sent", "steered"] as const;
/** The inputs: a lever is held through the whole cell; every other input is given once. */
export const INPUTS = ["go held", "let go", "speed", "no speed", "side", "Space", "T", "send", "steer"] as const;
export type State = typeof STATES[number]; export type Input = typeof INPUTS[number];
/** What came of a cell: where it ended (`edge`, `lane`: standing; `drives`: the person's, at a set speed; `lever`: driven by the held
 *  lever; `sent`: on its way to where it was sent; `hand`: off the road on the levers), `→` before a standing end if it moved first;
 *  the longest any car behind it stood waiting for it, s; and a digest of its every step (place, speed, lamps). */
export interface Outcome { end: string; waited: number; digest: string }

type Levers = { steer: number; go: number };
// a loop of four two-way roads, 600 m by 400 m: nothing ends, and the traffic comes round to the unit again and again
const LOOP = [[[-300, -200], [300, -200]], [[300, -200], [300, 200]], [[300, 200], [-300, 200]], [[-300, 200], [-300, -200]]];
const AT: [number, number] = [-150, -201.7], NEAR: [number, number] = [0, -201.7], FAR: [number, number] = [150, 201.7];
const GO: Levers = { steer: 0, go: 1 }, STEER: Levers = { steer: 0.3, go: 0.5 }, CELL = 40;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function play(E: any, state: State, input: Input): Outcome {
  const T = E.traffic({ roads: E.roadsOf(LOOP.map((line) => ({ line, kind: "residential" }))), seed: "table", cars: 8 }), u = T.unit("u", AT, { len: 6 }, 0);
  if (typeof u === "string") throw new Error(u);
  let held: Levers | undefined;
  const run = (secs: number, each?: () => void) => { for (let i = 0; i < secs * 10; i++) { if (held) T.levers("u", held); each?.(); T.step(); } };
  const sentNow = () => u.aim !== undefined && u.arrived === undefined;
  // the state
  if (state === "placed") run(5);
  else if (state === "let go") { held = GO; run(5); held = undefined; T.levers("u"); run(20); }
  else if (state === "turned") { T.turnRound("u"); run(20); }
  else if (state === "arrived") { T.send("u", NEAR); run(60); if (u.arrived === undefined) throw new Error("not arrived"); }
  else if (state === "stopped") { T.speed("u", "road"); run(10); T.speed("u"); T.hold("u"); run(15); }
  else if (state === "speed") { T.speed("u", "road"); run(10); }
  else if (state === "lever") { held = GO; run(5); }
  else if (state === "sent") { T.send("u", FAR); run(10); }
  else { T.send("u", FAR); run(10); held = STEER; run(2); }
  // the input
  if (input === "go held") held = GO; else if (input === "steer") held = STEER; else if (input === "let go") { held = undefined; T.levers("u"); }
  else if (input === "speed") T.speed("u", "road"); else if (input === "no speed") T.speed("u"); else if (input === "side") T.turn("u", "left");
  else if (input === "Space") { T.speed("u"); T.hold("u"); } else if (input === "T") T.turnRound("u"); else T.send("u", FAR);
  // the cell: every step of the unit (place, speed, lamps), how far from where it was it went and how far it turned, and who waited behind it
  const h = createHash("sha256"), x0 = u.x, y0 = u.y, h0 = u.h, waits = new Map<unknown, number>(); let far = 0, waited = 0;
  run(CELL, () => {
    h.update([u.x, u.y, u.v].map((v: number) => v.toFixed(4)).join(" ") + " " + T.signals(u) + ";");
    far = Math.max(far, Math.hypot(u.x - x0, u.y - y0), 3 * Math.abs(Math.atan2(Math.sin(u.h - h0), Math.cos(u.h - h0))));
    for (const c of T.cars) { if (c === u) continue; const w = c.ld === u && c.v < 0.05 ? (waits.get(c) ?? 0) + 0.1 : 0; waits.set(c, w); waited = Math.max(waited, w); }
  });
  h.update(JSON.stringify(T.facts.map((x: { what: string; because?: string }) => [x.what, x.because])));
  const end = u.free ? "hand" : sentNow() ? "sent" : u.v > 0.05 ? (u.levers.go !== 0 ? "lever" : "drives") : (far > 2 ? "→" : "") + (u.lat > 1.2 ? "edge" : "lane");
  return { end, waited: Math.round(waited), digest: h.digest("hex").slice(0, 16) };
}
