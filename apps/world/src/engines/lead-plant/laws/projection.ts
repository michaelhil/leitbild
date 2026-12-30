import type { IsoTimestamp, OperationalObject } from '../../../core/model/index.ts'
import { fillsWords, lfrControls, lfrHotLeadPaths, lfrLeadPaths, lfrPluginDataSchema, lfrShutdownLeadPaths, lfrStartLeadPaths, type LfrProjection } from './model.ts'
import { counts, firstThing, isShutDown, isStarting, startGoesOn, type Ask } from './list.ts'
import { evaluateCondition, formatQuantity, plantAlerts, signalQuality, type PlantInstance, type VariablePath } from './plant-kit.ts'
import { feeding } from './plant/after-trip.ts'
import { followsFrom, handsOverTo, manyFrom } from './plant/automation.ts'
import { units } from './plant/graph.ts'
import { saysNow } from './plant/said.ts'
import { valueOf } from './plant/values.ts'
import { tripReset } from './sim/orders.ts'
import { leadStoreKjPerK } from './sim/physics/primary.ts'
import { shownAs } from './screen.ts'
import type { UnitHalt } from './sim/saves.ts'
import type { LfrUnit } from './sim/unit.ts'

/** The unit's leading readings now. */
export const leadSignals = (plant: PlantInstance) =>
  (isStarting(plant) ? counts(plant) ? lfrStartLeadPaths.counting : lfrStartLeadPaths.warming : startGoesOn(plant) ? lfrHotLeadPaths : isShutDown(plant) ? lfrShutdownLeadPaths : lfrLeadPaths).map(path => plant.plant.graph.signalBindings.find(binding => String(binding.path) === path)!)

export const haltSentence = (halt: UnitHalt): string => `This unit stopped at ${halt.at.slice(11, 19)} UTC: ${halt.why}.`

/**
 * The alarms and trips the unit shows, each on the equipment the drawing marks for it: the part its rule names, else the
 * part whose one reading it watches. A rule that watches several parts and names none stands in the list alone. What
 * follows from an alarm stands under it: its line says how many, and the help beside the picture says which.
 */
export const unitAlerts = (plantId: string, plant: PlantInstance, at: IsoTimestamp): OperationalObject['alerts'] => {
  const all = plantAlerts(plantId, plant, at), handed = handedOver(plant, all)
  const { causes, under, alike } = byCause(plant, all.filter(({ id }) => !handed.has(id)))
  return causes.map(cause => {
    const follow = under.get(cause.id)
    if (follow === undefined) return onItsPart(plant, cause)
    // What nobody has seen yet calls again on the line of its cause, also when that was acknowledged before and has long stood.
    const { acknowledgedBy, standing, ...line } = cause, seen = cause.acknowledged && follow.every(({ acknowledged }) => acknowledged)
    return onItsPart(plant, {
      ...line, message: `${cause.message} (+${follow.length} ${alike.has(cause.id) ? 'alike' : follow.length === 1 ? 'follows' : 'follow'})`, acknowledged: seen,
      ...(seen && acknowledgedBy !== undefined ? { acknowledgedBy } : {}), ...(seen && standing !== undefined ? { standing } : {}),
    })
  })
}
type Alert = OperationalObject['alerts'][number]
type Grouped = { readonly causes: ReadonlyArray<Alert>; readonly under: ReadonlyMap<string, ReadonlyArray<Alert>>; /** The lines with others of their kind under them, all of them over. */ readonly alike: ReadonlySet<string> }
/**
 * The alarms with what follows from each. One that stands follows only from one that stands; one that is over also from one
 * that is over. Where the cause itself has left the list, those that are over and had the same one stand together.
 */
const byCause = (plant: PlantInstance, alerts: ReadonlyArray<Alert>): Grouped => {
  const ruleOf = new Map((plant.protection?.snapshot().alarms ?? []).map(alarm => [alarm.id, alarm.ruleId])), byRule = new Map(alerts.map(alert => [ruleOf.get(alert.id), alert]))
  const causesOf = (alert: Alert): ReadonlyArray<string> => followsFrom.get(ruleOf.get(alert.id) ?? '') ?? []
  const causeOf = (alert: Alert): Alert | undefined => causesOf(alert).map(rule => byRule.get(rule)).find(cause => cause !== undefined && (cause.returned !== true || alert.returned === true))
  const under = new Map<string, Alert[]>(), causes: Alert[] = [], left = new Map<string, Alert[]>()
  for (const alert of alerts) {
    let cause = causeOf(alert)
    if (cause === undefined) {
      causes.push(alert)
      const from = causesOf(alert).at(-1)
      if (alert.returned === true && from !== undefined) left.set(from, [...left.get(from) ?? [], alert])
      continue
    }
    for (let next = causeOf(cause); next !== undefined; next = causeOf(cause)) cause = next
    under.set(cause.id, [...under.get(cause.id) ?? [], alert])
  }
  const alike = new Set<string>(), hidden = new Set<string>()
  for (const [first, ...others] of left.values()) if (others.length + 1 >= manyFrom && ![first!, ...others].some(({ id }) => under.has(id))) {
    under.set(first!.id, others); alike.add(first!.id)
    for (const { id } of others) hidden.add(id)
  }
  return { causes: causes.filter(({ id }) => !hidden.has(id)), under, alike }
}
/** The alarms that went back because another one, which stands, has taken over what they say: each with that one. */
const handedOver = (plant: PlantInstance, alerts: ReadonlyArray<Alert>): ReadonlyMap<string, string> => {
  const ruleOf = new Map((plant.protection?.snapshot().alarms ?? []).map(alarm => [alarm.id, alarm.ruleId])), stands = new Map(alerts.filter(({ returned }) => returned !== true).map(({ id }) => [ruleOf.get(id), id]))
  return new Map(alerts.flatMap(({ id, returned }) => {
    const next = handsOverTo.get(ruleOf.get(id) ?? ''), to = next === undefined ? undefined : stands.get(next)
    return returned !== true || to === undefined ? [] : [[id, to] as const]
  }))
}
/** What stands under one alarm, or was handed over to it: whoever acknowledges the one has seen the others. */
export const followersOf = (plantId: string, plant: PlantInstance, alarmId: string, at: IsoTimestamp): ReadonlyArray<string> => {
  const all = plantAlerts(plantId, plant, at), handed = handedOver(plant, all), under = byCause(plant, all.filter(({ id }) => !handed.has(id))).under.get(alarmId) ?? []
  return [...under, ...all.filter(({ id }) => handed.get(id) === alarmId)].filter(({ acknowledged }) => !acknowledged).map(({ id }) => id)
}
const onItsPart = (plant: PlantInstance, told: Alert): Alert => {
  // What an instructor lets go wrong is nobody's to read: the alarm that stands for it says it in its own words.
  const { observable, ...unread } = told, isHidden = plant.plant.graph.variables.some(({ path, descriptor }) => descriptor.actuation === 'faultInjection' && observable?.split('#')[1] === path)
  const alert: Alert = isHidden ? { ...unread, subject: told.subject ?? { element: observable!.split('#')[1]!.split('.')[0]! } } : told
  const part = alert.subject !== undefined && 'element' in alert.subject ? alert.subject.element : alert.observable?.split('#')[1]?.split('.')[0]
  const shown = part === undefined ? alert : { ...alert, subject: { element: shownAs(part) } }
  if (alert.returned !== true) return shown
  // An alarm that is over colours no limit any more. Its own words say that it is over: on a narrow line they stay longest.
  const { observable: _observable, threshold: _threshold, ...over } = shown
  return over.latched === true ? over : { ...over, message: `Over: ${over.message}` }
}

const text = (value: unknown, unit: string): string => typeof value === 'number' ? formatQuantity(value, unit) : value === true ? 'yes' : 'no'

/** A temperature of the unit as a person reads it, or that there is none. */
const readsC = ({ plant, runtime }: PlantInstance, path: string): string => {
  const variable = runtime.readVariableSnapshot(path as VariablePath)
  return signalQuality(variable, { system: plant, runtime }).status === 'unavailable' ? noReading : formatQuantity(Number(variable.value), 'degC')
}
const noReading = 'no reading'
/** The thermometers a person can choose between, in two lines beside the switches: what each reads, and whether anything goes by it. Of one that nothing goes by any more nobody shall think that the plant still does. */
export const thermometersNow = (plant: PlantInstance): { readonly outlets: string; readonly inlets: string } => {
  const is = (path: string): boolean => plant.runtime.readVariable(path as VariablePath) === true
  const pair = (used: boolean, other: boolean): readonly [string, string] => used ? [', in use', ', not in use'] : other ? [', not in use', ', in use'] : ['', '']
  const [a, b] = pair(is('CORE.rodsOnA'), is('CORE.rodsOnB')), [inlet, bottom] = pair(is('CORE.inletInUse'), is('COLD.bottomInUse'))
  return {
    outlets: `Core outlet: A ${readsC(plant, 'CORE.outletA')}${a}; B ${readsC(plant, 'CORE.outletB')}${b}. By the assemblies ${readsC(plant, 'CORE.outletByAssemblies')}.${is('CORE.rodsOnHold') ? ' The regulating rods stand still: they have no reading to go by.' : ''}`,
    inlets: `Core inlet ${readsC(plant, 'CORE.inletTemperature')}${inlet}; bottom of the pool ${readsC(plant, 'COLD.bottomTemperature')}${bottom}. Cold pool ${readsC(plant, 'COLD.temperature')}.`,
  }
}

/** Every place whose lead is watched for freezing (the lead above the pump outlets sinks before it could be the coldest), in the words of its alarm (plant/automation.ts; the plugin's test holds them equal). */
export const coldPlaces: ReadonlyArray<{ readonly path: string; readonly name: string }> = [
  ...units.map(unit => ({ path: `SG${unit}.leadOutletTemperature`, name: `behind steam generator ${unit}` })),
  { path: 'COLD.temperature', name: 'in the cold pool' }, { path: 'COLD.bottomTemperature', name: 'at the bottom of the pool' },
]
/** The coldest lead and where it is; no place is named while the pool and the legs are as good as equally cold. For a minute after a steam generator is isolated the coldest is lead that has left it and is not in the pool yet: no place reads that. */
export const coldestLead = (read: (path: string) => number): string => {
  const places = coldPlaces.filter(({ path }) => path !== 'COLD.bottomTemperature' || read('COLD.measuredAtBottom') !== 0).map(({ path, name }) => ({ name, degC: read(path) })), anywhereC = read('COLD.coldestLead')
  const least = places.reduce((least, place) => place.degC < least.degC ? place : least)
  const coldest = anywhereC < least.degC - 1 ? { name: 'between a steam generator and the pool', degC: anywhereC } : least
  const evenly = Math.max(...places.map(({ degC }) => degC)) - coldest.degC < 1
  return `${formatQuantity(coldest.degC, 'degC')}${evenly ? '' : ` ${coldest.name}`}`
}
/** What is wrong with a single steam generator, by the alarm that has found it. What no alarm says, the sentence below does not say either. */
const foundWrong = { 'tube-broken': 'tube broken', 'feed-valve': 'feedwater valve stuck', 'feed-second': 'feedwater valve stuck', 'steam-valve': 'steam valve stuck', 'safety-stuck': 'safety valve stuck', water: 'sends water', 'feed-held': 'feedwater held shut' }
/** The steam generators that fill with steam now, just back in service. */
const fillingNow = ({ runtime }: PlantInstance): ReadonlyArray<number> => units.filter(unit => runtime.readVariable(`SG${unit}.filling` as VariablePath) === true)
/**
 * Which of the eight are in service and which are not, in one line for the box and for an agent, with what an alarm has found behind the number.
 * It calls none of them sound; and it says so if no water flows to those in service, by whatever cause. Hours after a trip
 * the automatic feeds a few tenths of a kilogram a second: that is water, by the limit of the lead's own state and of LFR01-TRIP.
 */
export const steamGeneratorsNow = (plant: PlantInstance): string => {
  const is = (path: string): boolean => plant.runtime.readVariable(path as VariablePath) === true
  const stand = new Set((plant.protection?.snapshot().alarms ?? []).filter(({ active }) => active).map(({ ruleId }) => ruleId))
  const wrongWith = (unit: number): string => [...new Set(Object.entries(foundWrong).filter(([rule]) => stand.has(`alarm-${rule}-${unit}`)).map(([, words]) => words))].join(', ')
  const isolated = units.filter(unit => is(`SG${unit}.isolated`)), going = units.filter(unit => is(`SG${unit}.isolate`) && !isolated.includes(unit)), inService = units.filter(unit => !is(`SG${unit}.isolate`) && !isolated.includes(unit))
  const filling = fillingNow(plant), fills = filling.length === 0 ? '' : ` ${fillsWords(filling)}`
  // Where all of them fill, that says already why no water flows.
  const dry = inService.some(unit => !filling.includes(unit)) && !evaluateCondition({ system: plant.plant, runtime: plant.runtime, condition: feeding }).matches ? ' No water flows to them now.' : ''
  if (units.every(unit => wrongWith(unit) === '')) {
    if (inService.length === units.length) return `All eight steam generators are in service.${dry}${fills}`
    if (isolated.length === units.length) return 'No steam generator is in service: all eight are isolated.'
  }
  const named = (some: ReadonlyArray<number>): string => some.map(unit => wrongWith(unit) === '' ? `${unit}` : `${unit} (${wrongWith(unit)})`).join(', ').replace(/, (?=[^,()]+(\([^)]*\))?$)/u, ' and ')
  return `Steam generators in service: ${named(inService) || 'none'}.${dry}${going.length === 0 ? '' : ` Being isolated: ${named(going)}.`}${isolated.length === 0 ? '' : ` Isolated: ${named(isolated)}.`}${fills}`
}
/** Without a pump the lead lies in layers: seen on the third day, the bottom of the pool fell by 9 °C in three hours while all lead together cooled by hardly 1 after the first quarter of an hour, and by 5 with the dampers nearly shut, while the mean rose. */
const layersWords = ' No lead pump mixes it: in the first hours after they stop the coldest place can cool by several degrees, whatever all lead together does. Go by the coldest lead.'
/** Whether the lead gains or loses heat at this second, what takes it, and how fast that warms or cools it: whoever has just changed something sees it at once. In tens of kilowatts, because the balance jumps in the first minutes after a change. At power it is a small difference of two large numbers: where less than half a percent of the water's heat is left over, it gives no figure. */
export const leadCourse = (read: (path: string) => number): string => {
  const tens = (kw: number): string => Math.abs(kw) < 10_000 ? `${10 * Math.round(kw / 10)} kW` : `${(kw / 1_000).toFixed(1)} MW`, gains = read('COLD.heatSum'), perHour = Math.abs(gains) * 3_600 / leadStoreKjPerK, water = read('COLD.heatToWater'), air = `the outside air takes ${tens(read('RVAC.heat'))}`
  const even = 'All lead together now gets about as much heat as it loses.', layers = units.some(unit => read(`LP${unit}.driven`) === 1) ? '' : layersWords
  if (Math.abs(gains) < water / 200) return `${even}${layers}`
  if (perHour < 1) return `${even} That changes its mean by less than 1 °C an hour.${layers}`
  return gains > 0 ? `At this moment the lead gets ${tens(gains)} more than it loses. That warms all of it by about ${Math.round(perHour)} °C an hour.${layers}`
    : `At this moment the lead loses ${tens(-gains)} more than it gets: ${water >= 5 ? `the water takes ${tens(water)}, and ${air}` : air}. That cools all of it by about ${Math.round(perHour)} °C an hour.${layers}`
}
/** Once shut down, both stand on the page, and for some minutes after a change one can say that the lead warms and the other that it cools. */
const twoCourses = 'The reading "All lead, per hour" goes by the last five minutes, so the two can differ.'
/** Alarms of feedwater that freezes lead within a minute of a trip, or of water in the steam line. */
const atOnce = /^alarm-(feed(-valve-\d|water-freezing)|water-\d)$/
/**
 * Equipment that failed or moved by itself: the list says how it stands and not why, so its own alarm speaks, also after a trip. So do the alarm about what is still to come, and the one for heaters that work against the air.
 * A vessel that leaks is such a failure, and its two alarms still ask for something once the reactor is shut down: the lead pumps slow or stopped, so that lead stays over the tubes of the steam generators.
 * So does a lead pump that has seized: a procedure that asks to start the pumps must leave it out.
 * So does the alarm of tubes that stand dry, which comes after a trip only: it stands beside the leak and not under it, for it asks for a hand on the pumps now.
 */
const speaksItself: ReadonlySet<string> = new Set(['alarm-dampers', 'alarm-dampers-by-hand', 'alarm-dampers-link', 'alarm-heaters-lost', 'alarm-hot-soon', 'alarm-cold-soon', 'alarm-heating-the-air', 'alarm-lead-between-walls', 'alarm-level-very-low', 'alarm-tubes-dry', ...units.map(unit => `alarm-pump-stuck-${unit}`)])
/** Which alarms there are, and what follows from which, does not hang on the time they are written with. */
const epoch = '1970-01-01T00:00:00.000Z' as IsoTimestamp
const withFollowers = (text: string, follow: ReadonlyArray<Alert> | undefined): string => follow === undefined ? text : `${text} From it ${follow.length === 1 ? 'follows' : 'follow'}: ${follow.map(({ message }) => message).join(', ')}.`
/**
 * What the alarms that stand say and ask for, the urgent ones first. Once the reactor is shut down the list and its
 * procedure speak for the lead and the protection, so that no two places give opposite orders.
 */
export const alarmsAsk = (instance: LfrUnit['instance'], standing: OperationalObject['alerts']): ReadonlyArray<Ask & { readonly at?: string }> => {
  const { under } = byCause(instance, plantAlerts('', instance, epoch)), read = (path: string): number => Number(instance.runtime.readVariable(path as VariablePath))
  const listed = isShutDown(instance) ? ['lead', 'protection'] : [], alarms = new Map(instance.protection.snapshot().alarms.map(alarm => [alarm.id, alarm]))
  return standing.flatMap(({ id, subject }) => {
    const alarm = alarms.get(id), system = alarm?.annunciator?.system
    return alarm === undefined || system !== undefined && listed.includes(system) && !speaksItself.has(alarm.ruleId) ? []
      : [{ urgent: alarm.annunciator?.priority === 'high', atOnce: atOnce.test(alarm.ruleId), ask: { title: alarm.title, text: withFollowers(saysNow(alarm.ruleId, alarm.message, read), under.get(id)), ...(subject !== undefined && 'element' in subject ? { at: subject.element } : {}) } }]
  }).sort((one, other) => Number(other.urgent) - Number(one.urgent)).map(({ ask, ...rank }) => ({ ...ask, ...rank }))
}
/** So many alarms are named beside the first cause. */
const namedAtTrip = 3
/**
 * The alarms that stood when the first trip came, the urgent ones first, then as they came; one that followed from another
 * is left out. The protection saves each coming and going, so this is worked out anew each time: what cleared first after the
 * trip stood then, what came first did not, and what has done neither is as it was. The protection keeps the last thousand
 * comings and goings. When the trip is no longer among them this says that it does not know.
 */
export const alarmsAtTrip = ({ protection }: { readonly protection: LfrUnit['instance']['protection'] }): string | undefined => {
  const { trips, alarms, history } = protection.snapshot(), tripMs = trips.find(trip => trip.firstOut && trip.active)?.lastActiveElapsedMs
  if (tripMs === undefined) return undefined
  // The trip's own coming is one of them.
  if (history.length === 0 || history[0]!.elapsedMs > tripMs) return 'Which alarms stood when the trip came is no longer known.'
  const cameMs = new Map<string, number>(), clearedNext = new Map<string, boolean>()
  for (const { lifecycleId, transition, elapsedMs } of history) {
    if (transition !== 'entered' && transition !== 'cleared') continue
    if (elapsedMs > tripMs) { if (!clearedNext.has(lifecycleId)) clearedNext.set(lifecycleId, transition === 'cleared') } else if (transition === 'entered') cameMs.set(lifecycleId, elapsedMs)
  }
  const stood = alarms.filter(({ id, active }) => clearedNext.get(id) ?? active), rules = new Set(stood.map(({ ruleId }) => String(ruleId)))
  const causes = stood.filter(({ ruleId }) => !(followsFrom.get(ruleId) ?? []).some(cause => rules.has(cause)))
    .sort((one, other) => Number(other.annunciator?.priority === 'high') - Number(one.annunciator?.priority === 'high') || (cameMs.get(one.id) ?? 0) - (cameMs.get(other.id) ?? 0))
  if (causes.length === 0) return 'No alarm stood when the trip came.'
  const titles = causes.slice(0, namedAtTrip).map(({ title }) => `"${title}"`), more = causes.length - titles.length
  const all = [...titles, ...(more > 0 ? [`${more} more`] : [])]
  return `When the trip came, ${causes.length === 1 ? 'this alarm' : 'these alarms'} stood: ${all.length === 1 ? all[0] : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`}.`
}
/** The unit's object as it reads now: its state, its leading values and its alarms. */
export const projectUnit = (object: OperationalObject, unit: LfrUnit, simulationTime: IsoTimestamp, at: IsoTimestamp): OperationalObject => {
  const { instance } = unit, halt = unit.halt()
  const read = (path: string): number => Number(instance.runtime.readVariable(path as VariablePath))
  const reset = tripReset(instance)
  const alerts = unitAlerts(String(object.id), instance, (halt?.at ?? simulationTime) as IsoTimestamp)
  const standing = alerts.filter(alert => alert.returned !== true)
  const tripped = standing.some(alert => alert.kind === 'trip')
  const shutDown = isShutDown(instance), facts = unit.list(), procedure = unit.procedure()
  const asks = alarmsAsk(instance, standing), first = firstThing(facts, asks)
  const cause = instance.protection.snapshot().trips.find(trip => trip.firstOut && trip.active), stoodAtTrip = alarmsAtTrip(instance), filling = fillingNow(instance)
  const projection: LfrProjection = {
    state: halt === undefined ? 'running' : 'stopped',
    tripped,
    shutDown,
    startingUp: startGoesOn(instance),
    hoursKept: unit.sheet().length > 0,
    ...(cause === undefined ? {} : { firstCause: cause.title }),
    ...(stoodAtTrip === undefined ? {} : { stoodAtTrip }),
    activeAlarms: standing.length,
    asks: asks.map(({ atOnce: _atOnce, ...ask }) => ask),
    ...(first === undefined ? {} : { first }),
    ...(halt === undefined ? {} : { reason: haltSentence(halt) }),
    ...(reset === undefined ? {} : { reset: reset.refused === undefined ? {} : { refused: reset.refused } }),
    ...(facts === undefined ? {} : { facts: [...facts] }),
    ...(procedure === undefined ? {} : { procedure }),
    steamGenerators: steamGeneratorsNow(instance),
    ...(filling.length === 0 ? {} : { filling: [...filling] }),
    orders: Object.fromEntries(lfrControls.flatMap(control => control.form === 'press' ? [] : [control.path, ...control.form === 'number' ? (control.setBy ?? []).map(({ path }) => path) : []]).map(path => [path, unit.asked(path) as number | boolean])),
    lead: `Coldest lead ${coldestLead(read)}. Cold pool ${formatQuantity(read('COLD.temperature'), 'degC')}. ${leadCourse(read)}${shutDown ? ` ${twoCourses}` : ''} Lead freezes at ${Math.round(valueOf('leadFreezingC'))} °C.`,
    ...(shutDown ? {} : { ...thermometersNow(instance) }),
    fields: [
      ...leadSignals(instance).map(({ path, label }) => {
        const variable = instance.runtime.readVariableSnapshot(path)
        return { key: String(path), label, value: signalQuality(variable, { system: instance.plant, runtime: instance.runtime }).status === 'unavailable' ? noReading : text(variable.value, variable.unit) }
      }),
      { key: 'coldestPlace', label: 'Coldest lead is', value: coldestLead(read) },
    ],
  }
  return {
    ...object,
    revision: object.revision + 1,
    operational: {
      ...object.operational,
      status: halt !== undefined || tripped ? 'critical' : standing.length > 0 ? 'degraded' : 'normal',
      priority: halt !== undefined || tripped ? 'critical' : standing.length > 0 ? 'high' : 'normal',
    },
    timestamps: { ...object.timestamps, updatedAt: at },
    pluginData: { ...lfrPluginDataSchema.parse(object.pluginData), projection },
    alerts,
  }
}

/** What a person sees of it: everything but when it was written. */
export const projectionKey = (object: OperationalObject): string => JSON.stringify([object.operational, object.alerts, object.pluginData])
