// Measures which alarms every ordinary trip of a lead-cooled unit brings, and how long each stands, and writes standing-times.json.
//   bun apps/world/src/engines/lead-plant/tools/write-standing-times.ts
// The plant's own rules mark no alarm as expected after a trip. So its ordinary trips say it: each of RUNS is one unit with nothing else wrong, that
// nobody touches after the trip, for HOURS of its time. Expected is the alarm, or the further trip, that comes after the first trip in every one of them, within the first half hour, in which hot
// lead still mixes. Of each the longest that it stood at a stretch counts, in whichever run, as measured and without a margin. "stays": it still stood at the
// end of one, so that it stands is no news. What came in some of the runs only belongs to that case, and is not named.
import { join } from 'node:path'
import { mixesForH } from '../laws/between.ts'
import { compileLfr } from '../laws/definition.ts'
import { lfrControls } from '../laws/model.ts'
import type { VariablePath } from '../laws/plant-kit.ts'
import { controlOrders } from '../laws/sim/orders.ts'
import { createLfrUnit } from '../laws/sim/unit.ts'

const FILE = join(import.meta.dir, '../standing-times.json'), HOURS = 4, AT = () => '2026-01-01T00:00:00.000Z' as never
type Order = readonly [path: string, value?: number | boolean]
const RUNS: readonly { readonly is: string; readonly before: readonly Order[]; readonly beforeS: number; readonly trips: readonly Order[] }[] = [
  { is: 'the reactor is tripped by hand at full power', before: [], beforeS: 60, trips: [['PROT.manualTrip']] },
  { is: 'the reactor is tripped by hand at half load', before: [['TG.loadDemand', 29]], beforeS: 3_600, trips: [['PROT.manualTrip']] },
  { is: 'both lead pumps of a pair are stopped by hand at full power', before: [], beforeS: 60, trips: [['LP1.run', false], ['LP2.run', false]] },
]
type Stood = { readonly [rule: string]: { readonly afterS: number; readonly seconds: number; readonly stays: boolean } }

const run = ({ is, before, beforeS, trips }: (typeof RUNS)[number]): Stood => {
  const unit = createLfrUnit({ plant: compileLfr('LFR-01'), sceneId: 'run:standing-times' as never }), { runtime, protection } = unit.instance
  const order = ([path, value]: Order): void => {
    if (!lfrControls.some(control => control.path === path)) throw new Error(`${path} is no control`)
    for (const { path: at, value: to } of controlOrders(unit.asked, path, value)) runtime.writeCommand({ type: 'setVariable', path: at, value: to })
  }
  const pass = (seconds: number): void => { for (let s = 0; s < seconds; s++) { unit.advance(1_000, AT); if (unit.halt() !== undefined) throw new Error(`${is}: ${unit.halt()!.why}`) } }
  const tripMs = (): number | undefined => protection.snapshot().trips.find(trip => trip.firstOut && trip.active)?.lastActiveElapsedMs
  before.forEach(order); pass(beforeS)
  if (tripMs() !== undefined) throw new Error(`${is}: it had tripped before`)
  trips.forEach(order)
  let tripped: number | undefined
  const stood = new Map<string, { afterS: number; seconds: number; stays: boolean }>()
  for (let s = 0; s < HOURS * 3_600; s++) {
    pass(1); tripped ??= tripMs()
    if (tripped === undefined) { if (s > 60) throw new Error(`${is}: it does not trip`); continue }
    const { alarms, trips } = protection.snapshot()
    for (const { ruleId, active, firstOut, lastActiveElapsedMs: came } of [...alarms, ...trips]) {
      if (!active || firstOut || came === undefined || came < tripped) continue
      const seconds = (runtime.elapsedMs() - came) / 1_000, had = stood.get(String(ruleId))
      stood.set(String(ruleId), { afterS: had?.afterS ?? (came - tripped) / 1_000, seconds: Math.max(seconds, had?.seconds ?? 0), stays: s === HOURS * 3_600 - 1 })
    }
  }
  return Object.fromEntries(stood)
}

const [one] = process.argv.slice(2)
if (one !== undefined) { console.log(JSON.stringify(run(RUNS[Number(one)]!))); process.exit(0) }
const each = await Promise.all(RUNS.map(async ({ is }, at) => {
  const child = Bun.spawn([process.execPath, import.meta.path, String(at)], { stdout: 'pipe', stderr: 'inherit' }), said = (await new Response(child.stdout).text()).trim().split('\n').at(-1) ?? ''
  if (await child.exited !== 0) throw new Error(`the run in which ${is} failed`)
  console.log(is, said)
  return JSON.parse(said) as Stood
}))
const inEvery = Object.keys(each[0]!).filter(rule => each.every(run => run[rule] !== undefined && run[rule].afterS <= mixesForH * 3_600)).sort()
const stood = Object.fromEntries(inEvery.map(rule => [rule, each.some(run => run[rule]!.stays) ? 'stays' : Math.ceil(Math.max(...each.map(run => run[rule]!.seconds)))]))
await Bun.write(FILE, `${JSON.stringify({ means: 'The alarms and further trips that came after the first trip in each of the ordinary trips under "runs", and for how many seconds each stood at most, or that it stays. tools/write-standing-times.ts measures and writes it.', hours: HOURS, runs: RUNS.map(({ is }) => is), stood }, null, 2)}\n`)
