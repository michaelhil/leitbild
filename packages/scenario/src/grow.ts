// From a use to components in a copy: its definition whole, what the use says differs, and everything it contains in turn (15 to 20).
// Data is checked here, where it enters (6). What only the copy can tell is checked in check.ts.

import { type InCopy, type Wrong, roleWith, takesNot } from './copy.ts'
import { type Data, type Fault, type Named, saidOf, tidy } from './data.ts'
import { namesIn } from './definitions.ts'
import { type Definition, type Limits, type Line, type Use, checkVariableAt } from './form.ts'
import { inScenario, isOfItself } from './names.ts'
import { type Spec, fits, withIs, withoutLimits } from './spec.ts'
import { type Reader, type Who, type Whole, containsOver, laid, useOver } from './whole.ts'

export type Growing = {
  readonly reader: Reader
  /** For whom the definitions must be that the use names. Left out: the session reads what it wrote itself. */
  readonly who?: Who
  /** The time of the session: from here on an engine computes. */
  readonly time: number
  /** The scenario that was requested brings its lines, and no other does (73). */
  readonly brings?: boolean
  /** A session that rested goes on: who has taken a role, and which engine stands, is as it was (78). */
  readonly goesOn?: boolean
  /** What this session kept of itself or of what it took out: the use is laid over it. Limits do not hold it, and it may name what is not for `who`. */
  readonly from?: Definition
  readonly limits?: Limits
  /** How many components the session holds already. */
  readonly already?: number
}
export type Grown = {
  readonly here: readonly InCopy[]; readonly refused: readonly Wrong[]; readonly told: readonly Wrong[]
  /** The lines each log brings. */
  readonly written: ReadonlyMap<string, readonly Line[]>
}

/** What does not fit in data of a variable; undefined where there is no such variable. `byEngine`: a session wrote it down as an engine
 *  computed it, and limits do not hold it. Null is "not set". Any component has the
 *  variable `at`, where an engine has moved it to (12). */
export const variableFaults = (specs: Named<Spec> | undefined, name: string, x: Data, byEngine = false): readonly Fault[] | undefined => {
  const spec = saidOf(specs, name), faults: Fault[] = []
  if (spec === undefined && name !== 'at') return undefined
  if (x === null) return faults
  if (spec === undefined) return checkVariableAt(x).faults ?? faults
  fits(byEngine ? withoutLimits(spec) : spec, x, name, faults)
  return faults
}

/** A definition a session wrote says what is now so as `is` of each: read back as a use of the definition it is of. */
const asUse = (kept: Definition): Use => {
  const isOf = (specs: Named<Spec> | undefined): Named<Data> | undefined =>
    specs && Object.fromEntries(Object.entries(specs).map(([name, spec]) => [name, spec.is ?? null]))
  return tidy<Use>({
    of: kept.of, at: kept.at, parameters: isOf(kept.parameters), variables: isOf(kept.variables), role: kept.role, engine: kept.engine,
    contains: kept.contains,
  })
}

/** One text that says something of a component, and whether a session wrote it. */
type Text = { readonly says: Pick<Use, 'variables' | 'contains'>; readonly kept: boolean }
/** The same texts, of a component inside. */
const inside = (texts: readonly Text[], name: string): Text[] => texts.flatMap(({ says, kept }) => { const use = saidOf(says.contains, name); return use ? [{ says: use, kept }] : [] })

export const grow = async (by: Growing, name: string, use: Use, root?: Whole): Promise<Grown> => {
  const here: (InCopy | undefined)[] = [], refused: Wrong[] = [], told: Wrong[] = [], wholes = new Map<string, Whole | string>()
  const written = new Map<string, readonly Line[]>()
  const refuse = (component: string, why: string, because?: Wrong['because']): void =>
    void refused.push({ component, why, ...(because ? { because } : {}) })
  const whole = async (of: string): Promise<Whole | string> => {
    const found = wholes.get(of) ?? await by.reader.whole(of)
    wholes.set(of, found)
    return found
  }
  /** Parameters or variables as a component starts with them: what the definition says each is, and over it what the use says. */
  const startWith = (component: string, what: 'parameters' | 'variables', specs: Named<Spec> = {}, said: Named<Data> = {}, uses: readonly Text[] = []): Named<Data> => {
    const out = withIs(specs)
    for (const [name, x] of Object.entries(said)) {
      const isVariable = what === 'variables', kept = uses.find(({ says }) => saidOf(says.variables, name) !== undefined)?.kept
      const faults = isVariable || saidOf(specs, name) !== undefined ? variableFaults(specs, name, x, kept) : undefined
      if (faults === undefined) { refuse(component, `it says "${name}" under ${what}, and its definition has no such name`); continue }
      // What an engine computed is held to its sort when it gives it, and not again when a session goes on. Of several texts the first that says it counts.
      if (!isVariable || !by.goesOn || !kept) for (const fault of faults) refuse(component, `${fault.in}: ${fault.why}`)
      if (x === null && what === 'parameters') delete out[name]
      else out[name] = x
    }
    return out
  }
  /** `uses`: what the use was laid together from, the last said first. `texts`: the definitions in whose text this use stands. One that is met again
   *  in its own text contains itself (20). */
  const place = async (name: string, use: Use, uses: readonly Text[], texts: readonly string[], far: number, root?: Whole): Promise<InCopy | undefined> => {
    if (here.length + (by.already ?? 0) >= (by.limits?.components ?? Infinity))
      return void refuse(name, `the session holds at most ${by.limits!.components} components`, 'limit')
    if (far > (by.limits?.['far in'] ?? Infinity)) return void refuse(name, `a component is at most ${by.limits!['far in']} far in another`, 'limit')
    // What the session kept of itself is let go in time: nothing may be of it, and "/" is only set back to it (76).
    if (isOfItself(use.of!)) return void refuse(name, `${use.of} is what a session kept of itself: only "/" of that session is set to it, or what was taken out is taken in again`, 'name')
    // Nor of a session as it rests, whose number goes when it is written again. One that wakes is not placed by it, but by what it was written of.
    if (/^session\/[^/#]+(#\d+)?$/.test(use.of!)) return void refuse(name, `${use.of} is a session as it rests, and nothing is of that: set "/" to a time that it goes back to, or to a scenario`, 'name')
    const said = use.of!, found = root ?? await whole(said)
    if (typeof found === 'string') return void refuse(name, found, 'name')
    const { definition, ofs, all } = found, says = [...uses, ...all.map((one): Text => ({ says: one as Use, kept: one.kept === true }))], own = ofs[0]!, engine = definition.engine, kept = laid(engine, use.engine)
    if (texts.includes(own)) return void refuse(name, `the scenario ${own} contains itself`)
    if (definition.role === undefined && use.role !== undefined)
      refuse(name, `it says "role", and its definition ${own} is no role: a use makes nothing a role`)
    if (engine === undefined && use.engine !== undefined) refuse(name, `it says "engine", and its definition ${own} is no engine`)
    const lines = name === '/' ? undefined : use.written, contains: string[] = [], at = here.push(undefined) - 1
    const role = definition.role && laid(definition.role, use.role)
    if (lines !== undefined && engine === undefined) refuse(name, 'it brings lines, and is no log: a log is a component with an engine')
    else if (lines !== undefined && by.brings !== true) told.push({ component: name,
      why: 'its lines are left out: only the scenario that was requested brings lines' })
    else if (lines !== undefined) written.set(name, lines)
    for (const [inner, innerUse] of Object.entries(containsOver(definition.contains, use.contains))) {
      const full = inScenario(name, inner), outer = saidOf(use.contains, inner)?.of !== undefined
      if (innerUse === null) continue
      if (innerUse.of === undefined) { refuse(full, 'it is a component more than its definition contains, and says no "of"'); continue }
      const put = await place(full, innerUse, inside(says, inner), outer ? texts : [...texts, own], far + 1)
      if (put === undefined) continue
      contains.push(inner)
      const not = takesNot({ name, definition }, put.ofs)
      if (not !== undefined) refuse(full, not)
    }
    const put = tidy<InCopy>({
      name, of: definition.name, definition, ofs, contains, connected: use.connected ?? [], link: use.link ?? undefined,
      at: use.at ?? (name === '/' ? definition.at : undefined), runs: undefined,
      parameters: startWith(name, 'parameters', definition.parameters, use.parameters),
      variables: startWith(name, 'variables', definition.variables, use.variables, uses),
      engine: engine && tidy({
        code: engine.code, moves: engine.moves ?? [], files: engine.files ?? [], program: engine.program,
          'computed to': (by.goesOn ? kept?.['computed to'] : undefined) ?? by.time,
        // One that did not start when the session last went on is tried again: it may only have been late.
        stands: by.goesOn && kept?.stands?.kept !== true ? kept?.stands : undefined, left: kept?.['computed to'] === undefined ? undefined : true as const,
      }),
      role: role && roleWith(role, by.goesOn ? role['taken by'] ?? [] : []),
    })
    here[at] = put
    return put
  }
  const below = by.from && asUse(by.from), said = await by.reader.numbered(useOver(below, use)!), texts = [{ says: use, kept: false }, ...(below ? [{ says: below, kept: true }] : [])]
  // What is not for them is told as if nothing more were wrong: what lies in it is not theirs to read.
  if (by.who && root === undefined) for (const of of namesIn(use)) { const not = isOfItself(of) ? undefined : by.reader.notFor(of, by.who); if (not !== undefined) refuse(name, not, 'name') }
  if (refused.length === 0) await place(name, said, texts, [], name === '/' ? 0 : name.split('/').length - 1, root)
  return { here: here.filter(one => one !== undefined), refused, told, written }
}
