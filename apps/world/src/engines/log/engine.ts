// A log: how variables ran, written down by an engine of its own (65 to 67). It says what is to be written, and from when on what
// it wrote is held; the session makes the lines, numbers them, holds them and cuts them.

import { type Data, type EngineCode, type Named, type Read } from '@leitbild/scenario'

type Last = { time: number; is: Data }
/** A number is written at least this often, in seconds. */
const AT_LEAST = 60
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
      if (to === time) return {}
      const own = read.component(read.engine)!, every = own.parameters.every as number, back = own.parameters.back as number
      const writes: { [component: string]: Named<Data> } = {}
      /** Writes what is to be written of one component, and of what is in it; or of one variable. */
      const write = (name: string, only?: string): void => {
        const here = name === read.engine ? undefined : read.component(name)
        if (here === undefined) return
        const was = lastOf(name)
        let out: { [variable: string]: Data } | undefined
        for (const variable in here.variables) {
          if (only !== undefined && variable !== only) continue
          const is = here.variables[variable]!, before = was.get(variable), passed = before === undefined ? Infinity : time - before.time
          const differs = before === undefined || !same(is, before.is)
          // MODEL: 67 writes a text only when it changes, and 65 cuts the oldest lines: a text that stood longer than `back` would be
          // in no line, and the log not whole. So whatever was last written longer ago than `back` is written again.
          if (passed < back && (typeof is === 'number' ? !(differs && passed >= every - 1e-9) && passed < AT_LEAST : !differs)) continue
          was.set(variable, { time, is });
          (out ??= { ...writes[name] })[variable] = is
        }
        if (out !== undefined) writes[name] = out
        if (only === undefined) for (const inner of here.contains) write(inner)
      }
      for (const name of own.parameters.of as readonly string[]) {
        const dot = name.lastIndexOf('.')
        if (dot < 0) write(name)
        else write(name.slice(0, dot), name.slice(dot + 1))
      }
      const cuts = time - back, whole = read.written.find(line => line.time >= cuts)?.n ?? (read.written.at(-1)?.n ?? -1) + 1
      return { writes, cuts, ...(whole === own.variables['whole from'] ? {} : { variables: { [read.engine]: { 'whole from': whole } } }) }
    },
  }
}
