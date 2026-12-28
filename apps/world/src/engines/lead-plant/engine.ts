// The lead-cooled plant behind the engine's face. What it computes, what it allows and every sentence it says is the plant's own code
// (plugins/lfr-1: plant/, sim/, list.ts), which this file only calls: it runs the unit up to a time, tells its readings as variables of
// its parts as the meters show them, and passes on what is ordered of them.
//
// The unit holds its numbers itself while it runs. Between two computings nothing is changed in it: an order waits in the variable
// "ordered" until time next passes, so an order that is only tried, or that is refused elsewhere, leaves no trace in here.
import type { CarriedOut, Data, EngineCode, Named, Read, ReadComponent, Refusal, Requested, Variables } from '@leitbild/scenario'
import { compileLfr } from '../../plugins/lfr-1/definition.ts'
import { validatePlantWrite, type VariablePath } from '../../plugins/lfr-1/plant-kit.ts'
import { stepMs, units } from '../../plugins/lfr-1/plant/graph.ts'
import { controlOrders, eventOrders, tripReset } from '../../plugins/lfr-1/sim/orders.ts'
import { unitSaveSchema } from '../../plugins/lfr-1/sim/saves.ts'
import { keptStart } from '../../plugins/lfr-1/sim/starts.ts'
import { createLfrUnit, type LfrUnit } from '../../plugins/lfr-1/sim/unit.ts'
import { plantVersion } from '../../plugins/lfr-1/sim/version.ts'
import { ALARMS as LISTS, tellAlarms } from '../alarms.ts'
import { ALARM, alarmsOf, PROTECTION, type Answered } from './alarms.ts'
import { wholeOf } from './whole.ts'
import { EVENTS, isEvent, isolates, localOf, orderedOf, ordersOf, PART, sentence, SURE, wordsOf } from './words.ts'

const ID = 'unit'
/** Where a unit can begin that is not worked out as it starts: the plant's own state, kept in a file of this engine. */
export const STARTS: { readonly [start: string]: string } = { 'third-day': 'lead-plant/starts/third-day.json' }
/** The plant is computed in its own steps, a tenth of a second, counted from time 0 of the session, its rules after each. */
const stepsAt = (time: number): number => Math.floor(time * 1_000 / stepMs + 1e-6)

type Ordered = { readonly path: string; readonly to: number | boolean }
/** What waits until time next passes, in the order it was requested: orders of parts, and what was requested of alarms and trips. */
type Waits = Ordered | Answered
const ordersIn = (waits: readonly Waits[]): readonly Ordered[] => waits.filter((one): one is Ordered => 'path' in one)
const answeredIn = (waits: readonly Waits[]): readonly Answered[] => waits.filter((one): one is Answered => !('path' in one))

const no = (why: string, instead: string): Refusal => ({ done: false, why, instead })
const AGAIN = 'Set "of" of the unit: it then begins anew.'
const orRefuse = <T extends object>(does: () => T, instead: string): T | Refusal => {
  try { return does() } catch (fault) { return no(sentence((fault as Error).message), instead) }
}

/** The unit as the scenario begins it: from what it carried when it was kept, from a state of the plant's own, or at full power. */
const begin = async (read: Read): Promise<LfrUnit> => {
  const { variables, parameters } = read.component(read.engine)!, plant = compileLfr(ID), start = String(parameters.start)
  if (variables.carried) {
    const kept = unitSaveSchema.safeParse(variables.carried)
    if (!kept.success || kept.data.plantVersion !== plantVersion(plant)) throw new Error('What was kept is of another edition of the lead-cooled plant, and is not converted')
    return createLfrUnit({ plant, sceneId: ID as never, saved: kept.data })
  }
  if (start === 'full-power') return createLfrUnit({ plant, sceneId: ID as never })
  const file = STARTS[start]
  if (file === undefined) throw new Error(`A unit begins at "full-power" or at one of ${Object.keys(STARTS).map(one => `"${one}"`).join(', ')}, and "${start}" is none of them`)
  return createLfrUnit({ plant, sceneId: ID as never, saved: keptStart(new TextDecoder().decode(await read.file(file)), ID) })
}

export const engine: EngineCode = async started => {
  let unit: LfrUnit
  try { unit = await begin(started) } catch (fault) { return no(sentence((fault as Error).message), AGAIN) }
  return orRefuse(() => {
    const { instance, meters } = unit, { plant, runtime } = instance, { graph } = plant, words = wordsOf(graph), start = String(started.component(started.engine)!.parameters.start)
    /** The second of the session that a time of the plant is: a unit may begin three days into its own time, or be taken in late. */
    const offset = stepsAt(started.computedTo) * stepMs / 1_000 - runtime.elapsedMs() / 1_000, secondOf = (elapsedMs: number): number => +(elapsedMs / 1_000 + offset).toFixed(3)
    const alarms = alarmsOf(unit, ID, secondOf, new Map(started.moves.flatMap(name => {
      const { parameters, variables } = started.component(name)!, role = variables['acknowledged from']
      return typeof role === 'string' ? [[String(parameters.alarm), role] as const] : []
    })))
    const partOf = new Map(graph.components.map(part => [String(part.id), part])), orders = new Map(graph.components.map(part => [String(part.id), ordersOf(part)]))
    /** The readings that say nothing while their thermometer is silent, each with the reading that says whether it is. */
    const saysNothingUnless = new Map(graph.components.flatMap(part => (part.semantics?.meaningfulWhile ?? []).flatMap(({ flag, variables }) => variables.map(path => [String(path), flag] as const))))

    /** The component of each part of the plant. The plant's model fixes its parts: one that is missing, twice there or not known is refused. */
    type Parts = {
      readonly parts: ReadonlyMap<string, string>; readonly alarms: ReadonlyMap<string, string>; readonly protection: string | undefined; readonly events: string | undefined
      /** The alarms, the trips and their lists as they were read, by name: of them only the variables change. */
      readonly listed: ReadonlyMap<string, ReadComponent>
    }
    const readParts = (read: Read): Parts => {
      const found = new Map<string, string>(), told = new Map<string, string>(), listed = new Map<string, ReadComponent>()
      let protection: string | undefined, events: string | undefined
      if (String(read.component(read.engine)!.parameters.start) !== start) throw new Error('Where it begins is read when the unit begins')
      for (const name of read.moves) {
        const here = read.component(name)!
        if (here.ofs.includes(ALARM) || here.ofs.includes(LISTS)) listed.set(name, here)
        if (here.ofs.includes(PROTECTION)) protection ??= name
        if (here.ofs.includes(EVENTS)) events ??= name
        if (here.ofs.includes(ALARM)) {
          const id = String(here.parameters.alarm)
          if (!alarms.rules.has(id) || told.has(id)) throw new Error(`${name} is the alarm "${id}", and the plant has ${told.has(id) ? 'it once' : 'none of that name'}`)
          told.set(id, name)
        }
        if (!here.ofs.includes(PART)) continue
        const id = String(here.parameters.part)
        if (!partOf.has(id)) throw new Error(`${name} is "${id}", and the plant has no such part`)
        if (found.has(id)) throw new Error(`${name} and ${found.get(id)} are the same part "${id}"`)
        found.set(id, name)
      }
      const missing = [...[...partOf.keys()].filter(id => !found.has(id)), ...[...alarms.rules.keys()].filter(id => !told.has(id))]
      if (missing.length > 0) throw new Error(`The plant has parts, alarms or trips that are not here: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ` and ${missing.length - 5} more` : ''}`)
      return { parts: found, alarms: told, protection, events, listed }
    }
    /** The parts are read when the unit begins and when the session has changed its components, which it says by a computing in which no
     *  time passes. In between they are the same. */
    let known: { readonly moves: readonly string[]; readonly parts: Parts } | undefined
    const partsIn = (read: Read, anew = false): Parts => {
      if (anew || known === undefined || known.moves.length !== read.moves.length || known.moves.some((name, i) => name !== read.moves[i])) known = { moves: read.moves, parts: readParts(read) }
      return known.parts
    }
    const ownOf = (read: Read): Named<Data> => read.component(read.engine)!.variables
    const waitsIn = (read: Read): readonly Waits[] => (ownOf(read).ordered as { list?: readonly Waits[] } | null | undefined)?.list ?? []
    /** The runtime as it will read with the orders that wait: an order is judged with those before it. */
    const asOrdered = (waits: readonly Waits[]): typeof runtime => {
      const waiting = new Map(ordersIn(waits).map(order => [order.path, order.to]))
      return waiting.size === 0 ? runtime : {
        ...runtime, readVariable: path => waiting.get(String(path)) ?? runtime.readVariable(path),
        readVariableSnapshot: path => { const now = runtime.readVariableSnapshot(path); return { ...now, value: waiting.get(String(path)) ?? now.value } },
      }
    }

    /** What the plant computed, as variables: every reading as its meter shows it, and what is ordered as ordered at once, before
     *  anything follows from it. `whole`: with what the unit says of itself, which changes only as time passes. */
    const variablesOf = ({ parts, alarms: named, protection: trips, listed }: Parts, waits: readonly Waits[], whole: boolean): { [name: string]: Named<Data> } => {
      const ordered = new Map(ordersIn(waits).map(order => [order.path, order.to])), out: { [name: string]: Named<Data> } = {}
      for (const [id, name] of parts) {
        const part = partOf.get(id)!, known = words.get(part.kind)!, said: { [name: string]: Data } = {}
        for (const { path } of part.variables) {
          const word = known.get(localOf(path)), flag = saysNothingUnless.get(String(path))
          if (word === undefined) continue
          const x = flag !== undefined && runtime.readVariable(flag) !== true ? null : ordered.get(String(path)) ?? meters.runtime.readVariable(path)
          if (typeof x === 'number' && !Number.isFinite(x)) throw new Error(`${path} is no number any more`)
          said[word.name] = word.tell(x as Data)
        }
        out[name] = said
      }
      const each = alarms.each(alarms.with(answeredIn(waits)))
      // Under which one an alarm stands, by that one's component: a list puts followers under their cause by it.
      for (const [id, name] of named) { const one = each.get(id)!, cause = one['follows from']; out[name] = typeof cause === 'string' ? { ...one, 'follows from': named.get(cause)! } : one }
      // The lists say of them what every list of alarms says.
      Object.assign(out, tellAlarms({ ...started, moves: [...listed.keys()], component: name => { const one = listed.get(name); return one === undefined ? undefined : { ...one, variables: { ...one.variables, ...out[name] } } } }, 0, {}))
      if (trips !== undefined) {
        const reset = tripReset({ plant, runtime: asOrdered(waits) })
        out[trips] = { ...out[trips], 'can be reset': reset !== undefined && reset.refused === undefined, 'not reset because': reset?.refused === undefined ? null : sentence(reset.refused) }
      }
      return whole ? { ...out, [started.engine]: wholeOf(unit, ID, secondOf) } : out
    }
    /** With what the unit holds for itself. Which steam generator a leak begins in is drawn once, when a unit first begins, and held. */
    const withOwn = (read: Read, variables: { [name: string]: Named<Data> }, own: Named<Data>): Variables =>
      ({ ...variables, [read.engine]: { ...variables[read.engine], ...own, ...(typeof ownOf(read).chance === 'string' ? {} : { chance: crypto.randomUUID() }) } })

    partsIn(started)

    /** Puts what was ordered into the plant: it acts in the first step that follows. */
    const putIn = (waits: readonly Waits[]): void => {
      for (const one of waits) {
        if ('path' in one) runtime.writeCommand({ type: 'setVariable', path: one.path as VariablePath, value: one.to })
        else alarms.putIn(instance.protection, one)
      }
    }

    const carryOut = ({ component, action, with: sent, from: role, tried: _tried }: Requested, read: Read): CarriedOut | Refusal => {
      const parts = partsIn(read), before = waitsIn(read), here = read.component(component)
      if (here === undefined) return no(`${component} is no part of this unit.`, 'Look at the unit: it tells its parts.')
      const now = asOrdered(before), asked = (path: string) => now.readVariable(path as VariablePath) as number | boolean, { protection } = alarms.with(answeredIn(before))
      const give = (ordered: readonly Waits[], told?: string): CarriedOut => {
        const list = [...before, ...ordered]
        return { done: true, ...(told === undefined ? {} : { told }), variables: { ...variablesOf(parts, list, false), [read.engine]: { ordered: { list: list as unknown as Data } } } }
      }
      /** The orders of one request, all or none: each is checked as the plant checks a write of that origin. */
      const ordered = (does: () => ReturnType<typeof controlOrders>, origin: 'person' | 'system', instead: string, told?: string): CarriedOut | Refusal => {
        let orders: ReturnType<typeof controlOrders>
        try { orders = does() } catch (fault) { return no(sentence((fault as Error).message), instead) }
        for (const { path, value } of orders) {
          const verdict = validatePlantWrite({ system: plant, runtime: now, protection, payload: { plantId: ID, path, value }, origin })
          if (!verdict.accepted) return no(sentence(verdict.reason), instead)
        }
        return give(orders.map(({ path, value }) => ({ path: String(path), to: value as number | boolean })), told)
      }
      if (here.ofs.includes(EVENTS)) {
        if (!isEvent(action)) return no(`Nothing lets "${action}" happen.`, 'Request one of the actions that a look at it tells.')
        // Which session it is and how long the plant has run: the same request, only tried or done, finds the same steam generator.
        return ordered(() => eventOrders(asked, action, `${ownOf(read).chance ?? ''} ${runtime.elapsedMs()}`), 'system', 'Look at the plant, and let something else happen.', 'It happens when time next passes.')
      }
      if (here.ofs.includes(LISTS)) {
        if (action === 'reset') {
          const reset = tripReset({ plant, runtime: now })
          if (reset === undefined) return no('No trip stands.', 'Look at "standing".')
          if (reset.refused !== undefined) return no(sentence(reset.refused), 'Remove first what the reason names, and look at "can be reset".')
          // The protection's own orders, which no person can write: only this reset takes them back.
          return give([{ reset: reset.ruleIds }, ...reset.orders.map(({ path, value }) => ({ path: String(path), to: value as boolean }))], 'The trips are reset. What they ordered stays as it is until somebody orders it otherwise.')
        }
        const unseen = alarms.unseen(protection).filter(alarm => here.contains.includes(parts.alarms.get(alarm)!))
        return unseen.length === 0 ? no('None of them asks for attention.', 'Look at "not acknowledged".') : give(unseen.map(alarm => ({ alarm, ...(role === undefined ? {} : { from: role }) })))
      }
      if (here.ofs.includes(ALARM)) {
        const alarm = String(here.parameters.alarm)
        if (action !== 'acknowledge') return no(`Nothing carries out "${action}" of an alarm.`, 'Request "acknowledge" of it.')
        return alarms.unseen(protection).includes(alarm) ? give([{ alarm, ...(role === undefined ? {} : { from: role }) }])
          : no('There is nothing to acknowledge: it has not come, or it was acknowledged.', 'Look at it: "standing" and "since" say how it is.')
      }
      const control = orders.get(String(here.parameters.part))?.get(action)
      if (control === undefined) return no(`Nothing carries out "${action}" of it.`, 'Request one of the actions that a look at it tells.')
      const to = orderedOf(control, sent?.to)
      if ('why' in to) return no(to.why, 'Send "to" as the action says it.')
      // The last steam generator in service is isolated like the first by the plant's own rules: a slip there leaves the reactor without
      // water. So the engine asks for it twice, and says what follows.
      if (to.value === true && sent?.[SURE] !== true && isolates(control.path) && asked(control.path) !== true && asked('CORE.shutDown') !== true
        && !units.some(unit => `SG${unit}.isolate` !== control.path && asked(`SG${unit}.isolate`) !== true)) {
        return no(`${control.label} is the last one in service. With it isolated no feedwater flows: above 10 % power the reactor trips after 5 seconds, and below that nothing takes its heat.`, `Send it again with "${SURE}": true to isolate it all the same.`)
      }
      return ordered(() => controlOrders(asked, control.path, to.value), 'person', 'Do first what the reason names, or request another action.')
    }

    return {
      compute: (to, read) => orRefuse(() => {
        const waits = waitsIn(read), steps = stepsAt(to) - stepsAt(read.computedTo), parts = partsIn(read, to === read.computedTo)
        if (steps <= 0) return { variables: withOwn(read, variablesOf(parts, waits, true), {}) }
        putIn(waits)
        unit.advance(steps * stepMs, () => new Date(Math.round(secondOf(runtime.elapsedMs()) * 1_000)).toISOString() as never)
        const halt = unit.halt()
        if (halt !== undefined) throw new Error(`The unit stands still: ${halt.why}`)
        // What was carried when it was last kept is of a time that is past.
        return { variables: withOwn(read, variablesOf(parts, [], true), { ordered: null, carried: null }) }
      }, AGAIN),
      carryOut: (request, read) => orRefuse(() => carryOut(request, read), 'Look at the unit, and send what it names.'),
      // As a file holds it: the plant's own save, which it has always written as text.
      carries: read => ({ [read.engine]: { carried: JSON.parse(JSON.stringify(unit.save())) as Data } }),
    }
  }, `${AGAIN} What was kept by another edition of the plant is not converted.`)
}
