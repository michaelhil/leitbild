// What is worked out from a copy: which engine moves each component (24 to 26), what is connected with what (13), and where a link
// leads (14). It is worked out once, and again when a component came, went or leads elsewhere.

import type { Copy, InCopy, Wrong } from './copy.ts'
import { type Data, type Named, saidOf } from './data.ts'
import type { Definition } from './form.ts'
import { fullName, inScenario, plainName, scenarioOf } from './names.ts'

export type Near = {
  readonly movedBy: ReadonlyMap<string, string>
  /** By the full name of an engine: the components it moves. */
  readonly moves: ReadonlyMap<string, readonly string[]>
  readonly connected: ReadonlyMap<string, readonly string[]>
  /** The full names of the engines, in the order in which they are written and requested (61). */
  readonly engines: readonly string[]
  readonly roles: readonly string[]
  readonly linked: readonly string[]
  /** Components to which two engines are equally near (25). */
  readonly twice: readonly Wrong[]
}

/** The full name that a name means where a component says it. */
export const from = (here: Pick<InCopy, 'name'>, name: string): string | undefined => fullName(scenarioOf(here.name) ?? '/', name)
export const moves = (engine: InCopy, here: InCopy): boolean => engine.engine!.moves.some(moved => here.ofs.includes(plainName(moved)))

const made = new WeakMap<Copy, { readonly shape: number; readonly near: Near }>()
export const nearIn = (copy: Copy): Near => {
  const found = made.get(copy)
  if (found?.shape === copy.shape) return found.near
  const near = workOut(copy)
  made.set(copy, { shape: copy.shape, near })
  return near
}
const workOut = (copy: Copy): Near => {
  const movedBy = new Map<string, string>(), moved = new Map<string, string[]>(), connected = new Map<string, string[]>()
  const enginesIn = new Map<string, InCopy[]>(), engines: string[] = [], roles: string[] = [], linked: string[] = [], twice: Wrong[] = []
  const connect = (a: string, b: string): void => { const all = connected.get(a) ?? []; if (!all.includes(b)) connected.set(a, [...all, b]) }
  for (const here of copy.all()) {
    if (here.engine !== undefined) {
      const around = scenarioOf(here.name) ?? ''
      engines.push(here.name), moved.set(here.name, [])
      enginesIn.set(around, [...enginesIn.get(around) ?? [], here])
    }
    if (here.role !== undefined) roles.push(here.name)
    if (here.link !== undefined) linked.push(here.name)
    // Said at either of the two, it holds for both.
    for (const written of here.connected)
      { const there = from(here, written); if (there !== undefined) connect(here.name, there), connect(there, here.name) }
  }
  for (const here of copy.all()) {
    if (here.engine !== undefined || here.role !== undefined || here.link !== undefined) continue
    for (let around = scenarioOf(here.name); around !== undefined; around = scenarioOf(around)) {
      const scenario = copy.get(around)
      const nearest = scenario?.engine && moves(scenario, here) ? [scenario] : (enginesIn.get(around) ?? []).filter(engine => moves(engine, here))
      if (nearest.length > 1) twice.push({ component: here.name,
        why: `two engines are equally near to it, and both move it: ${nearest.map(engine => engine.name).sort().join(' and ')}` })
      if (nearest[0] === undefined) continue
      movedBy.set(here.name, nearest[0].name)
      moved.get(nearest[0].name)!.push(here.name)
      break
    }
  }
  return { movedBy, moves: moved, connected, engines: engines.sort(), roles, linked, twice }
}
/** The full names of what is directly in a component. */
export const directlyIn = (here: InCopy): string[] => here.contains.map(name => inScenario(here.name, name))

/** The component one link leads to, and undefined where none is there. */
export const linkedTo = (copy: Copy, here: InCopy): InCopy | undefined => copy.get((here.link && from(here, here.link.to)) ?? '')
/** The name there of a variable or an action of a linked component. With no `as`, the same names pass. */
const passed = (here: InCopy, there: InCopy, list: 'variables' | 'actions', name: string): string | undefined => {
  const other = here.link!.as === undefined ? name : saidOf(here.link!.as, name)
  return other !== undefined && saidOf(there.definition[list] as Named<unknown> | undefined, other) !== undefined ? other : undefined
}
/** Where a variable or an action of a component leads through its links, to the end: its own, where it is not linked. */
export const through = (copy: Copy, here: InCopy, list: 'variables' | 'actions', name: string): { readonly at: InCopy;
readonly name: string } | undefined => {
  let at = here, called = name
  for (let hops = 0; at.link !== undefined; hops += 1) {
    const there = linkedTo(copy, at), next = there && passed(at, there, list, called)
    if (there === undefined || next === undefined || hops > 64) return undefined
    at = there, called = next
  }
  return { at, name: called }
}
const own = new WeakMap<Definition, readonly string[]>()
/** The variables that a definition says are for the engine alone (39). */
export const forEngine = (definition: Definition): readonly string[] => {
  const found = own.get(definition)
    ?? Object.entries(definition.variables ?? {}).flatMap(([name, spec]) => (spec.for === undefined ? [] : [name]))
  own.set(definition, found)
  return found
}
/** The variables a component shows: a linked one shows those of the other as its own (14). `toEngine`: to the engine that moves it. */
export const variablesOf = (copy: Copy, here: InCopy, toEngine = false): Named<Data> => {
  const hidden = toEngine ? [] : forEngine(here.definition)
  if (here.link === undefined && hidden.length === 0) return here.variables
  const out: { [name: string]: Data } = { ...here.variables }
  for (const name of hidden) delete out[name]
  if (here.link === undefined) return out
  for (const name of Object.keys(here.definition.variables ?? {})) {
    const end = through(copy, here, 'variables', name)
    if (end === undefined) continue
    const now = forEngine(end.at.definition).includes(end.name) ? undefined : saidOf(end.at.variables, end.name)
    if (now === undefined) delete out[name]
    else out[name] = now
  }
  return out
}
