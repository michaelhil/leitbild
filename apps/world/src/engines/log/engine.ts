// A log: how variables ran, written down by an engine of its own (65 to 67). It says what is to be written, and from when on what
// it wrote is held; the session makes the lines, numbers them, holds them and cuts them.

import type { Data, EngineCode, Named, Read, ReadComponent, Refusal } from '@leitbild/scenario'

type Last = { time: number; is: Data }
/** A number is written at least this often, in seconds. */
const AT_LEAST = 60
/** So many components and variables one log looks at each time, one that is named twice counted twice. */
export const MOST_LOOKED_AT = 1_000_000
type Looked = { readonly name: string; readonly here: ReadComponent; readonly only?: string }
/** What a log writes of, each component before what is in it: the components, or one variable of one. */
export const lookedAt = (read: Read, of: readonly string[]): { readonly all: readonly Looked[]; readonly many: number } | Refusal => {
  const all: Looked[] = []
  let many = 0
  const look = (name: string, only?: string): boolean => {
    const here = name === read.engine ? undefined : read.component(name)
    if (here === undefined) return true
    many += 1 + Object.keys(here.variables).length
    if (many > MOST_LOOKED_AT) return false
    all.push({ name, here, ...(only !== undefined && { only }) })
    return only !== undefined || here.contains.every(inner => look(inner))
  }
  const within = of.every(name => { const dot = name.lastIndexOf('.'); return dot < 0 ? look(name) : look(name.slice(0, dot), name.slice(dot + 1)) })
  return within ? { all, many }
    : { done: false, why: `what stands under "of" comes to more than ${MOST_LOOKED_AT} components and variables, and one log looks at no more each time`, instead: 'Name fewer, and each of them once.' }
}
const same = (a: Data, b: Data): boolean => a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b))

export const engine: EngineCode = started => {
  /** What was last written of each variable, and when. Its lines say all of it, so it is found again when the code starts. */
  const last = new Map<string, Map<string, Last>>()
  const lastOf = (component: string): Map<string, Last> => { const has = last.get(component) ?? new Map<string, Last>(); last.set(component, has); return has }
  for (const { time, component, variables } of started.written) for (const [variable, is] of Object.entries(variables ?? {})) lastOf(component).set(variable, { time, is })

  return {
    compute: (to, read: Read) => {
      // With no time passed nothing ran. A line has the time the variables in it are of: they are read as they were before (34).
      const time = read.computedTo
      const own = read.component(read.engine)!, looked = lookedAt(read, own.parameters.of as readonly string[])
      if ('done' in looked) return looked
      if (to === time) return {}
      const every = own.parameters.every as number, back = own.parameters.back as number
      const writes: { [component: string]: Named<Data> } = {}
      for (const { name, here, only } of looked.all) {
        const was = lastOf(name)
        let out: { [variable: string]: Data } | undefined
        for (const variable in here.variables) {
          if (only !== undefined && variable !== only) continue
          const is = here.variables[variable]!, before = was.get(variable), passed = before === undefined ? Infinity : time - before.time
          const differs = before === undefined || !same(is, before.is)
          // What was last written longer ago than `back` is written again, before its line is cut: so the log stays whole (67).
          if (passed < back && (typeof is === 'number' ? !(differs && passed >= every - 1e-9) && passed < AT_LEAST : !differs)) continue
          was.set(variable, { time, is });
          (out ??= { ...writes[name] })[variable] = is
        }
        if (out !== undefined) writes[name] = out
      }
      const cuts = time - back, whole = read.written.find(line => line.time >= cuts)?.n ?? (read.written.at(-1)?.n ?? -1) + 1
      return { writes, cuts, ...(whole === own.variables['whole from'] ? {} : { variables: { [read.engine]: { 'whole from': whole } } }) }
    },
  }
}
