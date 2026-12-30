import type { LfrEventId } from '../../src/engines/lead-plant/laws/model.ts'
import { eventOrders } from '../../src/engines/lead-plant/laws/sim/orders.ts'
import { operate } from './lfr-1-operate.ts'

type Unit = ReturnType<typeof operate>
/** `silent`: it raises no line of its own, and why. `clearsInS`: its line may stand for so long after the way back, because what it says is still true; five minutes where nothing is given. */
export interface WayBack { /** It cannot happen after a trip. */ readonly atPowerOnly?: true; readonly fault: LfrEventId; readonly back: LfrEventId; readonly line: RegExp; readonly silent?: string; readonly clearsInS?: number; readonly before?: (unit: Unit) => void; readonly after?: (unit: Unit) => void }

/** Every fault that has a way back: what causes it, what takes it back, and the words of its line on the screen. */
export const wayBack: ReadonlyArray<WayBack> = [
  // After a trip little feedwater flows, and the steel of the heater and the pipe behind it takes a quarter of an hour to warm.
  { fault: 'top-heater-steam-lost', back: 'top-heater-steam-back', line: /feedwater (?:getting cold|colder)/iu, clearsInS: 1_200 },
  { fault: 'sea-water-lost', back: 'sea-water-back', line: /sea ?water|sea pump/iu },
  { fault: 'sea-pump-stops', back: 'sea-pump-runs', line: /sea pump A stopped/iu },
  { fault: 'sea-pump-b-stops', back: 'sea-pump-runs', line: /sea pump B stopped/iu },
  { fault: 'condensate-pump-stops', back: 'condensate-pump-runs', line: /condensate pump 1 stopped/iu },
  { fault: 'condensate-pump-2-stops', back: 'condensate-pump-runs', line: /condensate pump 2 does not run/iu, silent: 'it stands in reserve, and nothing shows it until it is wanted' },
  // Unseen until it is wanted: here a person asks for it.
  { fault: 'make-up-pump-fails', back: 'make-up-pump-runs', line: /make-up pump does not run/iu, before: unit => { unit.order('COND.makeUpAutomatic', false); unit.run(2); unit.order('COND.makeUpRun', true) }, after: unit => unit.order('COND.makeUpAutomatic', true) },
  // It stands where it was asked to be until it is asked to move. A trip asks it to shut; after one a person asks for half the feedwater.
  { fault: 'feed-valve-sticks', back: 'feed-valve-free', line: /valve 1 stuck|valve stuck/iu, before: unit => { if (!unit.is('CORE.tripOrder')) unit.order('PROT.manualTrip', true); else { unit.order('FP.feedAutomatic', false); unit.run(2); unit.order('FP.feedDemand', 50) } }, after: unit => { if (!unit.is('FP.feedAutomatic')) unit.order('FP.feedAutomatic', true) } },
  { fault: 'self-isolation-lost', back: 'self-isolation-back', line: /isolat/iu, silent: 'the button only makes ready: nothing happens until a tube breaks' },
  // "Safety valve open" stands for ten minutes after the last blow, and says so.
  { fault: 'safety-valve-sticks', back: 'safety-valve-shuts', line: /safety valve/iu, clearsInS: 660 },
  // An open valve that sticks open shows only when it is told to shut: 15 s after its unit is isolated by hand, and 5 s more to tell.
  { fault: 'steam-valve-sticks', back: 'steam-valve-free', line: /steam valve stuck/iu, before: unit => unit.order('SG1.isolate', true) },
  { fault: 'grid-lost', back: 'grid-back', line: /grid/iu },
  { fault: 'all-power-lost', back: 'diesels-back', line: /diesel [AB] does not run/iu },
  { fault: 'dampers-fall-shut', back: 'dampers-free', line: /dampers stuck/iu, after: unit => unit.order('DMP.positionDemand', 60) },
  // Asked for 0 % they stand where they were asked to be, and are stuck all the same.
  { fault: 'dampers-fall-shut', back: 'dampers-free', line: /dampers stuck/iu, before: unit => { unit.run(120); unit.order('DMP.positionDemand', 0) }, after: unit => unit.order('DMP.positionDemand', 60) },
  { fault: 'heaters-lost', back: 'heaters-back', line: /lead heaters lost/iu },
  { fault: 'air-gets-in', back: 'air-stops', line: /air gets/iu },
  { fault: 'argon-lost', back: 'argon-back', line: /argon/iu },
  { fault: 'argon-valve-sticks', back: 'argon-valve-free', line: /vent almost/iu },
  { fault: 'moisture-meter-off', back: 'moisture-meter-changed', line: /moisture/iu },
  { fault: 'oxygen-sensor-off', back: 'oxygen-sensor-changed', line: /sensor/iu },
  { fault: 'outlet-a-low', back: 'outlet-thermometer-changed', line: /A and B differ/u },
  { fault: 'outlet-b-high', back: 'outlet-thermometer-changed', line: /A and B differ/u },
  { fault: 'core-inlet-low', back: 'inlet-thermometer-changed', line: /pool bottom differ/u, atPowerOnly: true },
  { fault: 'outlet-a-silent', back: 'outlet-a-back', line: /Core outlet A: no reading/u },
  { fault: 'outlet-b-silent', back: 'outlet-b-back', line: /Core outlet B: no reading/u },
  { fault: 'core-inlet-silent', back: 'core-inlet-back', line: /Core inlet: no reading/u },
  { fault: 'pool-bottom-silent', back: 'pool-bottom-back', line: /Pool bottom: no reading/u },
  { fault: 'pool-bottom-high', back: 'inlet-thermometer-changed', line: /pool bottom differ/u, atPowerOnly: true },
]

/** What the screen says wrongly of one fault: that it is over while it stands, at any second of ten minutes, or that it stands five minutes after it was taken back. */
export const saidWrongly = ({ fault, back, line, silent, clearsInS = 300, before, after }: WayBack, tripped: boolean): ReadonlyArray<string> => {
  const unit = operate(), cause = (event: LfrEventId): void => { for (const { path, value } of eventOrders(path => unit.is(path), event, fault)) unit.order(path, value) }, name = `${fault}${tripped ? ' after a trip' : ''}`
  if (tripped) { unit.order('PROT.manualTrip', true); unit.run(60) }
  cause(fault)
  if (before !== undefined) before(unit)
  const said = new Set<string>()
  let told = false
  unit.run(600, () => { told ||= unit.lines().some(one => line.test(one)); for (const over of unit.over()) if (line.test(over)) said.add(`${name}: "${over}" while it stands`) })
  if (told === (silent !== undefined)) said.add(`${name}: ${told ? 'a line of it stands after all' : 'no line of it in ten minutes'}`)
  cause(back)
  if (after !== undefined) after(unit)
  unit.run(clearsInS)
  // The grid is another fault than the diesels, and the gas needs hours to lose its nitrogen.
  if (back !== 'air-stops') for (const still of unit.lines()) if (line.test(still)) said.add(`${name}: "${still}" stands ${clearsInS / 60} minutes after ${back}`)
  return [...said]
}
