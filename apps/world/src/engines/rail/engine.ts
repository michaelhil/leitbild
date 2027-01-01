// The railway: the engine that runs the trains of a line by its signals. The law is the railway's own (the folder laws), stepped ten
// times a second; this file reads what the line and its trains are, tells the law whether the desk and the cabs are taken, and gives
// what it says as variables. The run is large, so it is held here while the session runs and given when the session keeps or rests (39).
import { type Data, type Engine, type EngineCode, type Read, type Refusal, type Variables, isRefusal } from '@leitbild/scenario'
import { norway } from './laws/engine/country.ts'
import type { Network } from './laws/engine/network.ts'
import { STEP_MS } from './laws/engine/railway.ts'
import { builtOn } from './built.ts'
import { carriedOut, no } from './orders.ts'
import { createRun, DISPATCHER, type Run, type RunState } from './run.ts'
import { variablesOf } from './told.ts'
import { cabsIn, desksOf, isTaken, lineOf, lineSaid, type Train, trainsOf } from './trains.ts'

/** How far a run that goes on may lie behind the session, in seconds: a run that is started again beside a session that went on catches up. */
const CATCHES_UP = 1_800
/** What the engine leaves when it is kept: when its run began, what each train said then, and the run. */
type Left = { readonly from: number; readonly trains: { readonly [name: string]: string }; readonly run: RunState }
const saidBy = (trains: readonly Train[]): Left['trains'] => Object.fromEntries(trains.map(train => [train.name, train.said]))
const alike = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const refused = (fault: unknown): Refusal => no((fault as Error).message, (fault as { readonly instead?: string }).instead ?? 'Mend what it names, and take the line in anew.')
const orRefuse = <T extends object>(does: () => T): T | Refusal => { try { return does() } catch (fault) { return refused(fault) } }

/** Tells the law which roles are taken now: a train whose cab is left drives itself, and a line whose desk is left sets its own routes. */
const tellRoles = (run: Run, read: Read, trains: readonly Train[]): void => {
  run.taken(DISPATCHER, isTaken(read, desksOf(read)))
  for (const { id, cabs } of trains) run.taken(id, isTaken(read, cabs))
}
/** What the engine takes in when it begins, with the variables it has from then on. */
const takenIn = (net: Network, trains: readonly Train[], variables: Variables, engine: string): ReturnType<typeof builtOn> =>
  Object.fromEntries(Object.entries(builtOn(net, trains)).map(([group, use]) => [group, { ...use, contains:
    Object.fromEntries(Object.entries(use.contains).map(([name, one]) => [name, { ...one, variables: variables[`${engine}/${group}/${name}`]! }])) }]))

export const engine: EngineCode = async started => {
  // A trip is cut from the country's files, and they are read first: all else follows at once.
  const line = await lineOf(started).catch(refused)
  return isRefusal(line) ? line : orRefuse(() => begunOn(started, line))
}
const begunOn = (started: Read, { net, shape, trip }: Awaited<ReturnType<typeof lineOf>>): Engine => {
  const said = lineSaid(started), left = started.component(started.engine)!.variables.run as unknown as Left | null | undefined
  const from = left?.from ?? started.computedTo, trains = trainsOf(started, net, from, trip)
  if (left && !alike(left.trains, saidBy(trains))) throw new Error('its run is of other trains than there are now')
  const behind = left ? started.computedTo - from - left.run.railway.t / 1_000 : 0
  if (behind < -1 || behind > CATCHES_UP) throw new Error('its run is of another time than the session')
  /** A run. A name drawn by chance decides when each train is ready, once and for all. */
  const begun = (goesOn?: RunState): Run => createRun(net, norway, trains, crypto.randomUUID(), goesOn)
  const now = begun(left?.run)
  // Nobody's hand came with what was kept.
  for (const { id } of trains) now.railway.drive(id, { go: 0, brake: 0 }, 'gone')
  let isBuilt = Boolean(left)
  /** The trains with the cabs they have now. */
  const present = (read: Read): readonly Train[] => trains.map(train => ({ ...train, cabs: cabsIn(read, train.name) }))
  /** Why the engine cannot go on with what was changed: the run is of the line and the trains it began with. */
  const changed = (read: Read): Refusal | undefined => {
    const anew = no('A line runs with the trains it began with.', 'Take the line out, and take it in again with the trains as they should be: it then begins anew.')
    const is = orRefuse(() => (lineSaid(read) === said ? trainsOf(read, net, from, trip) : []))
    if (isRefusal(is)) return is
    if (lineSaid(read) !== said || !alike(saidBy(is), saidBy(trains))) return anew
    const all = isBuilt ? Object.entries(builtOn(net, trains)).flatMap(([group, { contains }]) => [group, ...Object.keys(contains).map(one => `${group}/${one}`)]) : []
    const lacks = all.map(name => `${read.engine}/${name}`).find(name => read.component(name) === undefined)
    return lacks === undefined ? undefined : no(`The line is not whole without ${lacks}.`, 'Leave it where it is.')
  }
  return {
    compute: (to, read) => {
      const why = to === read.computedTo ? changed(read) : undefined
      if (why !== undefined) return why
      const all = present(read), until = Math.floor((to - from) * 1_000 / STEP_MS + 1e-6) * STEP_MS
      tellRoles(now, read, all)
      while (now.railway.state.t < until) now.step()
      const variables = variablesOf(now, all, read, from, shape)
      if (isBuilt) return { variables }
      isBuilt = true
      // What is not there yet gets its first variables with being taken in.
      return {
        variables: Object.fromEntries(Object.entries(variables).filter(([name]) => read.component(name) !== undefined)),
        takesIn: takenIn(net, all, variables, read.engine),
      }
    },
    carryOut: (request, read) => {
      // What is only tried is carried out on a run of its own, which is then let go.
      const all = present(read), run = request.tried ? begun(structuredClone(now.save())) : now
      tellRoles(run, read, all)
      const did = carriedOut(request, read, run, all, shape)
      // An action that only tells changes nothing.
      if ('done' in did) return did
      if (did.tells !== undefined) return { done: true, told: `${did.told}.`, tells: did.tells }
      const variables = variablesOf(run, all, read, from, shape), { component } = request
      return { done: true, told: `${did.told}.`, variables: did.more === undefined ? variables : { ...variables, [component]: { ...variables[component], ...did.more } } }
    },
    // As a file holds it.
    carries: read => ({ [read.engine]: { run: JSON.parse(JSON.stringify({ from, trains: saidBy(trains), run: now.save() })) as Data } }),
  }
}
