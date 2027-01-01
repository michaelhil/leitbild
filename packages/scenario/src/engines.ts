// The session calls the engines (32 to 39): it starts them, lets them compute as the time runs, and writes what they give into the copy.

import { namesWrongIn, wrongIn } from './check.ts'
import { type InCopy, type Runs, dropFrom, putIn, within } from './copy.ts'
import { type Data, type Named, asHeld, firstOf, inOneText, once, same, saidOf, tidy } from './data.ts'
import { type Computed, type Later as Soon, type Read, type ReadComponent, type Refusal, isRefusal } from './engine.ts'
import { type Definition, type Refused, inList } from './form.ts'
import type { PartOfFile } from './given.ts'
import { grow, variableFaults } from './grow.ts'
import { type Inside, letsOthers, waitsItsTurn } from './inside.ts'
import { no, sizeOf } from './limits.ts'
import { cutLogs, holdLine, lastLine, linesForEngine, next } from './lines.ts'
import { inScenario, isIn, isPart, lastPart, scenarioOf } from './names.ts'
import { nearIn, variablesOf } from './near.ts'
import { type HeldProgram, holdProgram } from './program.ts'
import { fullNames, hasTaken, rightsOf } from './rights.ts'
import { type SortOf, sortOf } from './spec.ts'
import { whereOf } from './where.ts'

export const byName = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** Parameters with full names, once for as long as they are the same: an engine may compare them. */
const inFull = new WeakMap<Named<Data>, Named<Data>>()
const parametersOf = ({ name, definition, parameters }: InCopy): Named<Data> => {
  const found = inFull.get(parameters) ?? fullNames(definition.parameters, parameters, scenarioOf(name) ?? '/')
  inFull.set(parameters, found)
  return found
}
/** The sorts of the variables of a definition, once for all of its components. */
const sortsOf = once((definition: Definition): Named<SortOf> => Object.fromEntries(Object.entries(definition.variables ?? {})
  .flatMap(([name, spec]) => (spec.for === undefined ? [[name, sortOf(spec) ?? 'data']] : []))))
/** What an engine may read (29): itself, the scenario it is in, what is connected to it and to what it moves, what a role it has taken sees. */
export const readFor = (on: Inside, engine: string, program = on.copy.get(engine)?.runs?.program): Read => {
  const { copy } = on, near = nearIn(copy), around = scenarioOf(engine) ?? '/', own = copy.get(engine)!, moves = near.moves.get(engine) ?? []
  const roles = near.roles.filter(name => hasTaken(`engine ${engine}`, copy.get(name))), rights = roles.map(name => rightsOf(copy.get(name)))
  let connected: Set<string> | undefined
  const mayRead = (name: string): boolean => name === engine || isIn(name, around) || rights.some(role => role.sees(name))
    || (connected ??= new Set([engine, ...moves].flatMap(moved => near.connected.get(moved) ?? []))).has(name)
  const read = new Map<string, ReadComponent>()
  return {
    engine, moves, roles, computedTo: own.engine!['computed to'], files: own.engine!.files.map(one => one.file),
    ...(on.says.date === undefined ? {} : { date: on.says.date }), ...(program === undefined ? {} : { program: program.start }),
    component: name => {
      const found = read.get(name), here = found ?? !mayRead(name) ? undefined : copy.get(name)
      if (here === undefined) return found
      const { definition } = here
      const one = tidy<ReadComponent>({
        of: here.of, ofs: here.ofs, variables: variablesOf(copy, here, name === engine || near.movedBy.get(name) === engine), sorts: sortsOf(definition),
        connected: near.connected.get(name) ?? [], contains: here.contains.map(inner => inScenario(name, inner)),
        properties: Object.fromEntries(Object.entries(definition.properties ?? {}).flatMap(([property, spec]) =>
          (spec.is === undefined ? [] : [[property, spec.is]]))),
        parameters: parametersOf(here), actions: Object.keys(definition.actions ?? {}),
        at: here.at, where: whereOf(copy, name), taken: here.role && here.role['taken by'].length > 0,
      })
      read.set(name, one)
      return one
    },
    file: async (file, from, to) => {
      const { files } = own.engine!, named = files.find(one => one.file === file) ?? files.find(one => inList(one, file) !== undefined)
      if (named === undefined) throw new Error(`its definition names no file "${file}"`)
      if (on.given.files === undefined) throw new Error(`no way was given to read its file "${file}"`)
      const gave = await on.given.files(named, tidy<PartOfFile>({ from, to, listed: inList(named, file) }))
      if (to !== undefined && gave.length !== to - (from ?? 0)) throw new Error(`its file "${file}" was not given from ${from ?? 0} to ${to}`)
      return gave
    },
    get written() { return linesForEngine(on, engine) },
    get requested() {
      const runs = copy.get(engine)?.runs
      if (runs !== undefined) runs.reads = true
      return on.heard.filter(one => one.n > (runs?.told ?? on.count) && one.carriedBy !== engine && mayRead(one.component))
        .map(({ n: _n, carriedBy: _by, refused, ...request }) => (refused?.by === `engine ${engine}` ? { ...request, why: refused.why } : request))
    },
  }
}

/** Why an engine stands that was not done in time: which limit it is, and its number. */
export const notInTime = (most: number, toBegin: boolean): string => `it was not done within ${most} seconds, the most it has here ${toBegin ? 'to begin' : 'for one step'}`

/** Calls an engine's code and waits for it, for so many real seconds at most (37). Code that fails has refused (36), and so has an
 *  engine whose program ended by itself. */
export const call = async <T extends object>(on: Inside, does: () => Soon<T | Refusal>, program?: HeldProgram,
  has: 'an engine has' | 'an engine has to begin' = 'an engine has'): Promise<T | Refusal> => {
  const orOver = (gave?: T | Refusal): T | Refusal | undefined => { const why = program?.over(); return why === undefined ? gave : { done: false, why } }
  const failed = (failure: unknown): Refusal => {
    const words = failure instanceof Error ? failure.message : String(failure)
    if (program !== undefined && words === program.notStarted()) return { done: false, why: words }
    program?.tells(`its code failed: ${words}`)
    return { done: false, why: program === undefined ? `its code failed: ${words}` : 'its code failed, and whoever runs the server is told why' }
  }
  const runs = (async () => orOver() ?? does())().catch(failed).then(gave => orOver(gave)!)
  const port = on.given['real time']
  if (port === undefined) return runs
  return new Promise(tell => {
    const most = port[has], stop = port.after(most, () => tell({ done: false,
      why: program?.isWaitedFor() ? `Its program did not answer within ${most} seconds, the most it has here.` : notInTime(most, has === 'an engine has to begin') }))
    void runs.then(gave => { stop(); tell(gave) })
  })
}
export const end = async (on: Inside, all: Iterable<Runs>): Promise<void> => {
  for (const { engine, program } of all) {
    await letsOthers(on)
    await call(on, async () => { await engine.end?.(); return {} }, program)
    await program?.end()
  }
}

/** Room for the programs of the engines that are to start: why there is none, or what is called once they have. */
export const roomFor = async (on: Inside, names: readonly string[]): Promise<Refused | (() => void)> => {
  const many = names.filter(name => on.copy.get(name)!.engine!.program !== undefined).length
  return (many > 0 ? await on.given['room for programs']?.(many) : undefined) ?? (() => {})
}
/** Starts an engine on what its definition and the scenario say (40). One whose code the server has not got, or that refuses, stands. */
export const startEngine = async (on: Inside, name: string): Promise<void> => {
  const says = on.copy.get(name)!.engine!.code, code = says === undefined ? undefined : saidOf(on.given.code, says)
  const none: Refusal = { done: false, why: says === undefined ? 'its definition names no code' : `the server has not got its code "${says}"` }
  if (code?.loads !== undefined) {
    const read = await call(on, async () => ({ did: await code.loads!() }), undefined, 'an engine has to begin')
    if (!isRefusal(read) && read.did) await waitsItsTurn(on)
  }
  const named = on.copy.get(name)!.engine!.program, program = named && holdProgram(named, on.given)
  const started = code === undefined ? none : await call(on, () => code(readFor(on, name, program)), program, program === undefined ? 'an engine has to begin' : 'an engine has'), here = on.copy.get(name)!
  if (isRefusal(started)) await program?.end()
  if (isRefusal(started)) return letStand(on, name, started.why, on.time, here.engine!.left)
  on.copy.put({ ...here, runs: { engine: started, ...(program && { program }), told: on.count, reads: false } })
}
/** An engine stands from now on (37), if it is there. */
export const letStand = (on: Inside, name: string, why: string, time = on.time, kept?: true): void => {
  const here = on.copy.get(name)
  if (here?.engine !== undefined) on.copy.put({ ...here, engine: { ...here.engine, stands: { time, why, ...(kept && { kept }) } } })
}

/** What an engine gives, and what it writes into its lines, is held to the sort and to `one of`, and not to limits. */
const notOfSort = ({ name, definition: { variables } }: InCopy, variable: string, x: Data, does: 'gave' | 'writes', program?: HeldProgram): string | undefined => {
  const faults = variableFaults(variables, variable, x, true) ?? [], words = `what it ${does} of ${name} does not fit: `
  if (faults.length === 0) return undefined
  const not = saidOf(variables, variable) === undefined ? `at: ${firstOf(faults, fault => fault.why)}` : inOneText(faults.slice(0, 1))
  program?.tells(words + not)
  return words + (program === undefined ? not : `"${variable}" is not of the sort its definition says, or is none of its "one of"`)
}

/** Writes what an engine gave into the copy: variables of itself and of the components it moves (27), and components it takes in and
 *  out of itself (28). Or says why it cannot be. Lines, later refusals and requests wait until everything is settled. */
export const give = async (on: Inside, engine: string, gave: Computed): Promise<string | undefined> => {
  const { copy } = on, near = nearIn(copy), time = copy.get(engine)!.engine!['computed to'], program = copy.get(engine)!.runs?.program
  for (const [name, variables] of Object.entries(gave.variables ?? {})) {
    const here = copy.get(name)
    if (here === undefined || (name !== engine && near.movedBy.get(name) !== engine)) return `it gave variables of ${name}, which it does not move`
    let now: { [name: string]: Data } | undefined
    for (const [variable, x] of Object.entries(asHeld(variables) as Named<Data>)) {
      if (variable !== 'at' && saidOf(here.definition.variables, variable) === undefined)
        return `it gave "${variable}" of ${name}, and the definition ${here.of} has no such variable`
      const not = notOfSort(here, variable, x, 'gave', program)
      if (not !== undefined) return not
      if (!same(x, here.variables[variable])) (now ??= { ...here.variables })[variable] = x
    }
    if (now !== undefined) copy.put({ ...here, variables: now })
  }
  const out = gave.takesOut ?? [], roots: string[] = [], fresh: InCopy[] = []
  for (const name of out) {
    if (near.movedBy.get(name) !== engine || !isIn(name, engine)) return `it takes ${name} out, which it does not move in itself`
    const taken = within(copy, name).find(here => here.role?.['taken by'].length)
    if (taken !== undefined) return `it takes ${name} out, and the role ${taken.name} is taken`
  }
  if (out.length > 0) dropFrom(copy, ...out)
  for (const [name, use] of Object.entries(gave.takesIn ?? {})) {
    const full = inScenario(engine, name), around = scenarioOf(full)!
    if (!name.split('/').every(isPart) || use.of === undefined || copy.has(full))
      return `it takes in "${name}": that is no name, or it is there already, or no "of" is said`
    // Into itself, or into what it moves in itself.
    if (around !== engine && (near.movedBy.get(around) !== engine || !copy.has(around))) return `it takes in "${name}" where nothing is that it moves`
    const grown = await grow({ reader: on.reader, who: { agent: `engine ${engine}` }, time: on.time, limits: on.limits,
      already: copy.size + fresh.length }, full, use), wrong = grown.refused[0]
    if (wrong !== undefined) return `it takes in "${name}": ${wrong.component}: ${wrong.why}`
    roots.push(full), fresh.push(...grown.here)
  }
  // What is near is worked out once, with everything that one answer takes in.
  if (roots.length > 0) {
    putIn(copy, fresh, roots)
    const names = fresh.map(here => here.name), wrong = [...wrongIn(copy, names), ...namesWrongIn(copy, names)][0], not = roots.find(name => nearIn(copy).movedBy.get(name) !== engine)
    if (wrong !== undefined) return `what it takes in does not fit: ${wrong.component}: ${wrong.why}`
    if (not !== undefined) return `it takes in "${lastPart(not)}", which it does not move`
    for (const { name, engine } of fresh) if (engine !== undefined) { await letsOthers(on); await startEngine(on, name) }
  }
  for (const [name, variables] of Object.entries(gave.writes ?? {})) {
    const here = copy.get(name), not = here && Object.keys(variables).find(variable => variable !== 'at'
      && saidOf(here.definition.variables, variable) === undefined)
    if (here === undefined || not !== undefined) return `it writes "${not ?? ''}" of ${name}, which is not there`
    for (const [variable, x] of Object.entries(asHeld(variables) as Named<Data>)) { const not = notOfSort(here, variable, x, 'writes', program); if (not !== undefined) return not }
  }
  on.later.push({ engine, time, gave })
  return undefined
}
/** What waited until everything was settled: the session makes and numbers the lines of the logs (65), and writes later refusals (100). */
export const carryLater = (on: Inside): void => {
  for (const { engine, time, gave: { writes = {}, cuts, refuses = [], requests = [] } } of on.later.splice(0)) {
    const all = Object.entries(asHeld(writes) as Named<Named<Data>>), stamp = on.given.stamps === undefined ? {} : { 'written at': on.given.stamps.now() }
    if (all.length > 0) on.logs.add(engine, all.map(([component, variables]) => ({ n: next(on), time, component, variables, ...stamp })))
    if (cuts !== undefined) on.logs.cut(engine, cuts)
    for (const { component, action, with: sent, from, why, instead } of refuses) {
      const line = lastLine(on.lines, one => (one.through ?? one.component) === component && one.from === from && one.answer?.done === true
        // It is of this request, as the engine was told it.
        && (one.answer.time ?? 0) > one.time && one.tried === undefined && on.carriedOut.some(did => did.n === one.n && did.action === action && same(did.with, sent)))
      if (line === undefined) continue
      // It is refused once; a session that is set back to before that may refuse it again (76).
      on.carriedOut = on.carriedOut.filter(one => one.n !== line.n)
      holdLine(on, { n: next(on), time: on.time, component: line.component, action: line.action!, refuses: line.n, ...stamp,
        answer: no('engine', why, instead ?? 'Look at the component: asking again helps only when that has changed.') })
    }
    on.waiting.push(...requests.map(request => [engine, request] as const))
  }
  cutLogs(on)
}

export const computeOnce = (on: Inside, name: string, to: number): Promise<Computed | Refusal> => {
  const { engine, program } = on.copy.get(name)!.runs!
  return call(on, () => engine.compute(to, readFor(on, name)), program)
}
/** These compute, each on what is so now, and none waits for another. Between two the session lets others go on where it has to. */
export const computeAll = async (on: Inside, names: readonly string[], to: (name: string) => number): Promise<readonly (Computed | Refusal)[]> => {
  const all: Promise<Computed | Refusal>[] = []
  for (const name of names) { await letsOthers(on); all.push(computeOnce(on, name, to(name))) }
  return Promise.all(all)
}
export const running = (on: Inside, name: string): Runs | undefined => { const here = on.copy.get(name); return here?.engine?.stands === undefined
  ? here?.runs : undefined }
/** Every engine that does not stand computes up to `to`, each on the variables as they were before (34). What they gave is written in
 *  the order of their names (61). An engine that refuses or fails stands, and everything else goes on (37).
 *  `once more`: only an engine that reads what was requested and has not read all of it (35). `among`: and none but these. */
export const round = async (on: Inside, to: number, which: 'all' | 'once more' | 'started' = 'all', among?: ReadonlySet<string>): Promise<void> => {
  const { copy } = on, was = on.time, upTo = on.count
  const names = nearIn(copy).engines.filter(name => {
    const runs = running(on, name)
    if (runs === undefined || among?.has(name) === false || (which === 'started' && copy.get(name)!.engine!.left)) return false
    return which !== 'once more' || (runs.reads && runs.told < on.count && readFor(on, name).requested.length > 0)
  })
  on.isComputing = true, on.looks?.()
  const all = await computeAll(on, names, () => to)
  on.isComputing = false, on.time = to
  for (const [i, name] of names.entries()) {
    await letsOthers(on)
    if (copy.get(name)?.runs === undefined) continue
    const journal = copy.begin(), waits = on.later.length, gave = all[i]!, why = isRefusal(gave) ? gave.why : await give(on, name, gave)
    copy.get(name)!.runs!.told = upTo
    if (why !== undefined) {
      const fresh = started(on, journal.before)
      journal.back(), on.later.length = waits
      await end(on, fresh)
      await copy.get(name)?.runs?.program?.end()
      letStand(on, name, why, was)
      continue
    }
    journal.stay()
    await end(on, gone(on, journal.before))
    const here = copy.get(name)!
    if (here.engine!['computed to'] !== to) copy.put({ ...here, engine: { ...here.engine!, 'computed to': to } })
  }
  carryLater(on)
  forget(on)
}
/** What every engine has read is not held any longer (30). */
const forget = (on: Inside): void => {
  if (on.heard.length === 0) return
  const least = Math.min(Infinity, ...nearIn(on.copy).engines.flatMap(name => running(on, name)?.told ?? []))
  on.heard = on.heard.filter(one => one.n > least)
}
type Before = ReadonlyMap<string, InCopy | undefined>
/** The engines that run now and did not before, and those that ran before and do not now. */
export const started = (on: Inside, before: Before): Runs[] =>
  [...before].flatMap(([name, was]) => { const runs = on.copy.get(name)?.runs; return runs !== undefined && runs !== was?.runs ? [runs] : [] })
export const gone = (on: Inside, before: Before): Runs[] => [...before].flatMap(([name, was]) =>
  (was?.runs !== undefined && was.runs !== on.copy.get(name)?.runs ? [was.runs] : []))

/** An engine that did not give what it carries. */
export type NotGiven = { readonly engine: string; readonly why: string }
/** Before the session keeps or rests, each engine gives all it carries, as variables of its components and of itself (39). */
export const carriesAll = async (on: Inside, names: readonly string[]): Promise<readonly NotGiven[]> => {
  const not: NotGiven[] = []
  for (const engine of names) {
    const runs = running(on, engine)
    if (runs?.engine.carries === undefined) continue
    await letsOthers(on)
    const gave = await call(on, () => runs.engine.carries!(readFor(on, engine)), runs.program), most = on.limits.carried ?? Infinity
    const size = most === Infinity || isRefusal(gave) ? 0 : sizeOf(gave), why = isRefusal(gave) ? gave.why
      : size > most ? `what it carries has ${size} signs, and one engine carries at most ${most}` : await give(on, engine, { variables: gave })
    if (why !== undefined) not.push({ engine, why })
  }
  return not
}
