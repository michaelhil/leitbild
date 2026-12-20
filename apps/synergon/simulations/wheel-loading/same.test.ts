// The loader goes as it went: the yardstick's round and a minute of hands from a fixed seed, looked at every ten seconds, beside what same.json holds. On the kind of computer
// that wrote it, to the last digit; on any other, whose sine and tangent may end otherwise, to 3 mm and 3 kg: a last digit that wobbles moves the round by
// up to 2. Written anew only when the loader is meant to go otherwise: SAME=write bun test ./simulations/wheel-loading/same.test.ts
import { expect, setDefaultTimeout, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { open } from "./model.ts";
import { cycle, ours, ready } from "./table.ts";

setDefaultTimeout(60_000);   // a busy machine takes ten times as long
type Rig = ReturnType<typeof open>; interface Look { at: number[]; digits: string }
const FILE = join(import.meta.dir, "same.json"), HERE = `${process.platform}-${process.arch}`;

/** Seconds; where it stands, mm, and its angles, mrad; its two rods, mm; in the bucket, on the lorry and spilt, kg. And all digits of these, of its speeds and of all the gravel. */
function look({ state: s, yard, v, run }: Rig): Look {
  const kg = (units: number) => units * 1e-7 * v.density, at = [s.x, s.y, s.z, s.yaw, s.pitch, s.roll, s.bend, s.lift, s.tilt], hash = new Bun.CryptoHasher("sha256");
  for (const x of [Float64Array.from([...at, s.v, s.tyres, s.engine, s.bucket, s.holds, s.grip, s.rear, s.spilt, s.spins, s.touches]), yard.ground.heights, yard.load.heights]) hash.update(x);
  return { at: [run.time, ...at.map((x) => x * 1000), kg(s.bucket), kg(yard.load.total()), s.spilt].map((x) => Math.round(x) + 0), digits: hash.digest("hex").slice(0, 16) };
}
/** Plays it through: what is seen every ten seconds, and at the end. */
function looks(m: Rig, play: (m: Rig) => void) {
  const all: Look[] = [], go = m.run.go.bind(m.run); m.run.go = (s) => { go(s); if (m.run.time >= (all.length + 1) * 10 - 1e-9) all.push(look(m)); }; play(m); all.push(look(m)); return all;
}
/** Half a minute the simple way, then nearly half a minute on the real levers, whatever comes. */
function hands(m: Rig) {
  let seed = 9; const any = () => (seed = Math.imul(seed, 1103515245) + 12345 & 0x7fffffff) / 0x7fffffff, way = () => any() * 2 - 1, moves = ["return-to-dig", "carry", "raise-to-height", "tip"];
  for (let i = 0; i < 120; i++) {
    const simple = i < 60; if (any() < (simple ? .3 : .05)) m.run.set({ [moves[Math.floor(any() * 4)]!]: "on" }); if (!simple && any() < .2) m.run.set({ direction: any() < .6 ? "forward" : "reverse" });
    m.run.steer!(simple ? { go: way() + .4, turn: way() } : { throttle: any(), steer: way(), lift: way(), tilt: way() }); m.run.go(.499);
  }
}
const plays: Record<string, () => Look[]> = { round: () => looks(ready("pile"), (m) => cycle(m, 0)), hands: () => looks(open(ours, "pile"), hands) };

if (process.env.SAME === "write") writeFileSync(FILE, JSON.stringify({ on: HERE, ...Object.fromEntries(Object.entries(plays).map(([id, play]) => [id, play()])) }).replace(/,?\{"at"/g, "\n  $&") + "\n");
const was = JSON.parse(readFileSync(FILE, "utf8")) as { on: string } & Record<string, Look[]>;
for (const [id, play] of Object.entries(plays)) test(`${id}: as it was`, () => {
  const is = play(), then = was[id] as Look[], here = was.on === HERE; expect(is.map((l) => l.at.length)).toEqual(then.map((l) => l.at.length)); if (here) expect(is).toEqual(then);
  for (const [i, l] of is.entries()) for (const [k, x] of l.at.entries()) expect([i, k, Math.abs(x - then[i]!.at[k]!) <= 3]).toEqual([i, k, true]);
});
