// A log: how variables ran, written down by an engine of its own (65 to 67). It says what is to be written, and from when on what
// it wrote is held; the session makes the lines, numbers them, holds them and cuts them.

import { type Data, type EngineCode, type Named, type Read, type Refusal } from '@leitbild/scenario'

type Last = { time: number; is: Data }
/** A number is written at least this often, in seconds. */
const AT_LEAST = 60
const same = (a: Data, b: Data): boolean => a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b))

/** A log names each variable it writes: a whole component would fill what a session may hold with lines that nobody needs. */
const refusal = (read: Read): Refusal | undefined => {
  const whole = (read.component(read.engine)!.parameters.of as readonly string[]).filter(name => !name.slice(name.lastIndexOf('/') + 1).includes('.'))
  return whole.length === 0 ? undefined
    : { done: false, why: `it writes variables, and "of" names no variable in ${whole.map(name => `"${name}"`).join(', ')}`, instead: 'Name each variable that is needed: the component, a point and the variable.' }
}

export const engine: EngineCode = started => {
  const refused = refusal(started)
  if (refused !== undefined) return refused
  /** What was last written of each variable, and when. Its lines say all of it, so it is found again when the code starts. */
  const last = new Map<string, Map<string, Last>>()
  const lastOf = (component: string): Map<string, Last> => { const has = last.get(component) ?? new Map<string, Last>(); last.set(component, has); return has }
  for (const { time, component, variables } of started.written) for (const [variable, is] of Object.entries(variables ?? {})) lastOf(component).set(variable, { time, is })

  return {
    compute: (to, read: Read) => {
      // With no time passed nothing ran. A line has the time the variables in it are of: they are read as they were before (34).
      const time = read.computedTo
      if (to === time) return refusal(read) ?? {}
      const own = read.component(read.engine)!, every = own.parameters.every as number, back = own.parameters.back as number
      const writes: { [component: string]: Named<Data> } = {}
      for (const name of own.parameters.of as readonly string[]) {
        const dot = name.lastIndexOf('.'), component = name.slice(0, dot), variable = name.slice(dot + 1)
        const is = read.component(component)?.variables[variable]
        if (is === undefined) continue
        const was = lastOf(component), before = was.get(variable), passed = before === undefined ? Infinity : time - before.time
        const differs = before === undefined || !same(is, before.is)
        // What was last written longer ago than `back` is written again, before its line is cut: so the log stays whole (67).
        if (passed < back && (typeof is === 'number' ? !(differs && passed >= every - 1e-9) && passed < AT_LEAST : !differs)) continue
        was.set(variable, { time, is })
        writes[component] = { ...writes[component], [variable]: is }
      }
      const cuts = time - back, whole = read.written.find(line => line.time >= cuts)?.n ?? (read.written.at(-1)?.n ?? -1) + 1
      return { writes, cuts, ...(whole === own.variables['whole from'] ? {} : { variables: { [read.engine]: { 'whole from': whole } } }) }
    },
  }
}
