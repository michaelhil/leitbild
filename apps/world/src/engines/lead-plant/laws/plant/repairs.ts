import type { LfrEventId } from '../model.ts'
import { units } from './graph.ts'
import { valueOf, type PlantValueName } from './values.ts'

// Work out in the plant that a person at the desk orders: people are sent, it takes its time, and then what was wrong is
// right again. One list for all of it. The calculation counts the time (sim/physics/work.ts), the unit sets right what
// was wrong when the time is over (sim/unit.ts), and an order that nothing asks for is refused in words (sim/orders.ts).
//
// What an instructor lets go wrong is hidden from everybody at the plant. So an order is judged by what a person can
// read, never by the fault itself: a refusal must not tell whether it is there. People sent to something that only
// looked wrong work their time and change nothing.

type Reads = (path: string) => unknown
const over = (read: Reads, path: string, limit: number): boolean => Number(read(path)) > limit
const silent = (read: Reads, ...measured: ReadonlyArray<string>): boolean => measured.some(path => read(path) !== true)

export interface Repair {
  readonly id: 'argonSupply' | 'argonBottles' | 'moistureMeter' | 'steamValve' | 'seal' | 'oxygenSensor' | 'seaIntake' | 'seaPump' | 'condensatePump' | 'makeUpPump' | 'makeUpTank' | 'outletThermometer' | 'inletThermometer'
  /** The order of it, pressed once, on the part that has the fault. */
  readonly order: string
  /** The reading of that part that says how many minutes the people still need. */
  readonly left: string
  /** How long they need, by the name of the value. */
  readonly minutes: PlantValueName
  /** What an instructor let go wrong, which the people set right. */
  readonly faults: ReadonlyArray<string>
  /** The instructor's event that takes the same back at once: when the time is over, the unit does what it does. None for the bottles and the tank of make-up water, which are filled instead. */
  readonly back?: LfrEventId
  /** Whether a person can read that the work is needed. */
  readonly shows: (read: Reads) => boolean
  /** What an order is told where it is not, without a full stop. */
  readonly notNeeded: (read: Reads) => string
}

const differC = valueOf('thermometersDifferC')
const tankShare = (read: Reads): number => Number(read('COND.makeUpLevel'))
const storeShare = (read: Reads): number => 100 * Number(read('VESSEL.argonStore')) / valueOf('argonStoreKg')

export const repairs: ReadonlyArray<Repair> = [
  {
    // A little argon flows to the vessel all the time, for its seals: none at all, and the supply is lost. Its alarm says so five seconds later.
    id: 'argonSupply', order: 'VESSEL.mendArgonSupply', left: 'VESSEL.minutesToArgonSupply', minutes: 'argonSupplyMendedMin', faults: ['VESSEL.argonLost'], back: 'argon-back',
    shows: read => !over(read, 'VESSEL-HOT.flowKgPerS', 0),
    notNeeded: () => 'Argon flows to the vessel: the supply is not lost, and there is nothing to mend',
  },
  {
    // Possible long before they are empty, so that nobody has to wait for an alarm.
    id: 'argonBottles', order: 'VESSEL.changeBottles', left: 'VESSEL.minutesToBottles', minutes: 'argonBottlesChangedMin', faults: [],
    shows: read => storeShare(read) <= valueOf('argonBottlesFullPercent'),
    notNeeded: read => `The bottles still hold ${Math.floor(storeShare(read))} % of their argon. They are changed at ${valueOf('argonBottlesFullPercent')} % or less`,
  },
  {
    // A tube that leaks shows the same moisture: then the people change a meter that was right.
    id: 'moistureMeter', order: 'VESSEL.changeMoistureMeter', left: 'VESSEL.minutesToMoistureMeter', minutes: 'moistureMeterChangedMin', faults: ['VESSEL.moistureDrifts'], back: 'moisture-meter-changed',
    shows: read => over(read, 'VESSEL.moisture', valueOf('moistureAlarmPpm')),
    notNeeded: () => `Moisture in the gas is not above ${valueOf('moistureAlarmPpm')} ppm: nothing says that the meter is off`,
  },
  {
    // Told to shut, a steam valve that still stands open says so on the card of its steam generator. The people free it, and it goes where it is told: shut.
    id: 'steamValve', order: 'HDR.freeSteamValve', left: 'HDR.minutesToSteamValve', minutes: 'steamValveFreedMin', faults: units.map(unit => `SG${unit}.steamValveSticks`), back: 'steam-valve-free',
    shows: read => units.some(unit => read(`SG${unit}.steamValveStuck`) === true),
    notNeeded: () => 'No steam valve that was told to shut stands open: nothing says that one sticks',
  },
  {
    // Low gas pressure brings air in at tight seals too: then the people find none that leaks.
    id: 'seal', order: 'OX.mendSeal', left: 'OX.minutesToSeal', minutes: 'sealMendedMin', faults: ['OX.airLeak'], back: 'air-stops',
    shows: read => over(read, 'VESSEL.nitrogen', valueOf('airInGasAlarmPpm')),
    notNeeded: () => `Nitrogen in the gas is not above ${valueOf('airInGasAlarmPpm')} ppm: nothing says that a seal leaks`,
  },
  {
    id: 'oxygenSensor', order: 'OX.changeSensor', left: 'OX.minutesToSensor', minutes: 'oxygenSensorChangedMin', faults: ['OX.sensorDrifts'], back: 'oxygen-sensor-changed',
    shows: read => read('OX.sensorsApart') === true,
    notNeeded: () => 'The four oxygen sensors agree: nothing says that one is off',
  },
  {
    // A sea pump without power stands too, with a clear intake.
    id: 'seaIntake', order: 'COND.clearIntake', left: 'COND.minutesToIntake', minutes: 'seaIntakeClearedMin', faults: ['COND.seaWaterLost'], back: 'sea-water-back',
    shows: read => ([['a', 'A'], ['b', 'B']] as const).some(([pump, bus]) => read(`SP.${pump}Stands`) === true && read(`BUS${bus}.energized`) === true),
    notNeeded: () => 'No sea pump stands while its bus has power: nothing says that the intake is blocked',
  },
  {
    // One that stands alone, with power on its bus, has lost its motor. With both standing the intake is the likelier cause: then the people find two sound motors.
    id: 'seaPump', order: 'SP.mendPump', left: 'SP.minutesToPump', minutes: 'pumpMendedMin', faults: ['SP.aFails', 'SP.bFails'], back: 'sea-pump-runs',
    shows: read => ([['a', 'A'], ['b', 'B']] as const).some(([pump, bus]) => read(`SP.${pump}Stands`) === true && read(`BUS${bus}.energized`) === true),
    notNeeded: () => 'No sea pump stands while its bus has power: nothing says that a pump has failed',
  },
  {
    id: 'condensatePump', order: 'CP.mendPump', left: 'CP.minutesToPump', minutes: 'pumpMendedMin', faults: ['CP.oneFails', 'CP.twoFails'], back: 'condensate-pump-runs',
    shows: read => read('CP.oneStands') === true || read('CP.twoStands') === true,
    // Pump 2 in reserve is not wanted: whether it has failed nobody can read, and the refusal must not tell.
    notNeeded: () => 'No condensate pump that is wanted stands while its bus has power: nothing says that one has failed',
  },
  {
    // It fails unseen while nobody wants it. Wanted, by a low condensate level or by a person's hand, it stands, and that can be read.
    id: 'makeUpPump', order: 'COND.mendMakeUpPump', left: 'COND.minutesToMakeUpPump', minutes: 'makeUpPumpMendedMin', faults: ['COND.makeUpPumpFails'], back: 'make-up-pump-runs',
    shows: read => read('COND.makeUpStands') === true,
    notNeeded: () => 'The make-up pump does not stand while it is wanted: nothing says that it has failed',
  },
  {
    // Possible long before the tank is low. When the people are done the water runs, and the tank fills by itself (sim/physics/steam.ts).
    id: 'makeUpTank', order: 'COND.fillMakeUpTank', left: 'COND.minutesToMakeUpWater', minutes: 'makeUpFillBeginsMin', faults: [],
    shows: read => read('COND.makeUpFills') !== true && tankShare(read) <= valueOf('makeUpTankFullPercent'),
    notNeeded: read => read('COND.makeUpFills') === true ? 'Water runs into the tank of make-up water already' : `The tank of make-up water still holds ${Math.floor(tankShare(read))} %. It is filled at ${valueOf('makeUpTankFullPercent')} % or less`,
  },
  {
    id: 'outletThermometer', order: 'CORE.changeOutletThermometer', left: 'CORE.minutesToOutletThermometer', minutes: 'thermometerChangedMin',
    faults: ['CORE.outletAReadsLow', 'CORE.outletBReadsHigh', 'CORE.outletASilent', 'CORE.outletBSilent'], back: 'outlet-thermometer-changed',
    shows: read => silent(read, 'CORE.measuredAtA', 'CORE.measuredAtB') || over(read, 'CORE.outletsDiffer', differC),
    notNeeded: () => `Both thermometers at the core outlet give a reading, and they are no more than ${differC} °C apart: nothing says that one is wrong`,
  },
  {
    id: 'inletThermometer', order: 'CORE.changeInletThermometer', left: 'CORE.minutesToInletThermometer', minutes: 'thermometerChangedMin',
    faults: ['CORE.inletReadsLow', 'COLD.bottomReadsHigh', 'CORE.inletSilent', 'COLD.bottomSilent'], back: 'inlet-thermometer-changed',
    shows: read => silent(read, 'CORE.measuredAtInlet', 'COLD.measuredAtBottom') || over(read, 'CORE.inletsDiffer', differC),
    notNeeded: () => `The thermometers at the core inlet and at the bottom of the pool give a reading, and they are no more than ${differC} °C apart: nothing says that one is wrong`,
  },
]
export type RepairId = Repair['id']
/** The repair that a control orders; none for any other control. */
export const repairOf = (order: string): Repair | undefined => repairs.find(repair => repair.order === order)
/** Whole minutes for seconds of work left, never less than are left. */
export const minutesLeft = (leftS: number): number => Math.ceil(leftS / 60)
