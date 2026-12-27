// The railway: the engine that runs the trains of a line by its signals. The law is the railway's own (plugins/railway), stepped ten
// times a second; this file reads what the line and its trains are, tells the law who has the desk and the cabs, and gives what it
// says as variables. The run is large, so it is held here while the session runs and given when the session keeps or rests (39).
import { type Data, type EngineCode, type Read, type Refusal, type Variables, isRefusal } from '@leitbild/scenario'
import { norway } from '../../plugins/railway/engine/country.ts'
import type { Network } from '../../plugins/railway/engine/network.ts'
import { STEP_MS } from '../../plugins/railway/engine/railway.ts'
import { DISPATCHER } from '../../plugins/railway/model.ts'
import { createRun, type Run, type RunState } from '../../plugins/railway/run/run.ts'
import { builtOn } from './built.ts'
import { instead, no, orderOf } from './orders.ts'
import { variablesOf } from './told.ts'
import { desksOf, isTaken, lineOf, rolesIn, type Train, trainsOf } from './trains.ts'

/** What the engine leaves when it is kept: when its run began, what each train said then, and the run. */
type Left = { readonly from: number; readonly trains: { readonly [name: string]: string }; readonly run: RunState }
const saidBy = (trains: readonly Train[]): Left['trains'] => Object.fromEntries(trains.map(train => [train.name, train.said]))
const alike = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const orRefuse = <T extends object>(does: () => T): T | Refusal => {
  try { return does() } catch (fault) { return no((fault as Error).message, 'Mend what it names, and take the line in anew.') }
}

/** The mark by which the law knows whoever has a role: it asks who gives an order, and the session has said that already. */
const HOLDER = 'whoever has the role'
/** Tells the law which roles are taken now: a train whose cab is left drives itself, and a line whose desk is left sets its own routes. */
const tellRoles = (run: Run, read: Read, trains: readonly Train[], sits: Set<string>): void => {
  const all = [[DISPATCHER, 'the dispatcher', desksOf(read)], ...trains.map(train => [train.id, `the driver of ${train.label}`, train.cabs] as const)] as const
  for (const [seat, name, roles] of all) {
    const taken = isTaken(read, roles)
    if (taken === sits.has(seat)) continue
    run.order(taken ? 'seat.take' : 'seat.leave', { seat, holder: HOLDER, ...(taken ? { name } : {}) }, 'person')
    if (taken) sits.add(seat); else sits.delete(seat)
  }
}
/** The run as it is kept. Of what was said and done only the messages stay, and where each train stopped or left last: the law asks for
 *  those, and the lines of the session have the rest. */
const saved = (run: Run, trains: readonly Train[]): RunState => {
  const all = JSON.parse(JSON.stringify(run.save())) as RunState
  const last = new Set(trains.map(({ label }) => all.log.filter(({ who, what }) => who === label && (what === 'stopped' || what === 'left')).at(-1)?.n))
  return { ...all, log: all.log.filter(({ n, what }) => what === 'message' || last.has(n)) }
}
/** What the engine takes in when it begins, with the variables it has from then on. */
const takenIn = (net: Network, trains: readonly Train[], variables: Variables, engine: string): ReturnType<typeof builtOn> =>
  Object.fromEntries(Object.entries(builtOn(net, trains)).map(([group, use]) => [group, { ...use, contains:
    Object.fromEntries(Object.entries(use.contains).map(([name, one]) => [name, { ...one, variables: variables[`${engine}/${group}/${name}`]! }])) }]))

export const engine: EngineCode = started => orRefuse(() => {
  const net = lineOf(started), left = started.component(started.engine)!.variables.run as unknown as Left | null | undefined
  const from = left?.from ?? started.computedTo, trains = trainsOf(started, net, from)
  if (left && !alike(left.trains, saidBy(trains))) throw new Error('its run is of other trains than there are now')
  if (left && Math.abs(from + left.run.railway.t / 1_000 - started.computedTo) > 1) throw new Error('its run is of another time than the session')
  /** A run, and who the law has been told sits in it. A name drawn by chance decides when each train is ready, once and for all. */
  const begun = (goesOn?: RunState) =>
    ({ run: createRun(net, norway, trains, crypto.randomUUID(), goesOn), sits: new Set(Object.keys(goesOn?.seats ?? {})) })
  // MODEL: statement 30 says that an engine holds in variables what it needs later, and 39 that it gives all it carries when the session
  // keeps. The run is taken as the second: as a variable it would be told every second to everyone who looks at the line.
  const now = begun(left?.run)
  let isBuilt = Boolean(left)
  /** The trains with the cabs they have now. */
  const present = (read: Read): readonly Train[] => trains.map(train => ({ ...train, cabs: rolesIn(read, train.name) }))
  /** Why the engine cannot go on with what was changed: the run is of the line and the trains it began with. */
  const changed = (read: Read): Refusal | undefined => {
    const anew = no('A line runs with the trains it began with.', 'Take the line out, and take it in again with the trains as they should be: it then begins anew.')
    const is = orRefuse(() => trainsOf(read, lineOf(read), from))
    if (isRefusal(is)) return is
    if (lineOf(read) !== net || !alike(saidBy(is), saidBy(trains))) return anew
    const all = isBuilt ? Object.entries(builtOn(net, trains)).flatMap(([group, { contains }]) => [group, ...Object.keys(contains).map(one => `${group}/${one}`)]) : []
    const lacks = all.map(name => `${read.engine}/${name}`).find(name => read.component(name) === undefined)
    return lacks === undefined ? undefined : no(`The line is not whole without ${lacks}.`, 'Leave it where it is.')
  }
  return {
    compute: (to, read) => {
      const why = to === read.computedTo ? changed(read) : undefined
      if (why !== undefined) return why
      const all = present(read), until = Math.floor((to - from) * 1_000 / STEP_MS + 1e-6) * STEP_MS
      tellRoles(now.run, read, all, now.sits)
      while (now.run.railway.state.t < until) now.run.step()
      const variables = variablesOf(now.run, all, read, from)
      if (isBuilt) return { variables }
      isBuilt = true
      // What is not there yet gets its first variables with being taken in.
      return {
        variables: Object.fromEntries(Object.entries(variables).filter(([name]) => read.component(name) !== undefined)),
        takesIn: takenIn(net, all, variables, read.engine),
      }
    },
    carryOut: (request, read) => {
      const all = present(read), { run, sits } = request.tried ? begun(structuredClone(now.run.save())) : now
      tellRoles(run, read, all, sits)
      const order = orderOf(request, read, run, all)
      if ('done' in order) return order
      const person = all.some(train => train.name === request.component) || isTaken(read, desksOf(read))
      const refused = run.order(order.order, { ...order.with, ...(person ? { holder: HOLDER } : {}) }, person ? 'person' : 'ai')
      if (refused !== undefined) return no(`${refused.reason}.`, instead(refused.code))
      return { done: true, told: `${run.record(0).at(-1)!.text}.`, variables: variablesOf(run, all, read, from) }
    },
    carries: read => ({ [read.engine]: { run: { from, trains: saidBy(trains), run: saved(now.run, trains) } as unknown as Data } }),
  }
})
