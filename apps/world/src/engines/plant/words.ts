// The names a part of the plant has in the scenario model: of its variables and of what can be requested of it. The plant's own model
// says its parts and their numbers; this file only gives them words, by one rule, so the definitions (tools/write-parts.ts) and the
// engine always say the same.
import type { CompiledComponent, CompiledPlantGraph, VariablePath } from '../../plugins/process-plant/graph/index.ts'
import type { Data } from '@leitbild/scenario'

/** How a unit of the plant's model is said: the unit of the table, or words where the table has none. */
const UNITS: { readonly [unit: string]: { readonly unit?: string; readonly inWords?: string } } = {
  fraction: { unit: '1' }, percent: { unit: '%' }, count: { unit: 'count' }, amps: { unit: 'A' }, volts_dc: { unit: 'V' }, boolean: {},
  pcm: { inWords: 'pcm, a hundred-thousandth' }, cps: { inWords: 'counts a second' }, MJ: { inWords: 'MJ' }, ppm: { inWords: 'parts in a million' },
  'degC/s': { inWords: 'kelvin a second' }, DPM: { inWords: 'decades a minute' }, 'mSv/h': { inWords: 'mSv/h' }, 'kJ/kg': { inWords: 'kJ/kg' },
}
/** What stands at the end of a name in the plant's model to say its unit. The definition says the unit, so the name need not. */
const ENDS = /(?:KgPerS|CPerS|MSvPerH|KjPerKg|MPa|Percent|Fraction|Celsius|Amps|Rpm|Ppm|Pcm|Cps|Dpm|Vdc|Kg|Kw|Kv|Mw|Mj|Hz|Pa|M3|C|S)$/
const TEMPERATURE = 273.15

export const kebab = (x: string): string => x.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z])([A-Z][a-z])/g, '$1-$2').toLowerCase()

/** The name without its unit, and one that tells what is ordered from what is: the plant's model calls these "running" and "runningState". */
const bare = (local: string, all: ReadonlyMap<string, unknown>): string => {
  if (all.has(`${local}State`)) return `ordered-${kebab(local)}`
  if (local.endsWith('State') && all.has(local.slice(0, -5))) return kebab(local.slice(0, -5))
  return local.endsWith('Command') ? `ordered-${kebab(local.slice(0, -7))}` : kebab(local.replace(ENDS, ''))
}

type Described = CompiledComponent['variables'][number]
export type Word = {
  readonly name: string; readonly said: Described; readonly unit?: string; readonly inWords?: string
  /** What the plant computed, as a look tells it: kelvin for degrees Celsius, and six digits, which is more than the law knows. */
  readonly tell: (x: Data) => Data
}
export const localOf = (path: VariablePath | string): string => String(path).slice(String(path).indexOf('.') + 1)

export const wordOf = (said: Described, name: string): Word => {
  const { unit } = said, warm = unit === 'degC' && said.quantity === 'temperature'
  return {
    name, said, ...(unit === 'degC' ? { unit: warm ? 'K' : 'dK' } : UNITS[unit] ?? { unit }),
    tell: x => (typeof x === 'number' ? +(warm ? x + TEMPERATURE : x).toPrecision(6) : x),
  }
}
export type Words = ReadonlyMap<string, ReadonlyMap<string, Word>>
/** For each sort of part, the words of its variables by their names in the plant's model. A fault that was put in is none of them:
 *  nobody at the plant reads it, only what follows from it. */
export const wordsOf = (graph: CompiledPlantGraph): Words => {
  const sorts = new Map<string, Map<string, Described>>()
  for (const part of graph.components) {
    const all = sorts.get(part.kind) ?? new Map<string, Described>()
    sorts.set(part.kind, all)
    for (const said of part.variables) if (said.actuation !== 'faultInjection') all.set(localOf(said.path), said)
  }
  return new Map([...sorts].map(([sort, all]) => {
    const short = [...all.keys()].map(local => bare(local, all)), once = (name: string): boolean => short.filter(other => other === name).length === 1
    return [sort, new Map([...all].map(([local, said], i) => [local, wordOf(said, once(short[i]!) ? short[i]! : kebab(local))]))]
  }))
}

/** What an operator orders of a part, by the name of what is ordered in the plant's model. `is`: what the action orders. Left out: it is sent. */
export type Order = { readonly action: string; readonly means: string; readonly is?: boolean }
export const ORDERS: { readonly [local: string]: readonly Order[] } = {
  running: [{ action: 'start', is: true, means: 'order it to run; it runs while it has power' }, { action: 'stop', is: false, means: 'order it to stop' }],
  speedFraction: [{ action: 'set speed', means: 'order how fast it turns, as a share of its rated speed' }],
  startCommand: [{ action: 'start', is: true, means: 'order it to start' }, { action: 'stop', is: false, means: 'take the order to start back' }],
  closed: [{ action: 'close', is: true, means: 'order it closed' }, { action: 'open', is: false, means: 'order it open' }],
  tripped: [{ action: 'trip', is: true, means: 'trip it: it opens and stays open' }, { action: 'end trip', is: false, means: 'take its trip back; it closes only where it is ordered closed' }],
  connected: [{ action: 'connect', is: true, means: 'connect it to its supply' }, { action: 'disconnect', is: false, means: 'disconnect it from its supply' }],
  batteryConnected: [{ action: 'connect', is: true, means: 'connect the battery' }, { action: 'disconnect', is: false, means: 'disconnect the battery' }],
  chargerEnabled: [{ action: 'charger on', is: true, means: 'let its charger run' }, { action: 'charger off', is: false, means: 'stop its charger' }],
  dischargeIsolationOpen: [{ action: 'open', is: true, means: 'order its valve to the loop open' }, { action: 'close', is: false, means: 'order its valve to the loop closed' }],
  pushbutton: [{ action: 'press', is: true, means: 'press the button' }, { action: 'release', is: false, means: 'let the button go' }],
  blockPushbutton: [{ action: 'press', is: true, means: 'press the button' }, { action: 'release', is: false, means: 'let the button go' }],
  isolationSignal: [{ action: 'isolate', is: true, means: 'order it shut, whatever else is ordered of it' }, { action: 'end isolation', is: false, means: 'take the order to isolate back' }],
  positionFraction: [{ action: 'set position', means: 'order how far open it is, 0 shut and 1 open' }],
  controllerAutomatic: [{ action: 'set automatic', is: true, means: 'let its controller set its position' }, { action: 'set manual', is: false, means: 'take its position from its controller, to be set by hand' }],
  controllerSetpoint: [{ action: 'set target', means: 'order what its controller holds to' }],
  backupHeatersOn: [{ action: 'backup heaters on', is: true, means: 'order the backup heaters on' }, { action: 'backup heaters off', is: false, means: 'order the backup heaters off' }],
  blockValvePositionFraction: [{ action: 'set block valve', means: 'order how far open the valve before the relief valve is' }],
  heaterPowerMw: [{ action: 'set heaters', means: 'order the power of the heaters' }],
  reliefValvePositionFraction: [{ action: 'set relief valve', means: 'order how far open the relief valve is' }],
  sprayFlowKgPerS: [{ action: 'set spray', means: 'order how much water is sprayed in' }],
  rodInsertionFraction: [{ action: 'set rods', means: 'order how far the control rods are in, 0 out and 1 in' }],
  loadFraction: [{ action: 'set load', means: 'order how much of its rated load the turbine takes' }],
}
/** What can be ordered of a part: each action with the name in the plant's model of what it orders. */
export const ordersOf = (part: Pick<CompiledComponent, 'variables'>): ReadonlyMap<string, Order & { readonly local: string }> =>
  new Map(part.variables.filter(said => said.writable && said.actuation === 'command').flatMap(said => {
    const local = localOf(said.path), orders = ORDERS[local]
    if (orders === undefined) throw new Error(`no word is given to what is ordered of a part as ${local}`)
    return orders.map(order => [order.action, { ...order, local }] as const)
  }))

/** What every part is of. */
export const PART = 'plant/part'
/** The definition of a part: one for each sort, and one more for those of the sort that have a controller. */
export const definitionOf = (part: Pick<CompiledComponent, 'kind' | 'variables'>): string =>
  `${PART}/${kebab(part.kind)}${part.variables.some(said => localOf(said.path) === 'controllerAutomatic') ? ' with controller' : ''}`

/** A part whose orders are not lightly taken back is of a definition of its own, which says what each of them loses: the page then asks once
 *  before it is requested. The definition is of the one of its sort, by which the engine knows the part. `called`: what the button says. */
export type Asking = { readonly name: string; readonly means: string; readonly loses: { readonly [action: string]: string }; readonly called?: { readonly [action: string]: string } }
const NO_POWER = 'What power the reactor makes is gone at once, and the turbine stops with it. To get it back takes the reset of the trip, both reactor trip breakers closed again and a whole start.'
const TRIP_BREAKER: Asking = { name: 'plant/reactor-trip-breaker', means: 'One of the two breakers that hold the control rods out. With either of them open the reactor is tripped.', loses: { open: NO_POWER, trip: NO_POWER } }
export const ASKING: { readonly [part: string]: Asking } = {
  manualReactorTrip: { name: 'plant/manual-reactor-trip', means: 'The button in the control room that trips the reactor.', loses: { press: NO_POWER }, called: { press: 'Trip the reactor', release: 'Let the button go' } },
  manualTurbineTrip: {
    name: 'plant/manual-turbine-trip', means: 'The button in the control room that trips the turbine.', called: { press: 'Trip the turbine', release: 'Let the button go' },
    loses: { press: 'What the turbine gives is gone at once, and at high power the reactor trips with it. The trip is to be reset, the stop valve opened and the turbine loaded again, before it gives anything.' },
  },
  manualSafetyInjection: {
    name: 'plant/manual-safety-injection', means: 'The button in the control room that starts safety injection.', called: { press: 'Start safety injection', release: 'Let the button go' },
    loses: { press: `Cold water with boron goes into the reactor, and the reactor trips. The water does not come out again by a reset. ${NO_POWER}` },
  },
  reactorTripBreakerA: TRIP_BREAKER, reactorTripBreakerB: TRIP_BREAKER,
}
/** What can go wrong and stays for the rest of the session, because nothing at the plant or among the faults takes it back. */
export const FAULTS_THAT_STAY: { readonly [action: string]: string } = {
  'steam-generator-tube-leak-a': 'The leak stays for the rest of the session: it can be made smaller or larger here, and not closed.',
  'steam-generator-b-feedwater-runback': 'That valve stays failed for the rest of the session: nobody at the plant can move it. Only here can it fail in another position.',
  'pressurizer-relief-open': 'The relief valve stays failed for the rest of the session: nobody at the plant can move it. Only here can it fail in another position.',
  'motor-driven-afw-pump-a-fails-to-start': 'That pump does not start any more for the rest of the session.',
  'motor-driven-afw-pump-b-fails-to-start': 'That pump does not start any more for the rest of the session.',
}
