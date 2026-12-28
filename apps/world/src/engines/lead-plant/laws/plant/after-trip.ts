import type { Condition } from '../plant-kit.ts'
import { all, any, not, reads } from './conditions.ts'
import { pairs } from './graph.ts'
import { valueOf } from './values.ts'

// How the lead stands once the reactor is shut down: judged here and nowhere else. The mode, the safety functions, the
// alarms, the list and the display all take their limits and words from here. They are facts, true at the second they are
// read: what to do stands in the procedure that the list names (procedures.ts).

export const celsius = (name: Parameters<typeof valueOf>[0]): string => `${Math.round(valueOf(name))} °C`

/** The mean lead moves by less than this in an hour: it is not said to cool or to warm. */
export const keepsKPerH = 1
/** Falling slower than this, it is as good as held. */
const hardlyKPerH = 10
const coldest = (name: 'coldLeadActionC' | 'coldLeadAlarmC') => reads('COLD.coldestLead', '<', valueOf(name))
const pool = 'COLD.temperature', change = 'COLD.changePerHour'
const besideStandby = (byK: number): string => `${Math.round(valueOf('standbyLeadC') + byK)} °C`

/** Any steam generator has feedwater. */
export const feeding = reads('FWH.flow', '>', 0.1)

export interface LeadState {
  readonly id: string
  /** What the unit says it is in. */
  readonly label: string
  readonly shortLabel: string
  readonly holds: Condition
  /** Whether it is so in every ordinary trip, at one time or another. */
  readonly good: boolean
  readonly meaning: string
}
const state = (good: boolean, id: string, label: string, shortLabel: string, holds: Condition, meaning: string): LeadState => ({ id, label: `Shut down, ${label}`, shortLabel, holds, good, meaning })

export const leadStates = {
  freezing: state(false, 'freezing', 'lead close to freezing', 'Lead near freezing', any(coldest('coldLeadActionC'), ...pairs.map(pair => reads(`SG${pair}.coldestTubeTemperature`, '<=', valueOf('coldTubeUrgentC')))), `Somewhere lead is below ${celsius('coldLeadActionC')} or a tube at ${celsius('coldTubeUrgentC')} or less, and lead freezes at ${celsius('leadFreezingC')}.`),
  cold: state(false, 'cold', 'lead too cold', 'Lead too cold', coldest('coldLeadAlarmC'), `Somewhere lead is below ${celsius('coldLeadAlarmC')}, and it freezes at ${celsius('leadFreezingC')}.`),
  tooHot: state(false, 'too-hot', 'lead too hot', 'Lead too hot', reads(pool, '>', valueOf('hotStandbyAlarmC')), `The lead in the cold pool is above ${celsius('hotStandbyAlarmC')}.`),
  tooFast: state(false, 'too-fast', 'lead cools too fast', 'Cools too fast', reads(change, '<', -valueOf('cooldownAlarmKPerH')), `The lead has cooled by more than ${valueOf('cooldownAlarmKPerH')} °C an hour over the last minutes.`),
  sinks: state(false, 'sinks', 'lead gets too cool', 'Gets too cool', all(reads(pool, '<', valueOf('standbyLeadC') - 10), reads(change, '<', -hardlyKPerH)), `The lead in the cold pool is below ${besideStandby(-10)}, and all lead has cooled by more than ${hardlyKPerH} °C an hour over the last minutes.`),
  // Not "held": without power it can be on its way through. How long it stays there, the hours say.
  between: state(true, 'between', `lead at ${Math.round(valueOf('coldLeadAlarmC'))} to ${besideStandby(10)}`, `${Math.round(valueOf('coldLeadAlarmC'))} to ${besideStandby(10)}`, all(reads(pool, '<=', valueOf('standbyLeadC') + 10), reads(change, '>=', -hardlyKPerH)), `The lead in the cold pool is between ${celsius('coldLeadAlarmC')} and ${besideStandby(10)}.`),
  cools: state(true, 'cools', 'lead cools', 'Lead cools', reads(change, '<=', -keepsKPerH), 'The lead has cooled over the last minutes.'),
  steady: state(true, 'steady', 'lead hardly warms or cools', 'Hardly changes', reads(change, '<', keepsKPerH), `The lead has warmed or cooled by less than ${keepsKPerH} °C an hour over the last minutes.`),
  // In every trip the lead warms for some minutes, by up to 29 °C an hour (calculated), as fast as when it loses its pumps. What tells them apart is the feedwater.
  settles: state(true, 'settles', 'lead warms, water flows', 'Warms, water flows', feeding, 'The lead has warmed over the last minutes, and feedwater flows.'),
  warms: state(false, 'warms', 'lead warms, no feedwater', 'Warms, no water', not(feeding), 'The lead has warmed over the last minutes, and no feedwater flows.'),
} as const satisfies Record<string, LeadState>
/** The first that holds is the state. The last two cover all that is left. */
export const leadStateList: ReadonlyArray<LeadState> = Object.values(leadStates)

/** A procedure for a unit at power, by its name in the wiki: for moisture in the gas over the lead, or a gas vent almost wide open. */
export const gasProcedure = { id: 'LFR01-GAS', title: 'Steam in the gas?' } as const
/** The alarms it is written for, by their rules' names. */
export const gasProcedureAlarms: ReadonlyArray<string> = ['alarm-moisture', 'alarm-moisture-high', 'alarm-gas-high']
/** At power as well: the two thermometers at the core outlet differ, or one of them gives no reading. Moisture in the gas goes first, a leak leaves less time. */
export const outletProcedure = { id: 'LFR01-OUTLET', title: 'Core outlet: A and B differ' } as const
export const outletProcedureAlarms: ReadonlyArray<string> = ['alarm-outlets-differ', 'alarm-outlet-a-silent', 'alarm-outlet-b-silent']
/** And the two in the lead before the core. */
export const inletProcedure = { id: 'LFR01-INLET', title: 'Core inlet and pool bottom differ' } as const
export const inletProcedureAlarms: ReadonlyArray<string> = ['alarm-inlets-differ', 'alarm-inlet-silent', 'alarm-bottom-silent']
/** The procedures for a shut-down unit, by their names in the wiki. The list, and one alarm, name them; one fits at a time (list.ts). */
export const afterTripProcedures = {
  trip: { id: 'LFR01-TRIP', title: 'After a reactor trip' },
  noPower: { id: 'LFR01-NOPOWER', title: 'No power, hold the lead with the dampers' },
  start: { id: 'LFR01-START', title: 'Start up again' },
} as const
/** From so many hours after the trip on, the air alone can take the decay heat: then the dampers hold the lead without power. */
export const dampersHoldFromH = 48
/** A setting of the dampers is good for so many hours: the procedure without power asks for them to each limit (LFR01-NOPOWER, Step 1). */
export const dampersGoodForH = 16

/** Part of the core gets too little lead: the same limit as the alarm that says so. */
export const partTooHot = reads('CORE.outletSpread', '>', valueOf('spreadAlarmK'))
/** The alarm that says so, by its rule's name. Once it has come, slow pumps let that part get hot again. */
export const partTooHotAlarm = 'alarm-spread'

/** The lead heaters heat while the air cools: more than a fifth open, the dampers take most of what they can. */
export const heatersAgainstAir = all(reads('VESSEL.heaterPower', '>', 0), reads('DMP.position', '>', 20))
