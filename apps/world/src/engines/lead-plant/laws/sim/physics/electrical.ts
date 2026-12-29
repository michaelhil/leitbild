import { z } from 'zod'
import { valueOf } from '../../plant/values.ts'
import type { FromSteam } from './contract.ts'

// The electrical supply: the generator behind its breaker, the grid, two buses with a diesel and a battery each, and the
// motors that hang on them. A bus has power from the grid, or else from its own diesel, or none.

const share = z.number().min(0).max(1)
const both = <T extends z.ZodTypeAny>(what: T) => z.array(what).length(2)

export const electricalSchema = z.object({
  /** Whether the grid is there. */
  gridLive: z.boolean(), breakerClosed: z.boolean(),
  diesels: both(z.object({ runs: z.boolean(), /** Since its start. */ seconds: z.number().nonnegative(), /** Running without being needed. */ idleS: z.number().nonnegative() }).strict()),
  batteries: both(share),
  /** Speed of each motor-driven pump, as a share of full speed. */
  feedPumps: z.array(share).length(3), condensatePumps: both(share), seaPumps: both(share),
}).strict()
export type Electrical = z.infer<typeof electricalSchema>
export const startElectrical = (): Electrical => ({
  gridLive: true, breakerClosed: true, diesels: [0, 1].map(() => ({ runs: false, seconds: 0, idleS: 0 })), batteries: [1, 1],
  feedPumps: [1, 1, 0], condensatePumps: [1, 0], seaPumps: [1, 1],
})

/** Own settings: a diesel is at speed after 8 s and takes its bus after 10 s; not needed any more, it stops by itself after 10 minutes. The feedwater pumps stop at a tenth of the deaerator's level, and may run again from a fifth on. */
const tankEmptyLevel = valueOf('feedPumpsStopPercent') / 100, tankBackLevel = valueOf('feedPumpsBackPercent') / 100
/** The feedwater pumps are held off, before they run dry: the deaerator, from which they draw, stands too low. Its level is a share of full. */
export const feedPumpsDry = ({ feedPumps }: Pick<Electrical, 'feedPumps'>, tankLevel: number): boolean => !(tankLevel > (running(feedPumps) > 0 ? tankEmptyLevel : tankBackLevel))
const dieselSpeedS = 8, dieselTakesS = 10, dieselIdleS = 600
export const dieselRpm = 1_500
const batteryS = 4 * 3_600, chargingS = 8 * 3_600

type Source = 'grid' | 'diesel' | 'none'
const sourceOf = ({ gridLive, diesels }: Electrical, bus: 0 | 1): Source => gridLive ? 'grid' : diesels[bus]!.runs && diesels[bus]!.seconds >= dieselTakesS ? 'diesel' : 'none'
/** For so many seconds something drives the air dampers: either bus, and while no bus does either battery. */
export const dampersDrivenS = (state: Electrical): number => busesLive(state).includes(true) ? Number.POSITIVE_INFINITY : batteryS * Math.max(...state.batteries)
export const busesLive = (state: Electrical): FromSteam['buses'] => [sourceOf(state, 0) !== 'none', sourceOf(state, 1) !== 'none']

// What the pumps can move. Feedwater: three of half the full flow, with a tenth to spare; condensate: two, either enough alone.
const feedPumpKgPerS = valueOf('steamFlowKgPerS') * 0.55, condensatePumpKgPerS = 48
/** A diesel cannot drive a feedwater pump at its full power beside the rest of its bus. */
const feedShareOnDiesel = 0.6
/** Pump 3 hangs on whichever bus lives, A before B. */
const feedPumpBus = (state: Electrical, pump: number): 0 | 1 => pump === 2 ? sourceOf(state, 0) === 'none' ? 1 : 0 : pump as 0 | 1
const feedPumpMost = (state: Electrical, pump: number): number => state.feedPumps[pump]! * feedPumpKgPerS * (sourceOf(state, feedPumpBus(state, pump)) === 'diesel' ? feedShareOnDiesel : 1)
const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0)
export const feedMostKgPerS = (state: Electrical): number => sum([0, 1, 2].map(pump => feedPumpMost(state, pump)))
export const condensateMostKgPerS = (state: Electrical): number => sum(state.condensatePumps) * condensatePumpKgPerS
export const seaKgPerS = (state: Electrical): number => sum(state.seaPumps) * valueOf('seaFlowKgPerS') / 2
export const running = (speeds: readonly number[]): number => speeds.filter(speed => speed > 0.5).length
export const meanSpeed = (speeds: readonly number[]): number => { const turning = speeds.filter(speed => speed > 0.01); return turning.length === 0 ? 0 : sum(turning) / turning.length }

// Loads in kW at the bus. Motors give 95 % of what they take to their shaft; own figures for the rest: control, lighting,
// ventilation and cooling 75 kW a bus, a sea water pump 150 kW.
const motorShare = 0.95, restKw = 75, seaPumpKw = 150
export interface Shafts { readonly feedKw: number; readonly condensateKw: number; readonly leadPumpKw: readonly number[]; /** By bus. */ readonly heaterKw: readonly [number, number] }
export const busLoadsKw = (state: Electrical, { feedKw, condensateKw, leadPumpKw, heaterKw }: Shafts): readonly [number, number] => {
  const loads: [number, number] = [restKw + heaterKw[0], restKw + heaterKw[1]], feedMost = feedMostKgPerS(state), condensateMost = sum(state.condensatePumps)
  for (const pump of [0, 1, 2]) if (feedMost > 0) loads[feedPumpBus(state, pump)] += feedKw * feedPumpMost(state, pump) / feedMost / motorShare
  for (const bus of [0, 1] as const) {
    if (condensateMost > 0) loads[bus] += condensateKw * state.condensatePumps[bus]! / condensateMost / motorShare
    loads[bus] += seaPumpKw * state.seaPumps[bus]! ** 3
  }
  leadPumpKw.forEach((kw, pump) => { loads[pump % 2 as 0 | 1] += kw })
  const live = busesLive(state)
  return [live[0] ? loads[0] : 0, live[1] ? loads[1] : 0]
}

/** A motor brings its pump to speed in 10 s; without power the pump stands after 5 s. */
const turned = (speed: number, driven: boolean, seconds: number): number => driven ? Math.min(1, speed + seconds / 10) : Math.max(0, speed - seconds / 5)

/** The second condensate pump is wanted while the first does not run, and also when one is not enough; once it turns it goes on until one is enough with something to spare. */
export const secondWanted = ({ condensatePumps }: Pick<Electrical, 'condensatePumps'>, firstRuns: boolean, condensateKgPerS: number): boolean =>
  !firstRuns || condensateKgPerS > 0.95 * condensatePumpKgPerS || condensatePumps[1]! > 0 && condensateKgPerS > 0.8 * condensatePumpKgPerS

export interface Asked { readonly startDiesel: readonly [boolean, boolean]; /** By hand: taken only while the grid carries the buses. */ readonly stopDiesel: readonly [boolean, boolean]; /** The generator's breaker: by itself it is closed whenever the turbine is ready and the grid there; by hand a person closes and opens it. */ readonly breaker: { readonly byHand: boolean; readonly close: boolean; readonly open: boolean }; /** They cannot run, and one that runs stops. */ readonly dieselFails: readonly [boolean, boolean]; /** The turbine turns with the grid and gives power. */ readonly turbineReady: boolean; readonly condensateKgPerS: number; /** The intake is blocked: both sea pumps stop. */ readonly seaWaterLost: boolean; /** The motor has failed, of sea pumps A and B. */ readonly seaPumpFails: readonly [boolean, boolean]; /** And of condensate pumps 1 and 2. */ readonly condensatePumpFails: readonly [boolean, boolean]; readonly gridLost: boolean; /** Of the deaerator, from which the feedwater pumps draw. */ readonly tankLevel: number; readonly seconds: number }
export const stepElectrical = (from: Electrical, { startDiesel, stopDiesel, breaker, dieselFails, turbineReady, condensateKgPerS, seaWaterLost, seaPumpFails, condensatePumpFails, gridLost, tankLevel, seconds }: Asked): Electrical => {
  const sources = [sourceOf(from, 0), sourceOf(from, 1)] as const, live = sources.map(source => source !== 'none')
  const diesels = from.diesels.map((diesel, bus) => {
    if (dieselFails[bus]!) return { runs: false, seconds: 0, idleS: 0 }
    const needed = !from.gridLive
    if (!diesel.runs) return needed || startDiesel[bus]! ? { runs: true, seconds: 0, idleS: 0 } : diesel
    // A person stops it only while the grid carries its bus: without the grid the bus would lose its power.
    if (stopDiesel[bus]! && !needed && !gridLost) return { runs: false, seconds: 0, idleS: 0 }
    const idleS = needed || startDiesel[bus]! ? 0 : diesel.idleS + seconds
    return idleS >= dieselIdleS ? { runs: false, seconds: 0, idleS: 0 } : { runs: true, seconds: diesel.seconds + seconds, idleS }
  })
  // The reserve feedwater pump runs while one of the other two has no power; the second condensate pump while the first has none or has failed, and also when one is not enough.
  // Without water they stop, before they run dry.
  const hasWater = !feedPumpsDry(from, tankLevel)
  const firstTwo = [live[0]!, live[1]!], reserve = firstTwo.includes(false) && firstTwo.includes(true)
  const first = live[0]! && !condensatePumpFails[0]
  const second = live[1]! && !condensatePumpFails[1] && secondWanted(from, first, condensateKgPerS)
  return {
    // By hand the breaker stays as it is until a person presses: closed only with the turbine at its speed and the grid there, as by itself.
    gridLive: !gridLost, breakerClosed: !gridLost && turbineReady && (!breaker.byHand || (from.breakerClosed ? !breaker.open : breaker.close)), diesels,
    batteries: from.batteries.map((charge, bus) => live[bus]! ? Math.min(1, charge + seconds / chargingS) : Math.max(0, charge - seconds / batteryS)),
    feedPumps: [...firstTwo, reserve].map((driven, pump) => turned(from.feedPumps[pump]!, driven && hasWater, seconds)),
    condensatePumps: [first, second].map((driven, pump) => turned(from.condensatePumps[pump]!, driven, seconds)),
    seaPumps: live.map((driven, pump) => turned(from.seaPumps[pump]!, driven && !seaWaterLost && !seaPumpFails[pump]!, seconds)),
  }
}

/** Speed of a diesel, and what it gives to its bus. */
export const dieselSpeed = ({ diesels }: Electrical, bus: 0 | 1): number => diesels[bus]!.runs ? dieselRpm * Math.min(1, diesels[bus]!.seconds / dieselSpeedS) : 0
export const dieselKw = (state: Electrical, bus: 0 | 1, loads: readonly [number, number]): number => sourceOf(state, bus) === 'diesel' ? loads[bus] : 0
/** What the unit takes from the grid's side of its breaker: the buses fed from there. */
export const fromGridKw = (state: Electrical, loads: readonly [number, number]): number => state.gridLive ? loads[0] + loads[1] : 0
