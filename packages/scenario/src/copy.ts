// The copy a session runs on (54): every component of the scenario that was requested, under its full name.
// A first, plain body: it reads a definition that is of another (7), what a use says differs (16, 17), checks data where it
// enters (6), and finds for each component the nearest engine that moves it (24 to 26).

import type { Data, Fault, Named } from './data.ts'
import type { Definitions } from './definitions.ts'
import type { AnswerFault, At, Definition, FileForm, LetGo, Line, Link, Stands, Use } from './form.ts'
import { fullName, isIn, scenarioOf } from './names.ts'
import { type Spec, fits } from './spec.ts'

/** A component in the copy. Its definition is whole: with everything of the definitions it is of. */
export type InCopy = {
  readonly name: string; readonly of: string; readonly definition: Definition
  /** The names, with no numbers, of its definition and of every definition that one is of: an engine that moves one moves it (7). */
  readonly ofs: readonly string[]
  readonly at?: At; readonly link?: Link; readonly connected: readonly string[]; readonly contains: string[]
  parameters: { [name: string]: Data }; variables: { [name: string]: Data }
  engine?: { readonly code?: string; readonly moves: readonly string[]; readonly files: readonly FileForm[]; 'computed to'?: number; stands?: Stands }
  role?: {
    readonly for: readonly string[]; readonly sees: readonly string[]; readonly requests: readonly string[]; readonly changes: readonly string[]
    readonly 'when left'?: LetGo; 'taken by': string[]
  }
  movedBy?: string
  /** Of a log: what it wrote. */
  written?: readonly Line[]
}
export type Copy = Map<string, InCopy>

/** Data with names, without the names under which nothing stands. */
export const tidy = <T>(x: { [K in keyof T]: T[K] | undefined }): T => Object.fromEntries(Object.entries(x).filter(([, said]) => said !== undefined)) as T
const laid = <T extends object>(below: T | undefined, above: T | undefined): T | undefined => (below === undefined ? above : above === undefined ? below : { ...below, ...above })
/** What a use says, laid over what was said before: what it names again differs, null is "not there", another `of` is a new copy (16, 17). */
const over = (before: Use | null | undefined, use: Use | null): Use | null =>
  use === null || before === null || before === undefined || (use.of !== undefined && use.of !== before.of) ? use
  : tidy<Use>({ ...before, ...use, parameters: laid(before.parameters, use.parameters), variables: laid(before.variables, use.variables), role: laid(before.role, use.role), contains: containsOver(before.contains, use.contains) })
const containsOver = (before: Named<Use | null> = {}, said: Named<Use | null> = {}): Named<Use | null> =>
  Object.fromEntries([...new Set([...Object.keys(before), ...Object.keys(said)])].map(name => [name, name in said ? over(before[name], said[name]!) : before[name]!]))

const plainName = (name: string): string => name.split('#')[0]!
export const inScenario = (scenario: string, name: string): string => (scenario === '/' ? `/${name}` : `${scenario}/${name}`)

/** Makes the copy of a scenario. `refused`: faults with which it does not start. `told`: faults it starts with, and tells (89). */
export const copyOf = async (definitions: Definitions, scenario: string): Promise<{ readonly copy: Copy; readonly refused: AnswerFault[]; readonly told: AnswerFault[] }> => {
  const copy: Copy = new Map(), refused: AnswerFault[] = [], told: AnswerFault[] = []
  const refuse = (component: string, why: string): void => void refused.push({ component, why })

  /** A definition with everything of the definitions it is of (7), or why there is none. */
  const whole = async (name: string, chain: readonly string[] = []): Promise<{ readonly definition: Definition; readonly ofs: readonly string[] } | string> => {
    const said = await definitions.read(name)
    if (said === undefined) return `there is no definition ${name}`
    const own = plainName(said.name)
    if (chain.includes(own)) return `the definition ${own} is of itself`
    if (said.of === undefined) return { definition: said, ofs: [own] }
    const base = await whole(said.of, [...chain, own])
    if (typeof base === 'string') return base
    const below = base.definition, more = (['variables', 'actions'] as const).flatMap(list => Object.keys(said[list] ?? {}).filter(n => below[list]?.[n] === undefined))
    if (more.length > 0) return `the definition ${own} is of ${plainName(below.name)} and has the same variables and actions: it cannot add ${more.join(', ')}`
    return { ofs: [own, ...base.ofs], definition: tidy<Definition>({
      ...below, ...said, properties: laid(below.properties, said.properties), parameters: laid(below.parameters, said.parameters), variables: laid(below.variables, said.variables),
      actions: laid(below.actions, said.actions), visuals: laid(below.visuals, said.visuals), engine: laid(below.engine, said.engine), role: laid(below.role, said.role), session: laid(below.session, said.session),
      contains: below.contains === undefined && said.contains === undefined ? undefined : containsOver(below.contains, said.contains) }) }
  }
  /** Parameters or variables as a component starts with them: what the definition says each is, and over it what the use says. */
  const startWith = (component: string, what: string, specs: Named<Spec> = {}, said: Named<Data> = {}): { [name: string]: Data } => {
    const out: { [name: string]: Data } = {}
    for (const [name, spec] of Object.entries(specs)) if (spec.is !== undefined) out[name] = spec.is
    for (const [name, x] of Object.entries(said)) {
      const spec = specs[name], faults: Fault[] = []
      if (spec === undefined) refuse(component, `it says "${name}" under ${what}, and its definition has no such name`)
      else if (x === null) delete out[name]
      else { fits(spec, x, name, faults); out[name] = x }
      for (const fault of faults) refuse(component, `${fault.in}: ${fault.why}`)
    }
    return out
  }
  const place = async (name: string, use: Use, around: readonly string[]): Promise<InCopy | undefined> => {
    const found = await whole(use.of!)
    if (typeof found === 'string') return void refuse(name, found)
    const { definition, ofs } = found, role = laid(definition.role, use.role), at = use.at ?? (name === '/' ? definition.at : undefined)
    if (around.includes(ofs[0]!)) return void refuse(name, `the scenario ${ofs[0]} contains itself`)
    if (definition.kept === true) return void refuse(name, `not carried out yet: to start from what was kept, or from a session that rests (${definition.name})`)
    const here: InCopy = {
      name, of: definition.name, definition, ofs, connected: use.connected ?? [], contains: [], ...(at === undefined ? {} : { at }), ...(use.link ? { link: use.link } : {}),
      parameters: startWith(name, 'parameters', definition.parameters, use.parameters), variables: startWith(name, 'variables', definition.variables, use.variables),
      ...(definition.engine === undefined ? {} : { engine: { moves: definition.engine.moves ?? [], files: definition.engine.files ?? [], ...(definition.engine.code === undefined ? {} : { code: definition.engine.code }) } }),
      ...(role === undefined ? {} : { role: { for: role.for ?? [], sees: role.sees ?? [], requests: role.requests ?? [], changes: role.changes ?? [], 'taken by': [], ...(role['when left'] == null ? {} : { 'when left': role['when left'] }) } }),
    }
    copy.set(name, here)
    for (const [inner, innerUse] of Object.entries(containsOver(definition.contains, use.contains))) {
      const full = inScenario(name, inner)
      if (innerUse === null) continue
      if (innerUse.of === undefined) { refuse(full, 'it is a component more than its definition contains, and says no "of"'); continue }
      const put = await place(full, innerUse, [...around, ofs[0]!])
      if (put === undefined) continue
      here.contains.push(full)
      if (definition.takes !== undefined && !definition.takes.some(taken => put.ofs.includes(plainName(taken)))) refuse(full, `${name} takes only ${definition.takes.join(', ')}`)
    }
    return here
  }
  await place('/', { of: scenario }, [])

  for (const here of copy.values()) {
    const scenarioIn = scenarioOf(here.name) ?? '/', there = (name: string): string | undefined => fullName(scenarioIn, name)
    // An engine, a role and a linked component are moved by no engine (26). Of the others, the nearest engine that moves its definition (24).
    const moves = (engine: InCopy): boolean => engine.engine !== undefined && engine.name !== here.name && engine.engine.moves.some(moved => here.ofs.includes(plainName(moved)))
    for (let near = scenarioOf(here.name); near !== undefined && here.movedBy === undefined && !here.engine && !here.role && !here.link; near = scenarioOf(near)) {
      const around = copy.get(near)!, engines = moves(around) ? [around] : around.contains.map(name => copy.get(name)!).filter(moves)
      if (engines.length > 1) refuse(here.name, `two engines are equally near to it, and both move it: ${engines.map(engine => engine.name).join(' and ')}`)
      if (engines[0] !== undefined) here.movedBy = engines[0].name
    }
    if (here.link !== undefined && !copy.has(there(here.link.to) ?? '')) told.push({ component: here.name, why: `its link leads to ${here.link.to}, and no component is there` })
    for (const list of ['sees', 'requests', 'changes'] as const) for (const written of here.role?.[list] ?? []) {
      const place = there(written)
      if (place === undefined || !copy.has(place)) told.push({ component: here.name, why: `"${written}" in its list "${list}" names a place with nothing there` })
      else if (list !== "sees" && !here.role!.sees.some(seen => { const sees = there(seen); return sees !== undefined && isIn(place, sees) })) refuse(here.name, `"${written}" is in its list "${list}" and is not seen from it`)
    }
  }
  return { copy, refused, told }
}
