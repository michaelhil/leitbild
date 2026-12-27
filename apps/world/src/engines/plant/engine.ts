// The frozen plant behind the engine's face. What it computes and what it allows is the plant's own code, which this file only calls:
// it drives the plant up to a time, reads its numbers as variables of its parts, and passes on what is ordered of them.
//
// The plant holds its 2,323 numbers itself while it runs. Between two computings nothing is changed in it: an order waits in the
// variable "ordered" until time next passes, so an order that is only tried, or that is refused elsewhere, leaves no trace in here.
import type { CarriedOut, Data, EngineCode, Named, Read, Refusal, Requested, Variables } from '@leitbild/scenario'
import { commandsForProcessPlantAction } from '../../plugins/process-plant/actions.ts'
import { validateProcessPlantControlWrite } from '../../plugins/process-plant/control-write-validation.ts'
import type { VariablePath } from '../../plugins/process-plant/graph/index.ts'
import { validateOperatorWrite } from '../../plugins/process-plant/operations/command-guard.ts'
import { compileProcessPlant } from '../../plugins/process-plant/plant-compiler.ts'
import { createPwrReferencePlantDefinition } from '../../plugins/process-plant/plant-definitions.ts'
import { createProcessPlantRuntimeInstances } from '../../plugins/process-plant/sim/runtime-instance-factory.ts'
import { processPlantRuntimeStateSchema, runtimeStateEntryFor, type ProcessPlantRuntimeState } from '../../plugins/process-plant/sim/runtime-state.ts'
import { bayOf } from './bay.ts'
import { definitionOf, localOf, ordersOf, PART, wordsOf } from './words.ts'
import { SUMMARY, summed } from './summary.ts'

/** The plant is computed in whole seconds of the session's time, its rules after each, as it always was: a session's own step changes nothing. */
const secondsAt = (time: number): number => Math.floor(time + 1e-6)
const ID = 'unit'
type Ordered = { readonly path: string; readonly to: number | boolean; readonly over?: number }

const no = (why: string, instead: string): Refusal => ({ done: false, why, instead })
const AGAIN = 'Set "of" of the unit: it then begins anew at its operating point.'
const orRefuse = <T extends object>(does: () => T, instead: string): T | Refusal => {
  try { return does() } catch (fault) { return no((fault as Error).message, instead) }
}

/** What the scenario says of the plant when it begins. The operating point has one name today, which the definition holds it to. */
const saidOf = (read: Read): { readonly loops: number; readonly start: string } => {
  const plants = read.moves.map(name => read.component(name)!).filter(here => here.ofs.includes('plant/pwr'))
  if (plants.length !== 1) throw new Error(`a unit contains one plant, and this one contains ${plants.length}`)
  return { loops: plants[0]!.parameters.loops as number, start: read.component(read.engine)!.parameters.start as string }
}
const begin = (loops: number, carried: Data | null | undefined) => {
  const plant = compileProcessPlant(createPwrReferencePlantDefinition({ id: ID, loopCount: loops }))
  const runtimeState = carried ? processPlantRuntimeStateSchema.parse({ schemaVersion: 1, plants: [carried] }) as ProcessPlantRuntimeState : null
  return createProcessPlantRuntimeInstances({ compiledPlants: [plant], runtimeState }).get(ID)!
}

export const engine: EngineCode = started => orRefuse(() => {
  const said = saidOf(started), carried = started.component(started.engine)!.variables.carried
  const unit = begin(said.loops, carried), { plant, runtime, ramps, protection } = unit, { graph } = plant, words = wordsOf(graph), bay = bayOf(unit, carried)
  const partOf = new Map(graph.components.map(part => [String(part.id), part])), orders = new Map(graph.components.map(part => [String(part.id), ordersOf(part)]))

  /** The component of each part of the plant. The plant's model fixes its parts: one that is missing, twice there or not known is refused. */
  const partsIn = (read: Read): ReadonlyMap<string, string> => {
    const now = saidOf(read), found = new Map<string, string>()
    if (now.loops !== said.loops || now.start !== said.start) throw new Error('its loops and its operating point are read when the unit begins')
    for (const name of read.moves) {
      const here = read.component(name)!
      if (!here.ofs.includes(PART)) continue
      const id = String(here.parameters.part), part = partOf.get(id)
      if (part === undefined || here.ofs.find(of => of.startsWith(`${PART}/`)) !== definitionOf(part)) throw new Error(`${name} is "${id}", and the plant has no such part of this sort`)
      if (found.has(id)) throw new Error(`${name} and ${found.get(id)} are the same part "${id}"`)
      found.set(id, name)
    }
    const missing = [...partOf.keys()].filter(id => !found.has(id))
    if (missing.length > 0) throw new Error(`the plant's model has parts that are not here: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ` and ${missing.length - 5} more` : ''}`)
    return found
  }
  const orderedIn = (read: Read): readonly Ordered[] => (read.component(read.engine)!.variables.ordered as { list?: readonly Ordered[] } | null | undefined)?.list ?? []

  /** What the plant computed, as variables; and what is ordered shows as ordered at once, before anything follows from it. */
  const variablesOf = (read: Read, parts: ReadonlyMap<string, string>, ordered: readonly Ordered[]): Variables => {
    const now = new Map(ordered.filter(order => order.over === undefined).map(order => [order.path, order.to]))
    const value = (path: string) => runtime.readVariable(path as VariablePath)
    const from = {
      number: (path: string) => value(path) as number, yes: (path: string) => value(path) === true,
      each: (sort: string, local: string) => graph.components.filter(part => part.kind === sort).map(part => value(`${part.id}.${local}`) as number),
    }
    const out: { [name: string]: Named<Data> } = {}
    for (const [id, name] of parts) {
      const part = partOf.get(id)!, known = words.get(part.kind)!
      out[name] = Object.fromEntries(part.variables.flatMap(({ path }) => {
        const word = known.get(localOf(path))
        return word === undefined ? [] : [[word.name, word.tell(now.get(String(path)) ?? value(String(path)))]]
      }))
    }
    for (const name of read.moves) { const sum = read.component(name)!.ofs.find(of => Object.hasOwn(SUMMARY, of)); if (sum !== undefined) out[name] = summed(sum, from) }
    return { ...out, ...bay.gives(read) }
  }

  const parts = partsIn(started)
  if (!carried && [...parts.values()].some(name => Object.values(started.component(name)!.variables).some(x => x !== null && x !== undefined)))
    throw new Error('variables of its parts are said, and not what the plant carries: it can go on only from a whole that it gave itself')

  /** Puts what was ordered into the plant. A new order of a position ends a slow one that still runs. A slow one is begun here and moves
   *  from the next second on: whether it may move at all, as when a controller was just set to manual, the plant says of what it has taken in. */
  const putIn = (ordered: readonly Ordered[]): void => {
    for (const { path: said, to, over } of ordered) {
      const path = said as VariablePath
      ramps.cancel(path)
      bay.ordered(said, to)
      if (over === undefined) runtime.writeCommand({ type: 'setVariable', path, value: to })
      else ramps.start({ id: said, path, target: to as number, durationMs: over * 1_000 })
    }
  }
  const second = (ordered: readonly Ordered[], read: Read): void => {
    ramps.apply(runtime.elapsedMs() + 1_000)
    putIn(ordered)
    bay.takesIn(read)
    runtime.tick(1_000)
    // What the rules tell besides is for the pages of today; what they do is in the plant, and what they hold goes along with what is kept.
    protection!.evaluate({ runtime, elapsedMs: runtime.elapsedMs(), sceneId: ID as never, sourceRuntimeId: ID })
  }

  const carryOut = ({ component, action, with: sent }: Requested, read: Read): CarriedOut | Refusal => {
    const parts = partsIn(read), before = orderedIn(read), here = read.component(component)!, waiting = new Map(before.map(order => [order.path, order.to]))
    // An order is judged with those before it that still wait: "set manual" and then "set position" can be ordered while the time stands.
    const asOrdered = { ...runtime, readVariable: (path: VariablePath) => waiting.get(String(path)) ?? runtime.readVariable(path) }
    const judged = { system: plant, runtime: asOrdered, protection: protection! }
    const give = (ordered: readonly Ordered[], told?: string): CarriedOut => {
      const list = [...before, ...ordered]
      return { done: true, ...(told === undefined ? {} : { told }), variables: { ...variablesOf(read, parts, list), [read.engine]: { ordered: { list: list as unknown as Data } } } }
    }
    if (here.ofs.includes('plant/faults')) {
      const writes = action === 'leak' ? [{ path: `${sent.pipe}.leak.areaFraction`, value: sent.area as number }]
        : commandsForProcessPlantAction({ actionId: action, graph, parameters: Object.fromEntries(Object.entries(sent).map(([name, x]) => [name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()), x])) })
      for (const { path, value } of writes) {
        const verdict = validateProcessPlantControlWrite({ ...judged, payload: { plantId: ID, path: path as VariablePath, value } })
        if (!verdict.accepted) return no(verdict.reason, 'Look at the plant, and request another fault.')
      }
      return give(writes.map(({ path, value }) => ({ path: String(path), to: value })), 'It is put in, and acts from when time next passes.')
    }
    const id = String(here.parameters.part), order = orders.get(id)?.get(action)
    if (order === undefined) return no(`Nothing carries out "${action}" of it.`, 'Request one of the actions that a look at it tells.')
    const to = order.is ?? sent.to as number | undefined, over = order.is === undefined ? sent.over as number | undefined : undefined, path = `${id}.${order.local}`
    if (to === undefined) return no('It is not said to what.', 'Send "to".')
    const verdict = validateOperatorWrite({ ...judged, payload: { plantId: ID, path: path as VariablePath, value: to }, origin: 'person' })
    if (!verdict.accepted) return no(verdict.reason, 'Do first what the reason names, or request another action.')
    return give([{ path, to, ...(over === undefined ? {} : { over }) }], over === undefined ? undefined : `It goes to ${to} within ${over} seconds from when time next passes.`)
  }

  return {
    compute: (to, read) => orRefuse(() => {
      const parts = partsIn(read), ordered = orderedIn(read), seconds = secondsAt(to) - secondsAt(read.computedTo)
      if (seconds <= 0) return { variables: variablesOf(read, parts, ordered) }
      for (let i = 0; i < seconds; i++) second(i === 0 ? ordered : [], read)
      // What was carried when it was last kept is of a time that is past.
      return { variables: { ...variablesOf(read, parts, []), [read.engine]: { ordered: null, carried: null } } }
    }, AGAIN),
    carryOut: (request, read) => orRefuse(() => carryOut(request, read), 'Look at the unit, and send what it names.'),
    carries: read => ({ [read.engine]: { carried: runtimeStateEntryFor({ plant, runtime, ramps, protection: protection! } as never, bay.cutOff(ID), undefined) as unknown as Data } }),
  }
}, `${AGAIN} What was kept by another edition of the plant's model is not converted.`)
