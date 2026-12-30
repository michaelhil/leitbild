// The frozen plant behind the engine's face. What it computes and what it allows is the plant's own code, which this file only calls:
// it drives the plant up to a time, reads its numbers as variables of its parts, and passes on what is ordered of them.
//
// The plant holds its 2,323 numbers itself while it runs. Between two computings nothing is changed in it: an order waits in the
// variable "ordered" until time next passes, so an order that is only tried, or that is refused elsewhere, leaves no trace in here.
import type { CarriedOut, Data, EngineCode, Named, Read, ReadComponent, Refusal, Requested, Variables } from '@leitbild/scenario'
import { commandsForProcessPlantAction } from '../../plugins/process-plant/actions.ts'
import { validateProcessPlantControlWrite } from '../../plugins/process-plant/control-write-validation.ts'
import type { VariablePath } from '../../plugins/process-plant/graph/index.ts'
import { validateOperatorWrite } from '../../plugins/process-plant/operations/command-guard.ts'
import { compileProcessPlant } from '../../plugins/process-plant/plant-compiler.ts'
import { createPwrReferencePlantDefinition } from '../../plugins/process-plant/plant-definitions.ts'
import { createProcessPlantRuntimeInstances } from '../../plugins/process-plant/sim/runtime-instance-factory.ts'
import { processPlantRuntimeStateSchema, runtimeStateEntryFor, type ProcessPlantRuntimeState } from '../../plugins/process-plant/sim/runtime-state.ts'
import { ALARMS, tellAlarms } from '../alarms.ts'
import { ALARM, alarmsOf, type Answered, CAUSES } from './alarms.ts'
import { BAY, bayOf } from './bay.ts'
import { READ_OUT, readOutsNow, readOutsOf } from './read-outs.ts'
import { type Slow, slowOrder } from './slow-orders.ts'
import { definitionOf, localOf, ordersOf, PART, wordsOf } from './words.ts'
import { SUMMARY, summed } from './summary.ts'

/** The plant is computed in whole seconds of the session's time, its rules after each, as it always was: a session's own step changes nothing. */
const secondsAt = (time: number): number => Math.floor(time + 1e-6)
const ID = 'unit'
type Ordered = { readonly path: string; readonly to: number | boolean; readonly over?: number }
/** What waits until time next passes, in the order it was requested: orders of parts, and what was requested of alarms. */
type Waits = Ordered | Answered
const ordersIn = (waits: readonly Waits[]): readonly Ordered[] => waits.filter((one): one is Ordered => 'path' in one)
const answeredIn = (waits: readonly Waits[]): readonly Answered[] => waits.filter((one): one is Answered => 'alarm' in one)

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
  /** The second of the session that a time of the plant is: a unit may have been taken in when the session had run for a while. */
  const offset = secondsAt(started.computedTo) - runtime.elapsedMs() / 1_000, secondOf = (elapsedMs: number): number => +(elapsedMs / 1_000 + offset).toFixed(3)
  const alarms = alarmsOf(unit, secondOf, new Map(started.moves.flatMap(name => {
    const { parameters, variables } = started.component(name)!, role = variables['acknowledged from']
    return typeof role === 'string' ? [[String(parameters.alarm), role] as const] : []
  })))
  const partOf = new Map(graph.components.map(part => [String(part.id), part])), orders = new Map(graph.components.map(part => [String(part.id), ordersOf(part)]))
  const readOuts = new Map(readOutsOf(plant).map(one => [one.id, one])), readOut = readOutsNow(unit)

  /** The component of each part of the plant. The plant's model fixes its parts: one that is missing, twice there or not known is refused. */
  type Parts = {
    readonly parts: ReadonlyMap<string, string>; readonly alarms: ReadonlyMap<string, string>; readonly readOuts: ReadonlyMap<string, string>; readonly bay: string | undefined
    /** The alarms, the trips and their lists as they were read, by name: of them only the variables change. */
    readonly listed: ReadonlyMap<string, ReadComponent>
    /** What tells of the unit as a whole, each with what of these it is. */
    readonly sums: readonly (readonly [name: string, of: string])[]
  }
  const readParts = (read: Read): Parts => {
    const now = saidOf(read), found = new Map<string, string>(), told = new Map<string, string>(), beside = new Map<string, string>(), sums: [string, string][] = [], listed = new Map<string, ReadComponent>()
    let bay: string | undefined
    if (now.loops !== said.loops || now.start !== said.start) throw new Error('its loops and its operating point are read when the unit begins')
    for (const name of read.moves) {
      const here = read.component(name)!
      if (here.ofs.includes(ALARM) || here.ofs.includes(ALARMS)) listed.set(name, here)
      if (here.ofs.includes(ALARM)) {
        const id = String(here.parameters.alarm)
        if (!alarms.rules.has(id) || told.has(id)) throw new Error(`${name} is the alarm "${id}", and the plant has ${told.has(id) ? 'it once' : 'none of that name'}`)
        told.set(id, name)
      }
      const sum = here.ofs.find(of => Object.hasOwn(SUMMARY, of))
      if (sum !== undefined) sums.push([name, sum])
      if (here.ofs.includes(BAY)) bay ??= name
      if (here.ofs.includes(READ_OUT)) {
        const id = String(here.parameters.which), one = readOuts.get(id)
        if (one === undefined || beside.has(id) || !here.ofs.includes(one.of)) throw new Error(`${name} is "${id}", and the plant has ${beside.has(id) ? 'it once' : 'none of that name and sort'}`)
        beside.set(id, name)
      }
      if (!here.ofs.includes(PART)) continue
      const id = String(here.parameters.part), part = partOf.get(id)
      if (part === undefined || here.ofs.find(of => of.startsWith(`${PART}/`)) !== definitionOf(part)) throw new Error(`${name} is "${id}", and the plant has no such part of this sort`)
      if (found.has(id)) throw new Error(`${name} and ${found.get(id)} are the same part "${id}"`)
      found.set(id, name)
    }
    const missing = [...[...partOf.keys()].filter(id => !found.has(id)), ...[...alarms.rules.keys()].filter(id => !told.has(id)), ...[...readOuts.keys()].filter(id => !beside.has(id))]
    if (missing.length > 0) throw new Error(`the plant's model has parts, lines, safety functions or alarms that are not here: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ` and ${missing.length - 5} more` : ''}`)
    return { parts: found, alarms: told, readOuts: beside, bay, listed, sums }
  }
  /** The parts are read when the unit begins and when the session has changed its components, which it says by a computing in which no time
   *  passes. In between they are the same: 360 components are not read again for every second. */
  let known: { readonly moves: readonly string[]; readonly parts: Parts } | undefined
  const partsIn = (read: Read, anew = false): Parts => {
    if (anew || known === undefined || known.moves.length !== read.moves.length || known.moves.some((name, i) => name !== read.moves[i])) known = { moves: read.moves, parts: readParts(read) }
    return known.parts
  }
  const waitsIn = (read: Read): readonly Waits[] => (read.component(read.engine)!.variables.ordered as { list?: readonly Waits[] } | null | undefined)?.list ?? []

  /** Why the reactor, the turbine or safety injection is as it is, by the component that says so: found when it becomes so, and held while it is. */
  const causes = new Map<string, Data>(started.moves.flatMap(name => {
    const here = started.component(name)!, of = here.ofs.find(one => Object.hasOwn(CAUSES, one)), said = of === undefined ? undefined : here.variables[CAUSES[of]!.variable]
    return typeof said === 'string' ? [[of!, said]] : []
  }))
  /** Names that were told once: one that is not set any more is then told as not set, and one that never was is left out. A request that is
   *  only tried tells nothing that lasts. */
  const toldOnce = new Set(started.moves.flatMap(name => Object.entries(started.component(name)!.variables).filter(([, x]) => x !== null && x !== undefined).map(([variable]) => `${name}.${variable}`)))
  const tellingOf = (tried: boolean) => (name: string, said: Named<Data>): Named<Data> => Object.fromEntries(Object.entries(said).filter(([variable, x]) => {
    if (x !== null && !tried) toldOnce.add(`${name}.${variable}`)
    return x !== null || toldOnce.has(`${name}.${variable}`)
  }))
  /** The slow orders that run and those that wait, by path. */
  const slowIn = (ordered: readonly Ordered[]): ReadonlyMap<string, Slow> => {
    const slow = new Map<string, Slow>(ramps.snapshot().active.map(one => [String(one.path), one]))
    for (const { path, to, over } of ordered) {
      slow.delete(path)
      if (over !== undefined) slow.set(path, { from: runtime.readVariable(path as VariablePath) as number, target: to as number, startedAtMs: runtime.elapsedMs(), durationMs: over * 1_000 })
    }
    return slow
  }

  const value = (path: string) => runtime.readVariable(path as VariablePath)
  const from = {
    number: (path: string) => value(path) as number, yes: (path: string) => value(path) === true,
    each: (sort: string, local: string) => graph.components.filter(part => part.kind === sort).map(part => value(`${part.id}.${local}`) as number),
  }

  /** What the plant computed, as variables; and what is ordered shows as ordered at once, before anything follows from it. */
  const variablesOf = ({ parts, alarms: named, readOuts: beside, bay: bayName, listed, sums }: Parts, waits: readonly Waits[], tried = false): Variables => {
    const told = tellingOf(tried)
    const ordered = ordersIn(waits), slow = slowIn(ordered), now = new Map(ordered.filter(order => order.over === undefined).map(order => [order.path, order.to]))
    const out: { [name: string]: Named<Data> } = {}
    for (const [id, name] of parts) {
      const part = partOf.get(id)!, known = words.get(part.kind)!, slowly: { [name: string]: Data } = {}, said: { [name: string]: Data } = {}
      for (const { path } of part.variables) {
        const word = known.get(localOf(path)), goes = slow.get(String(path))
        if (word === undefined) continue
        said[word.name] = word.tell(now.get(String(path)) ?? value(String(path)))
        if (goes !== undefined) slowly[word.name] = slowOrder(word, goes, value(String(path)) as number, secondOf)
      }
      out[name] = { ...said, ...told(name, { 'slow-orders': Object.keys(slowly).length === 0 ? null : slowly }) }
    }
    const readNow = readOut()
    for (const [id, name] of beside) out[name] = readNow.get(id)!
    const answered = answeredIn(waits), each = alarms.each(answered, alarms.with(answered))
    for (const [id, name] of named) { const one = each.get(id)!, called = (of: string): Data => { const cause = one[of]; return typeof cause === 'string' ? named.get(cause) ?? null : null }; out[name] = told(name, { ...one, 'follows from': called('follows from'), 'expected after': called('expected after') }) }
    // The lists say of them what every list of alarms says.
    Object.assign(out, tellAlarms({ ...started, moves: [...listed.keys()], component: name => { const one = listed.get(name); return one === undefined ? undefined : { ...one, variables: { ...one.variables, ...out[name] } } } }, 0, {}))
    for (const [name, sum] of sums) out[name] = { ...summed(sum, from), ...(Object.hasOwn(CAUSES, sum) ? told(name, { [CAUSES[sum]!.variable]: causes.get(sum) ?? null }) : {}) }
    return { ...out, ...bay.gives(bayName) }
  }

  const parts = partsIn(started)
  if (!carried && ([...parts.parts.values(), ...parts.readOuts.values()].some(name => Object.values(started.component(name)!.variables).some(x => x !== null && x !== undefined))
    || [...parts.alarms.values()].some(name => { const { times, standing } = started.component(name)!.variables; return times !== 0 || standing === true })))
    throw new Error('variables of its parts are said, and not what the plant carries: it can go on only from a whole that it gave itself')

  /** Puts what was ordered into the plant. A new order of a position ends a slow one that still runs. A slow one is begun here and moves
   *  from the next second on: whether it may move at all, as when a controller was just set to manual, the plant says of what it has taken in. */
  const putIn = (waits: readonly Waits[]): void => {
    for (const one of waits) {
      if ('alarm' in one) { alarms.putIn(protection!, one); continue }
      const { path: said, to, over } = one, path = said as VariablePath
      ramps.cancel(path)
      bay.ordered(said, to)
      if (over === undefined) runtime.writeCommand({ type: 'setVariable', path, value: to })
      else ramps.start({ id: said, path, target: to as number, durationMs: over * 1_000 })
    }
  }
  const second = (waits: readonly Waits[], read: Read, bayName: string | undefined): void => {
    ramps.apply(runtime.elapsedMs() + 1_000)
    putIn(waits)
    bay.takesIn(read, bayName)
    runtime.tick(1_000)
    // What the rules do is in the plant, and what they hold and tell is read from the protection when the variables are made.
    protection!.evaluate({ runtime, elapsedMs: runtime.elapsedMs(), sceneId: ID as never, sourceRuntimeId: ID })
    for (const [of, { so, group }] of Object.entries(CAUSES)) if (SUMMARY[of]![so]!(from) !== true) causes.delete(of); else if (!causes.has(of)) causes.set(of, alarms.cause(group))
  }

  const carryOut = ({ component, action, with: sent, from: role, tried }: Requested, read: Read): CarriedOut | Refusal => {
    const parts = partsIn(read), before = waitsIn(read), here = read.component(component)!, waiting = new Map(ordersIn(before).map(order => [order.path, order.to]))
    // An order is judged with those before it that still wait: "set manual" and then "set position" can be ordered while the time stands.
    const asOrdered: typeof runtime = {
      ...runtime, readVariable: path => waiting.get(String(path)) ?? runtime.readVariable(path),
      readVariableSnapshot: path => { const now = runtime.readVariableSnapshot(path); return { ...now, value: waiting.get(String(path)) ?? now.value } },
    }
    const judged = { system: plant, runtime: asOrdered, protection: alarms.with(answeredIn(before)) }
    const give = (ordered: readonly Waits[], told?: string): CarriedOut => {
      const list = [...before, ...ordered]
      return { done: true, ...(told === undefined ? {} : { told }), variables: { ...variablesOf(parts, list, tried === true), [read.engine]: { ordered: { list: list as unknown as Data } } } }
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
    if (here.ofs.includes(ALARMS)) {
      const unseen = alarms.unseen(judged.protection).filter(alarm => here.contains.includes(parts.alarms.get(alarm)!))
      return unseen.length === 0 ? no('None of them asks for attention.', 'Look at "not acknowledged".') : give(unseen.map(alarm => ({ alarm, does: 'acknowledge', ...(role === undefined ? {} : { from: role }) })))
    }
    if (here.ofs.includes(ALARM)) {
      const one = { alarm: String(here.parameters.alarm), does: action, ...(role === undefined ? {} : { from: role }), ...(action === 'shelve' ? { seconds: sent.seconds } : {}) } as Answered
      if (action === 'shelve' && sent.seconds === undefined) return no('It is not said for how long.', 'Send "seconds".')
      return alarms.refusal(one, judged.protection, asOrdered) ?? give([one], action === 'reset' ? 'It is reset. What it ordered stays as it is until somebody orders it otherwise.' : undefined)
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
      const waits = waitsIn(read), seconds = secondsAt(to) - secondsAt(read.computedTo), parts = partsIn(read, to === read.computedTo)
      if (seconds <= 0) return { variables: variablesOf(parts, waits) }
      for (let i = 0; i < seconds; i++) second(i === 0 ? waits : [], read, parts.bay)
      // What was carried when it was last kept is of a time that is past.
      return { variables: { ...variablesOf(parts, []), [read.engine]: { ordered: null, carried: null } } }
    }, AGAIN),
    carryOut: (request, read) => orRefuse(() => carryOut(request, read), 'Look at the unit, and send what it names.'),
    carries: read => ({ [read.engine]: { carried: runtimeStateEntryFor({ plant, runtime, ramps, protection: protection! } as never, bay.cutOff(ID), undefined) as unknown as Data } }),
  }
}, `${AGAIN} What was kept by another edition of the plant's model is not converted.`)
