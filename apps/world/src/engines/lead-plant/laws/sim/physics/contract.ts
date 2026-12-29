import type { ProcessVariableValue } from '../../plant-kit.ts'
import { valueOf } from '../../plant/values.ts'

// The joints of the calculation. It has two halves: the lead side (primary.ts: core, rods, lead circuit, air path) and
// the steam side (steam.ts: steam generators, turbine, feedwater, electrical supply). Each step runs so (plant.ts):
//   1. the lead side works out how the lead flows;
//   2. the steam side takes that lead through its generators and gives back what it carries when it leaves;
//   3. the lead side books what left and what came back, with the same numbers.
// What passes between them is heat and mass per second, worked out once and used by both. The only temperature handed
// over is that of lead entering a generator, and the heat it carries is booked from that same number.

/** Generator output, MW, at tenths of full feedwater from none to all: this calculation's own steady state, which the whole plant's test holds. Below three tenths a straight line to nothing. */
const outputAtTenths = [0, 5.4, 10.7, 16.1, 21.2, 27, 32.8, 38.9, 45, 51.3, valueOf('grossPowerMw')]
/** The share of full feedwater, and of full lead flow, that brings the load asked for: a turbine gives less for its steam at part load. */
export const shareForLoad = (mw: number): number => {
  const above = outputAtTenths.findIndex(output => output >= mw)
  if (above === 0) return 0
  if (above < 0) return mw / valueOf('grossPowerMw')
  const [low, high] = [outputAtTenths[above - 1]!, outputAtTenths[above]!]
  return (above - 1 + (mw - low) / (high - low)) / 10
}

/** What people, controllers and the rules ask for, by the path of the graph. */
export type Orders = (path: string) => ProcessVariableValue
/** What the unit reads, by the path of the graph: one value for every reading that is not an order. */
export type Readings = Readonly<Record<string, number | boolean>>

/** Of lead: kJ/kg for each kelvin. One number everywhere, so that a balance closes to the last digit. */
export const leadHeatCapacity = 0.146
/** The heat a stream of lead carries, in kW, counted from 0 °C. */
export const leadHeatKw = (kgPerS: number, temperatureC: number): number => Math.abs(kgPerS) * leadHeatCapacity * temperatureC

export type Eight<T> = readonly [T, T, T, T, T, T, T, T]
export const eight = <T>(make: (index: number) => T): Eight<T> => [0, 1, 2, 3, 4, 5, 6, 7].map(make) as unknown as Eight<T>

/** The lead through one steam generator: forwards from the hot pool, or backwards from the leg behind it. */
export interface LeadThrough { /** Below zero: backwards. */ readonly kgPerS: number; /** Of the lead where it enters. */ readonly enteringC: number; /** The share of its tubes that stands in lead: only those take heat. */ readonly covered: number }

/** From the lead side to the steam side. */
export interface FromLead {
  readonly through: Eight<LeadThrough>
  /** The lead before the core, and what the controllers go by of the two thermometers in it, at the core inlet and at the bottom of the pool: what each shows, or last showed. */
  readonly coreInletC: number; readonly inletsShownC: readonly [number, number]
  /** Which of these two give no reading to go by. */
  readonly inletsOnHold: readonly [boolean, boolean]
  readonly coreOutletC: number
  /** Mean of all lead: what is held after a trip. */
  readonly meanLeadC: number
  /** Of the cold pool: what is held at a start. */
  readonly coldPoolC: number
  /** From a trip on until both banks of shutdown rods are out again. */
  readonly shutDown: boolean
  /** Heat of the reactor now, decay heat included. */
  readonly reactorKw: number
  readonly decayKw: number
  readonly leadPumpKw: Eight<number>
  /** What the lead heaters take from bus A and from bus B. */
  readonly heaterKw: readonly [number, number]
}

/** The one of those two that feedwater and regulating rods go by. */
export const inletInUse = ({ inletsShownC }: Pick<FromLead, 'inletsShownC'>, orders: Orders): number => inletsShownC[orders('CORE.inletFromBottom') === true ? 1 : 0]

/** Whether that one gives no reading to go by. */
export const inletOnHold = ({ inletsOnHold }: Pick<FromLead, 'inletsOnHold'>, orders: Orders): boolean => inletsOnHold[orders('CORE.inletFromBottom') === true ? 1 : 0]

/** From the steam side to the lead side. */
export interface FromSteam {
  /** The feedwater holds the lead and follows no load: from a trip on, and through a start until the lead is hot. */
  readonly holdsLead: boolean
  /** What the lead carries as it leaves each generator (leadHeatKw). */
  readonly leavingKw: Eight<number>
  /** Whether bus A and bus B have power. Lead pumps 1, 3, 5 and 7 hang on A, the others on B. */
  readonly buses: readonly [boolean, boolean]
  /** For so many seconds a bus or a battery still drives the air dampers: without end while a bus has power. */
  readonly dampersDrivenS: number
  /** Feedwater into all generators together. */
  readonly feedKgPerS: number
  /** The load the plant makes its way to, as a share of full load: feedwater and lead pumps follow the same course. */
  readonly loadShare: number
  /** What lead frozen on the tubes of each generator would take from the pumps at full flow, Pa. */
  readonly frozenPa: Eight<number>
  /** Steam that broken tubes let into the gas over the lead. */
  readonly leakKgPerS: number
  /** Emptied from isolated units into the relief tank, and the heat in it. */
  readonly blownKgPerS: number; readonly blownKw: number
  /** Of all tube surfaces. */
  readonly coldestTubeC: number
}

/** A half's own heat account over one step, so that a test can hold it: what it holds now, and what crossed its edge. */
export interface HeatBook { readonly storedKj: number; readonly inKw: number; readonly outKw: number }

/** The layout of the saved state (state.ts); it changes with it, and a save of another layout is refused. */
export const stateLayout = 20
