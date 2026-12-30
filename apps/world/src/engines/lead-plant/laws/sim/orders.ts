import { aPerson, lfrControls, type LfrControl, type LfrEventId } from '../model.ts'
import { evaluateCondition, type PlantInstance, type ProcessVariableValue, type Rule, type VariablePath } from '../plant-kit.ts'
import { units } from '../plant/graph.ts'
import { repairOf } from '../plant/repairs.ts'
import { valueOf } from '../plant/values.ts'
import { staysShut } from '../list.ts'
import type { LfrUnit } from './unit.ts'

// What a person's press asks of the unit, as orders for its next step, or the reason it is refused, in words.

export interface Order { readonly path: VariablePath; readonly value: ProcessVariableValue }
/** What a path reads, or, for an order still waiting for the next step, what it will read. */
export type Read = (path: string) => ProcessVariableValue

const order = (path: string, value: ProcessVariableValue): Order => ({ path: path as VariablePath, value })
const runs = (read: Read, unit: number): boolean => read(`LP${unit}.run`) === true

/**
 * What a controller does at the moment a person takes over, as a number asked for: by hand then starts from where the
 * plant stands, without a jump. Nobody can ask for more than all, though a flow may be a little above its full value.
 */
const whereItStands: Readonly<Record<string, (read: Read) => ReadonlyArray<Order>>> = {
  'CORE.rodsAutomatic': read => [order('CORE.rodDemand', read('CORE.rodPosition'))],
  'FP.feedAutomatic': read => [order('FP.feedDemand', Math.min(100, Number(read('FP.flow')) / valueOf('steamFlowKgPerS') * 100))],
  // Dosing by hand starts from none: nobody doses oxygen without meaning to.
  'OX.dosersAutomatic': () => [order('OX.doserDemand', 0)],
  // The make-up pump goes on as it is, running or standing, until a person says otherwise.
  'COND.makeUpAutomatic': read => [order('COND.makeUpRun', read('COND.makeUpRuns') === true)],
  'VESSEL.heatersAutomatic': read => [order('VESSEL.heaterDemand', Number(read('VESSEL.heaterPower')) / (10 * valueOf('leadHeaterMw')))],
  // A pump that is stopped keeps the speed it was asked for, so that it starts to that speed.
  'CORE.flowAutomatic': read => {
    const running = units.filter(unit => runs(read, unit)), speeds = running.map(unit => Math.min(100, Number(read(`LP${unit}.speed`)) / valueOf('leadPumpSpeedRpm') * 100))
    return [...running.map((unit, index) => order(`LP${unit}.speedDemand`, speeds[index]!)), ...(running.length === 0 ? [] : [order('CORE.flowDemand', speeds.reduce((sum, speed) => sum + speed, 0) / running.length)])]
  },
}
/** One number that is asked of several parts at once. */
const alsoAskedOf: Readonly<Record<string, ReadonlyArray<string>>> = { 'CORE.flowDemand': units.map(unit => `LP${unit}.speedDemand`) }

/** Why the shutdown rods are not drawn out now, in words: only a reactor that everything else holds down, in warm lead, is made ready for a start. */
const banksStay = (read: Read): string | undefined => {
  if (read('CORE.tripOrder') === true) return 'The trip still stands. Reset it first'
  if (read('CORE.rodsAutomatic') === true) return 'The regulating rods are automatic. Put them by hand first'
  const withdrawn = Number(read('CORE.rodPosition')), coldestC = Number(read('COLD.coldestLead'))
  if (withdrawn > 0) return `The regulating rods are still ${withdrawn < 1 ? 'a little' : `${withdrawn.toFixed(0)} %`} withdrawn. They go in first`
  if (coldestC < valueOf('coldLeadAlarmC')) return `The coldest lead is at ${Math.floor(coldestC)} °C. It has to be at ${valueOf('coldLeadAlarmC')} °C at least`
  return undefined
}
/** Why the regulating rods go no further out by hand, in words; undefined where they do. */
const rodsStay = (read: Read, asked: number): string | undefined => {
  if (asked > 0 && banksOf(read)) return 'The regulating rods stay in until both banks of shutdown rods are out'
  if (asked > valueOf('startRodsPercent') && read('CORE.starting') === true) return `Until the lead is hot no more than ${valueOf('startRodsPercent')} % can be asked for by hand: the reactor is critical near 50 %`
  return undefined
}
/** Why the make-up pump is not switched by hand now, in words; undefined where it is. Once it stands by hand it can always be stopped. */
const makeUpStays = (read: Read, run: boolean): string | undefined => {
  if (read('COND.makeUpAutomatic') === true) return 'The make-up pump is automatic. Put it by hand first'
  if (!run) return undefined
  const level = Number(read('COND.level'))
  if (!(Number(read('COND.makeUpLevel')) > 0)) return 'The tank of make-up water is empty: the pump has nothing to bring'
  if (level >= valueOf('makeUpHighPercent')) return `The condensate level is at ${Math.floor(level)} %. From ${valueOf('makeUpHighPercent')} % on the make-up pump does not run, or the condenser would fill with water`
  if (read('BUSA.energized') !== true && read('BUSB.energized') !== true) return 'No bus has power: the make-up pump cannot run'
  return undefined
}
const banksOf = (read: Read): boolean => Number(read('RODS.bankAInsertion')) > 0 || Number(read('RODS.bankBInsertion')) > 0

/** Why a press at a diesel or at the generator's breaker is not taken, in words: a press that is taken and does nothing would say that it was done. */
const pressStays = (read: Read, path: string): string | undefined => {
  const diesel = (['A', 'B'] as const).find(bus => path === `DG${bus}.stop`)
  if (diesel !== undefined) {
    if (Number(read(`DG${diesel}.speed`)) <= 0) return `Diesel ${diesel} stands already`
    return read('GRID.energized') === true ? undefined : `Diesel ${diesel} is not stopped while the grid is lost: bus ${diesel} would lose its power`
  }
  if (path !== 'GCB.close' && path !== 'GCB.open') return undefined
  if (read('GCB.automatic') === true) return 'The generator breaker is automatic. Put it by hand first'
  if (path === 'GCB.open') return read('GCB.closed') === true ? undefined : 'The generator breaker is open already'
  if (read('GCB.closed') === true) return 'The generator breaker is closed already'
  if (read('GRID.energized') !== true) return 'The grid is lost. The generator breaker closes only onto a grid that is there'
  const full = valueOf('turbineSpeedRpm'), rpm = Number(read('TG.speed'))
  if (read('TG.tripped') === true) return `The turbine is tripped. Reset its trip first: the breaker closes only at ${full} turns a minute`
  return rpm >= full ? undefined : `The turbine turns at ${Math.floor(rpm)} of ${full} turns a minute. The breaker closes only at full speed`
}

/** The orders of one control; throws why it is refused. */
export const controlOrders = (read: Read, path: string, value: ProcessVariableValue | undefined): ReadonlyArray<Order> => {
  const control = lfrControls.find(candidate => candidate.path === path)
  if (control === undefined) throw new Error(`LFR-01 has no control ${path}`)
  return ordersOf[control.form](read, control as never, value)
}
type OrdersOf = { readonly [Form in LfrControl['form']]: (read: Read, control: Extract<LfrControl, { form: Form }>, value: ProcessVariableValue | undefined) => ReadonlyArray<Order> }
const ordersOf: OrdersOf = {
  press: (read, { path, label }, value) => {
    if (value !== undefined) throw new Error(`${label} is a pushbutton and takes no value`)
    const repair = repairOf(path)
    if (repair !== undefined) {
      // Pressed and not yet taken in, people are as good as on their way.
      const left = read(path) === true ? valueOf(repair.minutes) : Number(read(repair.left))
      if (left > 0) throw new Error(`People are at it already, about ${left} min left`)
      if (!repair.shows(read)) throw new Error(repair.notNeeded(read))
    }
    const stays = pressStays(read, path)
    if (stays !== undefined) throw new Error(stays)
    return [order(path, true)]
  },
  switch: (read, { path, label, on, off }, value) => {
    if (typeof value !== 'boolean') throw new Error(`${label} is either "${on}" (true) or "${off}" (false)`)
    const pump = value ? units.find(unit => path === `LP${unit}.run`) : undefined
    if (value && read(path) !== true && path === 'RODS.draw') {
      const stays = banksOf(read) ? banksStay(read) : undefined
      if (stays !== undefined) throw new Error(stays)
      // What was asked of the regulating rods before the trip would send them out as soon as both banks are.
      return [order(path, true), ...(banksOf(read) ? [order('CORE.rodDemand', 0)] : [])]
    }
    if (value && read(path) !== true && path === 'CORE.rodsAutomatic' && Number(read('CORE.neutronPower')) < valueOf('rodsAutomaticPercent')) throw new Error(`The regulating rods hold the outlet temperature from ${valueOf('rodsAutomaticPercent')} % neutron power on. Bring the reactor there by hand first`)
    if (path === 'COND.makeUpRun') { const stays = makeUpStays(read, value); if (stays !== undefined) throw new Error(stays) }
    // The protection holds both off: a press that is taken and does nothing would say that they run.
    const shutOff = units.find(unit => read(`SG${unit}.tubeBreak`) === true && (pump === unit || !value && path === `SG${unit}.isolate`))
    if (shutOff !== undefined) throw new Error(`${label} stays ${pump === undefined ? 'isolated' : 'off'}: a tube of steam generator ${shutOff} is broken`)
    // Its motor protection tells that, so a person can read it: no start turns a rotor that stands fast.
    if (pump !== undefined && read(`LP${pump}.stuck`) === true) throw new Error(`${label} stays off: its rotor is stuck, and it cannot be started again`)
    // Lead that is nearly frozen would load the wheel and its bearing.
    const itsLeadC = pump === undefined ? Infinity : Number(read(`SG${pump}.leadOutletTemperature`))
    if (read(path) !== true && itsLeadC < valueOf('pumpStartC')) throw new Error(`${label} is not started into lead below ${valueOf('pumpStartC')} °C. The lead behind its steam generator is at ${Math.floor(itsLeadC)} °C`)
    return [order(path, value), ...(!value && read(path) === true ? whereItStands[path]?.(read) ?? [] : [])]
  },
  number: (read, { path, label, min, max, unit, automatic, whyNotLess, setBy = [] }, value) => {
    if (typeof value !== 'number') throw new Error(`${label} takes a number`)
    if (value < min && whyNotLess !== undefined) throw new Error(whyNotLess)
    if (value < min || value > max) throw new Error(`${label} is between ${min} and ${max} ${unit}`)
    if (automatic !== undefined && read(automatic) === true) throw new Error(`${lfrControls.find(control => control.path === automatic)!.label} is automatic. Put it by hand first`)
    const stays = path === 'CORE.rodDemand' ? rodsStay(read, value) : undefined
    if (stays !== undefined) throw new Error(stays)
    // From now on it is a person's number.
    return [...[path, ...alsoAskedOf[path] ?? []].map(one => order(one, value)), ...setBy.map(({ path, who }) => order(path, who === aPerson))]
  },
}

/** The thermometers that can go wrong, two at the core outlet and two in the lead before the core. */
type WrongThermometer = 'outlet-a-low' | 'outlet-b-high' | 'core-inlet-low' | 'pool-bottom-high'
const wrongThermometers: Readonly<Record<WrongThermometer, string>> = { 'outlet-a-low': 'CORE.outletAReadsLow', 'outlet-b-high': 'CORE.outletBReadsHigh', 'core-inlet-low': 'CORE.inletReadsLow', 'pool-bottom-high': 'COLD.bottomReadsHigh' }
const isThermometer = (event: LfrEventId): event is WrongThermometer => event in wrongThermometers
/** The same four without a reading: two of them, or all, can be so at once. */
type SilentThermometer = 'outlet-a-silent' | 'outlet-b-silent' | 'core-inlet-silent' | 'pool-bottom-silent'
const silentThermometers: Readonly<Record<SilentThermometer, readonly [silent: string, wrong: string]>> = {
  'outlet-a-silent': ['CORE.outletASilent', 'CORE.outletAReadsLow'], 'outlet-b-silent': ['CORE.outletBSilent', 'CORE.outletBReadsHigh'], 'core-inlet-silent': ['CORE.inletSilent', 'CORE.inletReadsLow'], 'pool-bottom-silent': ['COLD.bottomSilent', 'COLD.bottomReadsHigh'],
}
const isSilent = (event: LfrEventId): event is SilentThermometer => event in silentThermometers
/** Events that are one order each; the lead pumps are found first. */
const oneOrder: Readonly<Record<Exclude<LfrEventId, 'tube-leaks' | 'steam-valve-sticks' | 'steam-valve-free' | 'lead-pump-stops' | 'lead-pump-seizes' | 'all-lead-pumps-stop' | 'all-power-lost' | 'diesels-back' | WrongThermometer | SilentThermometer | 'outlet-thermometer-changed' | 'inlet-thermometer-changed' | 'sea-pump-runs' | 'condensate-pump-runs'>, Order>> = {
  'outlet-a-back': order('CORE.outletASilent', false), 'outlet-b-back': order('CORE.outletBSilent', false), 'core-inlet-back': order('CORE.inletSilent', false), 'pool-bottom-back': order('COLD.bottomSilent', false),
  'turbine-trip': order('TG.trip', true),
  'top-heater-steam-lost': order('TOP.steamLost', true), 'top-heater-steam-back': order('TOP.steamLost', false),
  'sea-water-lost': order('COND.seaWaterLost', true), 'sea-water-back': order('COND.seaWaterLost', false),
  'sea-pump-stops': order('SP.aFails', true), 'sea-pump-b-stops': order('SP.bFails', true), 'condensate-pump-stops': order('CP.oneFails', true), 'condensate-pump-2-stops': order('CP.twoFails', true), 'make-up-pump-fails': order('COND.makeUpPumpFails', true), 'make-up-pump-runs': order('COND.makeUpPumpFails', false),
  'feed-valve-sticks': order('SG1.feedValveSticks', true), 'feed-valve-free': order('SG1.feedValveSticks', false),
  'self-isolation-lost': order('SG1.staysOpen', true), 'self-isolation-back': order('SG1.staysOpen', false),
  'safety-valve-sticks': order('SG1.safetyValveSticks', true), 'safety-valve-shuts': order('SG1.safetyValveSticks', false),
  'grid-lost': order('GRID.lost', true), 'grid-back': order('GRID.lost', false),
  'dampers-fall-shut': order('DMP.fallenShut', true), 'dampers-free': order('DMP.fallenShut', false),
  'heaters-lost': order('VESSEL.heatersLost', true), 'heaters-back': order('VESSEL.heatersLost', false),
  'tube-breaks': order('SG1.tubeBroken', true),
  'air-gets-in': order('OX.airLeak', true), 'air-stops': order('OX.airLeak', false),
  'slag-loosens': order('CORE.slagLoosens', true), 'vessel-leaks': order('COLD.vesselLeaks', true),
  'oxygen-sensor-off': order('OX.sensorDrifts', true), 'oxygen-sensor-changed': order('OX.sensorDrifts', false),
  'argon-lost': order('VESSEL.argonLost', true), 'argon-back': order('VESSEL.argonLost', false),
  'argon-valve-sticks': order('VESSEL.argonValveSticks', true), 'argon-valve-free': order('VESSEL.argonValveSticks', false),
  'moisture-meter-off': order('VESSEL.moistureDrifts', true), 'moisture-meter-changed': order('VESSEL.moistureDrifts', false),
}
/** One of several, always the same for the same words, and as good as by chance for others (FNV-1a). */
const pick = <One>(from: ReadonlyArray<One>, words: string): One => {
  let mixed = 0x811c9dc5
  for (const letter of words) mixed = Math.imul(mixed ^ letter.codePointAt(0)!, 0x01000193) >>> 0
  return from[((mixed ^ mixed >>> 15) >>> 0) % from.length]!
}
/** The orders of one event; throws why it cannot happen now. `when` says which session it is and how long it has run: a tube leaks in another steam generator each time, or whoever has played a scene once would know where to look. */
export const eventOrders = (read: Read, event: LfrEventId, when: string): ReadonlyArray<Order> => {
  if (event === 'tube-leaks') {
    const inService = units.filter(unit => read(`SG${unit}.isolate`) !== true), leaks = (unit: number): boolean => read(`SG${unit}.tubeLeaks`) === true || read(`SG${unit}.tubeBroken`) === true
    if (inService.some(leaks)) throw new Error('A tube leaks already')
    if (inService.length === 0) throw new Error('No steam generator is in service')
    // Where a steam valve sticks already, the tube of that unit leaks: so the two meet, whichever comes first.
    const stuck = inService.filter(unit => read(`SG${unit}.steamValveSticks`) === true)
    return [order(`SG${pick(stuck.length > 0 ? stuck : inService, when)}.tubeLeaks`, true)]
  }
  if (event === 'steam-valve-sticks') {
    if (units.some(unit => read(`SG${unit}.steamValveSticks`) === true)) throw new Error('A steam valve sticks already')
    // The valve of the unit whose tube leaks or is broken, so that this unit cannot be isolated; with no such tube, that of the first, where "A tube breaks" breaks one.
    const unit = units.find(unit => read(`SG${unit}.tubeLeaks`) === true || read(`SG${unit}.tubeBroken`) === true) ?? 1
    if (read(`SG${unit}.isolate`) === true || read(`SG${unit}.filling`) === true) throw new Error(`The steam valve of steam generator ${unit} does not stand wide open: it is shut, or on its way. Only an open valve sticks open`)
    return [order(`SG${unit}.steamValveSticks`, true)]
  }
  if (event === 'steam-valve-free') return units.map(unit => order(`SG${unit}.steamValveSticks`, false))
  // With both of a pair wrong they would agree, and nothing on the plant would show it. One wrong in each pair is no exercise anybody has tried.
  if (isThermometer(event)) {
    const path = wrongThermometers[event]
    if (Object.values(wrongThermometers).some(other => other !== path && read(other) === true)) throw new Error('Another thermometer is wrong already. Have it changed first')
    if (Object.values(silentThermometers).some(([silent]) => read(silent) === true)) throw new Error('A thermometer gives no reading. Let it read again first')
    // Those before the core are for a unit at power: what a crew sees and does then is what the pages describe.
    if ((event === 'core-inlet-low' || event === 'pool-bottom-high') && (read('CORE.shutDown') === true || read('CORE.starting') === true)) throw new Error('The unit is not at power. This thermometer goes wrong at power only')
    return [order(path, true)]
  }
  // One that reads wrong may fall silent itself. With another one wrong, nobody could tell by what is left, and no exercise has tried it.
  if (isSilent(event)) {
    const [silent, ownWrong] = silentThermometers[event]
    if (Object.values(wrongThermometers).some(other => other !== ownWrong && read(other) === true)) throw new Error('Another thermometer is wrong. Have it changed first')
    return [order(silent, true)]
  }
  if (event === 'outlet-thermometer-changed') return ['CORE.outletAReadsLow', 'CORE.outletBReadsHigh', 'CORE.outletASilent', 'CORE.outletBSilent'].map(path => order(path, false))
  if (event === 'inlet-thermometer-changed') return ['CORE.inletReadsLow', 'COLD.bottomReadsHigh', 'CORE.inletSilent', 'COLD.bottomSilent'].map(path => order(path, false))
  if (event === 'sea-pump-runs') return ['SP.aFails', 'SP.bFails'].map(path => order(path, false))
  if (event === 'condensate-pump-runs') return ['CP.oneFails', 'CP.twoFails'].map(path => order(path, false))
  if (event === 'all-power-lost') return [order('GRID.lost', true), order('DGA.fails', true), order('DGB.fails', true)]
  if (event === 'diesels-back') return [order('DGA.fails', false), order('DGB.fails', false)]
  if (event !== 'lead-pump-stops' && event !== 'lead-pump-seizes' && event !== 'all-lead-pumps-stop') return [oneOrder[event]]
  const running = units.filter(unit => runs(read, unit))
  if (running.length === 0) throw new Error('All lead pumps are stopped already')
  // The fault alone: the pump's own protection puts its switch to "Stop" a second later, and only then is the next pump the first that runs.
  if (event === 'lead-pump-seizes') return [order(`LP${running[0]}.seizes`, true)]
  return (event === 'lead-pump-stops' ? running.slice(0, 1) : running).map(unit => order(`LP${unit}.run`, false))
}

/** What a trip orders of the plant, and what a reset takes back. */
const tripOrders = ['CORE.tripOrder', 'TG.tripOrder'] as const
const writesTrip = (rule: Rule): boolean => rule.effects.some(effect => effect.type === 'writeSignal' && 'path' in effect.signal && (tripOrders as ReadonlyArray<string>).includes(String(effect.signal.path)))
/** The turbine's trip after a reactor trip: its cause is the order that the same reset takes back. */
const followsOrder = ({ condition }: Rule): boolean => condition.type === 'comparison' && 'path' in condition.signal && String(condition.signal.path) === 'CORE.tripOrder'
const banks = [['RODS.heavyRodsIn', 'gravity bank'], ['RODS.lightRodsIn', 'spring bank']] as const

export interface TripReset {
  /** The rules a reset clears. */
  readonly ruleIds: ReadonlyArray<string>
  readonly orders: ReadonlyArray<Order>
  /** Why it is refused now, in words, without a full stop. */
  readonly refused?: string
}
/** The reset of the trips that stand; undefined while none does. */
export const tripReset = ({ plant, runtime }: Pick<PlantInstance, 'plant' | 'runtime'>): TripReset | undefined => {
  const is = (path: string): boolean => runtime.readVariable(path as VariablePath) === true
  if (!tripOrders.some(is)) return undefined
  const rules = plant.automation.rules.filter(writesTrip)
  const standing = rules.find(rule => !followsOrder(rule) && evaluateCondition({ system: plant, runtime, condition: rule.condition }).matches)
  const missing = is('CORE.tripOrder') ? banks.find(([path]) => !is(path)) : undefined
  const stays = staysShut(path => Number(runtime.readVariable(path as VariablePath)))
  const refused = stays !== undefined ? `${stays[0]!.toUpperCase()}${stays.slice(1)}, and the unit stays shut down` : standing !== undefined ? `"${standing.label ?? standing.id}" still stands` : missing !== undefined ? `The ${missing[1]} of the shutdown rods is not in` : undefined
  return { ruleIds: rules.map(rule => rule.id), orders: tripOrders.map(path => order(path, false)), ...(refused === undefined ? {} : { refused }) }
}
type ResetActuation = LfrUnit['instance']['protection']['resetActuation']
/** Resets the trips that stand, for whoever acts; throws why it is refused. Gives back what the protection reports of it. */
export const resetTrip = (instance: LfrUnit['instance'], acting: Omit<Parameters<ResetActuation>[0], 'ruleId' | 'elapsedMs'>): ReturnType<ResetActuation> => {
  const reset = tripReset(instance), { runtime, protection } = instance
  if (reset === undefined) throw new Error('No trip stands')
  if (reset.refused !== undefined) throw new Error(reset.refused)
  const events = reset.ruleIds.flatMap(ruleId => protection.resetActuation({ ...acting, ruleId, elapsedMs: runtime.elapsedMs() }))
  // The protection's own orders, which no person can write: only this reset takes them back.
  for (const { path, value } of reset.orders) runtime.writeCommand({ type: 'setVariable', path, value })
  return events
}
