import { recordingSeriesIdFor, type ObjectId } from '../../../../core/model/index.ts'
import {createHash} from 'node:crypto'
import type { ObservationDeclaration } from '../../../../core/observation/capabilities.ts'
import type { Observable } from '../../../../core/observation/model.ts'
import type { CompiledComponent, ProcessSignalBinding, ProcessUnit, VariablePath } from '../graph/index.ts'
import { equipmentItemLabel } from '../equipment/items.ts'
import { isInjectedFault } from '../signals.ts'
import type { CompiledProcessPlant } from '../plant-compiler.ts'
import { plantAlarmPriority } from '../ic/alarm-philosophy.ts'
import { isDemand, readsAsMeasured } from '../ic/key-values.ts'
import { icThresholdsForSignal, type ComposedDisplayThreshold } from '../ic/thresholds.ts'
import { logarithmicSpan } from '../quantity-text.ts'
import { plantAnnunciation } from './annunciation.ts'
import { criterionObservables, elementCriteria, elementTables } from './criteria.ts'
import { derivedObservables } from './derived.ts'
import { withDecidingElements } from './deciding.ts'
import { shortLabelOf } from './short-labels.ts'
import { sharedComponentOf } from '../shared-components.ts'
import { invalidWhileOf, readingWords } from './reading-words.ts'
import { elementLeads, elementStops, leadDigest } from './leads.ts'
import {lineStateSignals} from './line-state.ts'

// What a Plant declares to World's observation layer (plan v3.1 §2.2, A1):
// every signal it publishes and every signal the scene records, addressed
// `<plant object id>#<variable path>` (the Historian's signal id), with the
// I&C tag beside it, the equipment it is measured on, its limits projected
// from the I&C rules (ic/thresholds.ts, the one reading of them), its
// recorded series, and whether it reads over decades (its span's). Labels are the unit's own: World writes "<object label> ·
// <label>" (R25).

/** What the scene records of a Plant: its series ids and the interval they are sampled at; null where it records none. */
export type PlantRecording = { readonly seriesIds: ReadonlySet<string>; readonly intervalMs: number } | null

/** The one table from the Plant's unit strings to core's unit codes (core/observation/model.ts quantityUnits, R26). */
export const unitCodes: Readonly<Record<ProcessUnit, string>> = {
  boolean: '', amps: 'A', count: '1', cps: 'cps', degC: 'degC', DPM: 'DPM', 'degC/s': 'degC/s', fraction: '1', Hz: 'Hz',
  kg: 'kg', 'kJ/kg': 'kJ/kg', 'kg/s': 'kg/s', kV: 'kV', kW: 'kW', m: 'm', MJ: 'MJ', MPa: 'MPa', 'mSv/h': 'mSv/h', m3: 'm3', MW: 'MW',
  Pa: 'Pa', pcm: 'pcm', percent: '%', ppm: 'ppm', rpm: 'rpm', s: 's', volts_dc: 'V',
}

/** A Plant quantity as World's quantity kind, by what the variable measures (R28: physical kinds, words in labels). */
const quantityOf = (binding: ProcessSignalBinding): Observable['quantity'] => {
  switch (binding.quantity) {
    case 'boolean': return 'state'
    case 'ratio': return binding.measurand === 'level' ? 'level' : binding.measurand === 'load' ? 'loading' : 'fraction'
    case 'power': case 'powerDelta':
      return binding.unit === 'percent' ? 'thermal-fraction' : binding.discipline === 'electrical' ? 'electric-power' : 'thermal-power'
    case 'flowRate': case 'flowRateDelta': return 'flow'
    case 'mass': case 'massDelta': return 'mass'
    case 'pressureDelta': case 'head': return 'pressure-difference'
    case 'temperatureDelta': return 'temperature-difference'
    case 'temperatureRate': return 'temperature-rate'
    case 'countRate': return 'count-rate'
    case 'electricalCurrent': return 'current'
    case 'radiationDoseRate': return 'dose-rate'
    case 'rotationalSpeed': return 'rotational-speed'
    case 'startupRate': return 'log-rate'
    case 'time': return 'duration'
    case 'energyPerMass': return 'specific-energy'
    default: return binding.quantity
  }
}

const nameOf = (component: CompiledComponent): string => component.metadata?.presentation?.shortLabel ?? component.label

/**
 * What crews call a reading (R37): the name its equipment's presentation
 * declares for it (CET, Tavg, reactor power), or a loop's measured
 * temperature where it leaves the heat source (Thot) or the transfer's
 * primary side (Tcold). Words a search finds it by, written into its label;
 * never an alias.
 */
const operatorName = (plant: CompiledProcessPlant, binding: ProcessSignalBinding): string | undefined => {
  const graph = plant.graph
  const local = String(binding.path).slice(String(binding.path).indexOf('.') + 1)
  if (binding.owner.type === 'component') return graph.components[binding.owner.componentIndex]!.metadata?.presentation?.names?.[local]
  if (binding.quantity !== 'temperature' || !binding.published) return undefined
  const link = graph.links[binding.owner.linkIndex]!
  const from = graph.components[link.fromComponentIndex]!
  const circuit = from.ports[String(link.fromPortName)]?.circuit
  return from.semantics.energy.some(role => role.role === 'source' && role.circuit === circuit) ? 'Thot'
    : from.semantics.energy.some(role => role.role === 'transfer' && role.from === circuit) ? 'Tcold' : undefined
}

/**
 * Unique within the unit and at most 80 characters: the signal's label with the equipment it belongs to, or the line's
 * ends, by short name. An operator name that names its equipment ("Relief header pressure") is the whole label; one
 * that does not (CET, Tavg) is written beside the signal's.
 */
const labelOf = (plant: CompiledProcessPlant, binding: ProcessSignalBinding): string => {
  const graph = plant.graph
  const name = operatorName(plant, binding)
  if (name !== undefined && binding.owner.type === 'component' && name.toLowerCase().includes(nameOf(graph.components[binding.owner.componentIndex]!).toLowerCase())) return name
  const reads = name === undefined ? binding.label : `${binding.label} (${name})`
  if (binding.owner.type === 'link') {
    const link = graph.links[binding.owner.linkIndex]!
    // A link may author its complete operator-facing reading name, just as a
    // component does. Its native signal description remains available for
    // discovery; appending its two ends again would duplicate that context.
    const named = link.metadata?.presentation?.names?.[String(binding.path).slice(String(link.id).length + 1)]
    if (named !== undefined) return named
    // The compiler's energized descriptor already spells both full endpoint
    // names. Name this newly declared primary read once by their authored
    // operator names, instead of repeating those ends around a separator.
    if(lineStateSignals(graph).byLink.get(String(link.id))?.some(entry=>entry.role==='conducting'&&entry.signal.path===binding.path))return `Energized · ${nameOf(graph.components[link.fromComponentIndex]!)} → ${nameOf(graph.components[link.toComponentIndex]!)}`
    return `${reads} · ${nameOf(graph.components[link.fromComponentIndex]!)} → ${nameOf(graph.components[link.toComponentIndex]!)}`
  }
  const component = graph.components[binding.owner.componentIndex]!
  const whole = `${reads} · ${nameOf(component)}`
  // A label that names what it reads in full (a native unit's breaker reports) leaves its equipment to its element.
  if (!binding.label.toLowerCase().includes(component.label.toLowerCase()) && whole.length <= 80) return whole
  // A native unit's label may describe its reading in a sentence: its first words name it, signals.search gives the rest.
  return reads.length <= 80 ? reads : `${reads.slice(0, 79)}…`
}

/** A bus a diesel generator feeds, directly or through its breaker, is the unit's emergency bus: crews name it so (R37). */
const elementLabel = (plant: CompiledProcessPlant, component: CompiledComponent): string => {
  const graph = plant.graph
  const feeders = (index: number) => (graph.incomingLinksByComponent[index] ?? []).map(link => graph.links[link]!.fromComponentIndex)
  const dieselBacked = component.kind === 'electricalBus' && feeders(component.index)
    .some(feeder => graph.components[feeder]!.kind === 'dieselGenerator' || feeders(feeder).some(source => graph.components[source]!.kind === 'dieselGenerator'))
  return dieselBacked ? `${component.label} (emergency bus)` : component.label
}

const devices = new WeakMap<CompiledProcessPlant, ReadonlyMap<string, string>>()

/** The device each of its host's variables belongs to, by path: `<component>.<device>`, as its item and its drawing are named. */
const deviceVariables = (plant: CompiledProcessPlant): ReadonlyMap<string, string> => devices.get(plant) ?? (() => {
  const owned = new Map(plant.graph.components.flatMap(component => component.semantics.embedded.flatMap(device =>
    device.variables.map(path => [String(path), `${component.id}.${device.id}`] as const))))
  devices.set(plant, owned)
  return owned
})()

/**
 * The equipment a signal is measured on, a declared element, as an alarm's
 * annunciator names it (its subject): the device its host bundles where the
 * variable is the device's (the pressurizer's relief valve position),
 * else the component or line that owns it. A binding's `equipmentId` may
 * name a system instead ("rcs", "afw-system").
 */
const elementOf = (plant: CompiledProcessPlant, binding: ProcessSignalBinding): string =>
  deviceVariables(plant).get(String(binding.path)) ?? String(binding.path).split('.')[0]!

const qualifiedByPlant = new WeakMap<CompiledProcessPlant, ReadonlyMap<string, { readonly flag: VariablePath; readonly words: string }>>()

/**
 * The readings the model qualifies (component semantics meaningfulWhile, the
 * old faceplate's and quick look's validity rules): each measures something
 * only while its flag is on (a turbine's speed while it is on line, a source
 * range's count rate while its high voltage is on), with the words for that
 * condition: its flag's declared on word, else its label.
 */
export const qualifiedReadings = (plant: CompiledProcessPlant): ReadonlyMap<string, { readonly flag: VariablePath; readonly words: string }> => qualifiedByPlant.get(plant) ?? (() => {
  const graph = plant.graph
  const qualified = new Map(graph.components.flatMap(component => component.semantics.meaningfulWhile.flatMap(rule => {
    const local = String(rule.flag).slice(String(component.id).length + 1)
    const words = component.metadata?.presentation?.states?.[local]?.on ?? graph.signalBindingByPath.get(rule.flag)?.label ?? String(rule.flag)
    return rule.variables.map(variable => [String(variable), { flag: rule.flag, words }] as const)
  })))
  qualifiedByPlant.set(plant, qualified)
  return qualified
})()

/** Declared read surface: selected push values, solved primary line-state reads,
 * or recorded values; never instructor knobs or injected-fault truth. */
const declares = (plant: CompiledProcessPlant, recording: PlantRecording, binding: ProcessSignalBinding): boolean =>
  !isInjectedFault(binding) && (binding.published || lineStateSignals(plant.graph).paths.has(binding.path) || recording?.seriesIds.has(recordingSeriesIdFor(plant.id, binding.path)) === true)

/**
 * A count the I&C only steps through (a diesel's load sequencer, R29) is a
 * program position, not a value nearing limits: each control set point it
 * reaches loads equipment. It is declared an enum whose states name what the
 * I&C does at each step, and carries no ordered limits; nothing is lost, as
 * every step's action is its state's label.
 */
const programSteps = (binding: ProcessSignalBinding, thresholds: ReadonlyArray<ComposedDisplayThreshold>): Observable['states'] | null => {
  const max = binding.limits?.hardRange?.max
  if (binding.quantity !== 'count' || max === undefined || thresholds.length === 0) return null
  if (!thresholds.every(threshold => threshold.kind === 'control' && threshold.operator === '>=' && Number.isInteger(threshold.value))) return null
  return Array.from({ length: max + 1 }, (_, step) => {
    const acting = thresholds.filter(threshold => threshold.value === step)
    return { value: String(step), label: acting.length === 0 ? `step ${step}` : `step ${step} · ${acting.map(threshold => threshold.label).join('; ')}` }
  })
}

const thresholdsOf = (plant: CompiledProcessPlant, thresholds: ReadonlyArray<ComposedDisplayThreshold>): Observable['thresholds'] => {
  const seen = new Map<string, number>()
  return thresholds.map(threshold => {
    const count = (seen.get(threshold.ruleId) ?? 0) + 1
    seen.set(threshold.ruleId, count)
    const rule = plant.automation.rules.find(candidate => candidate.id === threshold.ruleId)!
    const annunciated = rule.effects.find(effect => effect.type === 'alarm.enter' || effect.type === 'trip.enter')
    const when = [threshold.modeNames, ...(threshold.gatedBy ?? []), ...(threshold.delayMs === undefined ? [] : [`after ${Math.round(threshold.delayMs / 60_000)} min`])].filter(Boolean).join('; ')
    return {
      id: count === 1 ? threshold.ruleId : `${threshold.ruleId}#${count}`,
      direction: threshold.direction,
      value: threshold.value,
      order: threshold.order,
      effect: threshold.kind,
      priority: threshold.severity === undefined ? 'notice' : plantAlarmPriority(threshold.severity, annunciated?.annunciator?.priority),
      consequence: threshold.action,
      ...(when === '' ? {} : { when }),
    }
  })
}

/** A signal's quantity and unit as World reads them. */
const unitOf = (binding: ProcessSignalBinding): Pick<Observable, 'quantity' | 'unit'> => ({ quantity: quantityOf(binding), unit: unitCodes[binding.unit] })

/** One declared signal. */
const observableOf = (objectId: ObjectId, plant: CompiledProcessPlant, recording: PlantRecording, binding: ProcessSignalBinding): Observable => {
  const thresholds = icThresholdsForSignal(plant, binding.path).thresholds
  const steps = programSteps(binding, thresholds)
  const seriesId = recordingSeriesIdFor(plant.id, binding.path)
  const short = shortLabelOf(plant, binding, operatorName(plant, binding))
  return {
    ref: `${objectId}#${binding.path}`,
    label: labelOf(plant, binding),
    ...(short === undefined ? {} : { shortLabel: short }),
    quantity: quantityOf(binding),
    unit: unitCodes[binding.unit],
    valueType: steps !== null ? 'enum' : binding.quantity === 'boolean' ? 'boolean' : 'number',
    // Its words where a number alone would mislead (W4.4): on/off words, its span, its wider range, a valve's travel.
    ...readingWords(objectId, plant, binding, path => { const other = plant.graph.signalBindingByPath.get(path as VariablePath); return other !== undefined && declares(plant, recording, other) }),
    ...(steps === null ? {} : { states: steps }),
    thresholds: steps === null ? thresholdsOf(plant, thresholds) : [],
    basis: isDemand(binding) ? 'command' : readsAsMeasured(binding) && binding.simulatorOnly !== true ? 'instrument' : 'model',
    series: recording !== null && recording.seriesIds.has(seriesId) ? { seriesId, intervalMs: recording.intervalMs } : null,
    ...(binding.tagId === undefined ? {} : { tag: binding.tagId }),
    ...(qualifiedReadings(plant).has(String(binding.path)) ? {
      meaningfulWhile: `while ${qualifiedReadings(plant).get(String(binding.path))!.words}`.slice(0, 80),
      invalidWhile: invalidWhileOf(plant, String(qualifiedReadings(plant).get(String(binding.path))!.flag)),
    } : {}),
    // A reading over a span of decades (an intermediate-range current) is written as a power of ten below its step (H9).
    ...(logarithmicSpan(binding.limits?.instrumentSpan ?? binding.limits?.hardRange) ? { decades: true as const } : {}),
    element: elementOf(plant, binding),
  }
}

const lineProjectionRevisions=new WeakMap<CompiledProcessPlant,string>()
/** Physical model identity stays unchanged when a solved line becomes readable.
 * Cache keys include the actual role/path/readability and unrecorded declaration
 * contribution, so an old known model digest cannot hide that semantic change. */
export const lineStateProjectionRevision=(plant:CompiledProcessPlant):string=>{
  const known=lineProjectionRevisions.get(plant)
  if(known)return known
  const contribution=[...lineStateSignals(plant.graph).byLink].map(([linkId,states])=>({linkId,states:states.map(({role,signal})=>({role,path:signal.path,readable:signal.capabilities?.readable,observable:observableOf(plant.id as ObjectId,plant,null,signal)}))}))
  const revision=createHash('sha256').update(JSON.stringify({modelDigest:plant.modelDigest,lineState:contribution})).digest('hex')
  lineProjectionRevisions.set(plant,revision)
  return revision
}

const revisions = new WeakMap<ReadonlySet<string>, WeakMap<CompiledProcessPlant, string>>()

/**
 * Includes the physical model and exact primary-line read projection, what the scene records of it (one scene's series set is
 * fixed) and, where the operating mode is given, its elements' lead lists in that mode (a digest: the lists depend on
 * the mode only, so a trip changes nothing here and the compose caches hold).
 */
export const declarationRevision = (plant: CompiledProcessPlant, recording: PlantRecording, mode?: string | null): string =>
  `${recordedRevision(plant, recording)}${mode === undefined ? '' : `:lead-${leadDigest(plant, mode)}`}`

const recordedRevision = (plant: CompiledProcessPlant, recording: PlantRecording): string => {
  if (recording === null) return `${lineStateProjectionRevision(plant)}:unrecorded`
  const known = revisions.get(recording.seriesIds) ?? new WeakMap<CompiledProcessPlant, string>()
  revisions.set(recording.seriesIds, known)
  const recorded = () => plant.graph.signalBindings.filter(binding => recording.seriesIds.has(recordingSeriesIdFor(plant.id, binding.path))).length
  const revision = known.get(plant) ?? `${lineStateProjectionRevision(plant)}:${recording.intervalMs}ms:${recorded()}`
  known.set(plant, revision)
  return revision
}

const declarationCache = new WeakMap<CompiledProcessPlant, Map<string, ObservationDeclaration>>()

/**
 * The Plant's declaration: its equipment and lines as elements, and its observables (its signals, then those
 * derived.ts reads); only those on `elementIds` where named. Given the operating mode, each component leads with its
 * equipment key values in that mode (leads.ts, Q22), an energy end a trip commands what verifies its stop (D-E), and
 * each device it bundles names it as its parent.
 */
export const plantDeclaration = (objectId: ObjectId, plant: CompiledProcessPlant, recording: PlantRecording, elementIds?: ReadonlyArray<string>, mode?: string | null): ObservationDeclaration => {
  const revision = declarationRevision(plant, recording, mode)
  const known = declarationCache.get(plant) ?? new Map<string, ObservationDeclaration>()
  declarationCache.set(plant, known)
  const whole = known.get(revision) ?? (() => {
    const graph = plant.graph
    const observables = withDecidingElements(plant, [
      ...graph.signalBindings.filter(binding => declares(plant, recording, binding)).map(binding => observableOf(objectId, plant, recording, binding)),
      ...derivedObservables(objectId, plant),
      ...criterionObservables(objectId, plant, unitOf),
    ])
    const declared = new Set(observables.map(observable => observable.ref))
    // What an energy end's detail judges it by and the table of its loops (criteria.ts, W1.4).
    const [criteria, tables] = [elementCriteria(objectId, plant, unitOf), elementTables(objectId, plant, path => declared.has(`${objectId}#${path}`))]
    const leads: ReadonlyMap<string, ReadonlyArray<string>> = mode === undefined ? new Map() : elementLeads(plant, mode)
    // What a component's detail leads with, as declared values only, each once, at most 16.
    const leadOf = (id: string): Array<string> => [...new Set((leads.get(id) ?? []).map(path => `${objectId}#${path}`).filter(ref => declared.has(ref)))].slice(0, 16)
    // What verifies its stop, once the commands of one trip commanding it read as written; only sets World can read.
    const stopOf = (id: string): ObservationDeclaration['elements'][number]['stopped'] => {
      const stop = elementStops(plant).get(id)
      const lead = [...new Set((stop?.lead ?? []).map(path => `${objectId}#${path}`).filter(ref => declared.has(ref)))].slice(0, 16)
      const when = (stop?.when ?? []).map(set => set.map(write => ({ ref: `${objectId}#${write.path}`, value: write.value as boolean | number | string })))
        .filter(set => set.length <= 16 && set.every(reading => declared.has(reading.ref))).slice(0, 4)
      return lead.length === 0 || when.length === 0 ? undefined : { when, lead }
    }
    const declaration: ObservationDeclaration = {
      objectId,
      revision,
      observables,
      elements: [
        ...graph.components.map(component => {
          const lead = leadOf(String(component.id))
          const stopped = stopOf(String(component.id))
          const shared = sharedComponentOf(plant.modelRef, String(component.id))
          return {
            id: String(component.id), class: component.metadata?.equipmentClass ?? component.kind, label: elementLabel(plant, component),
            ...(component.metadata?.presentation?.shortLabel === undefined ? {} : { shortLabel: component.metadata.presentation.shortLabel }),
            ...(component.metadata?.loopId === undefined ? {} : { group: component.metadata.loopId }),
            ...(shared === undefined ? {} : { component: shared }),
            ...(lead.length === 0 ? {} : { lead }),
            ...(stopped === undefined ? {} : { stopped }),
            ...(criteria.has(String(component.id)) ? { criteria: [...criteria.get(String(component.id))!] } : {}),
            ...(tables.has(String(component.id)) ? { table: tables.get(String(component.id))! } : {}),
          }
        }),
        // A device its equipment bundles (the pressurizer's relief and block valves) is an element of its own, drawn on its line.
        ...graph.components.flatMap(component => component.semantics.embedded.map(device => {
          const label = equipmentItemLabel(component, device)
          return {
            id: `${component.id}.${device.id}`, class: device.id, label, ...(label.length > 24 ? {} : { shortLabel: label }),
            ...(component.metadata?.loopId === undefined ? {} : { group: component.metadata.loopId }),
            parent: String(component.id),
          }
        })),
        ...graph.links.map(link => {
          const [from, to] = [graph.components[link.fromComponentIndex]!, graph.components[link.toComponentIndex]!]
          const short = `${nameOf(from)} → ${nameOf(to)}`
          return {
            id: String(link.id), class: link.kind, label: `${from.label} to ${to.label}`, ...(short.length > 24 ? {} : { shortLabel: short }),
            // A loop's own line is in its loop, as its readings group (a loop's hot and cold leg).
            ...(link.metadata?.loopId === undefined ? {} : { group: link.metadata.loopId }),
          }
        }),
      ],
      // How its alarms and trips are annunciated (annunciation.ts).
      annunciation: plantAnnunciation(plant),
    }
    known.set(revision, declaration)
    return declaration
  })()
  if (elementIds === undefined) return whole
  const named = new Set(elementIds)
  return { ...whole, observables: whole.observables.filter(observable => named.has(observable.element!)), elements: whole.elements.filter(element => named.has(element.id)) }
}

const byRef = new WeakMap<ObservationDeclaration, ReadonlyMap<string, Observable>>()

/** The observable a path of this Plant names, as declared; null for one it does not declare. */
export const declaredObservable = (objectId: ObjectId, plant: CompiledProcessPlant, recording: PlantRecording, path: string): Observable | null => {
  const declaration = plantDeclaration(objectId, plant, recording)
  const index = byRef.get(declaration) ?? new Map(declaration.observables.map(observable => [observable.ref, observable]))
  byRef.set(declaration, index)
  return index.get(`${objectId}#${path}`) ?? null
}
