// Moments in files. A file is JSON and holds exactly what stands under `contains` of `tools/moments`: moments by name, each a use of
// `tools/moment`, its names read as they are there. So a scenario's moments can be moved into a file, and back, as they are written.
// What stands in it the engine tells nobody; what is wrong with it, it says as it starts, and stands.

import { type Data, type Named, type Read, type Use, checkUse, fullName, inOneText, isPart } from '@leitbild/scenario'
import { halfSaid, notSent } from './requesting.ts'

/** `said`: its parameters, with full names in them. `names`: the full names of the components that these name. */
export type InFile = { readonly name: string; readonly use: Use; readonly said: Named<Data>; readonly names: readonly string[] }

const isText = (x: unknown): boolean => typeof x === 'string'
const SAYS: Named<(x: Data) => boolean> = {
  time: x => typeof x === 'number' && x >= 0, label: isText, component: isText, action: isText, say: isText,
  with: x => typeof x === 'object' && x !== null && !Array.isArray(x), show: x => Array.isArray(x) && x.every(isText),
}
const inFile = (name: string, x: unknown, { engine, computedTo, component }: Read): InFile | string => {
  const checked = checkUse(x), use = checked.data
  if (!isPart(name) || name === 'card') return 'that is no name for a moment'
  if (use === undefined) return inOneText(checked.faults)
  if (use.of !== 'tools/moment') return 'it is not of tools/moment'
  const said = use.parameters ?? {}, wrong = Object.entries(said).find(([under, x]) => !Object.hasOwn(SAYS, under) || !SAYS[under]!(x))
  if (wrong !== undefined) return `the definition tools/moment has no parameter "${wrong[0]}" that may be ${JSON.stringify(wrong[1])}`
  const why = said.time === undefined ? 'it says no time'
    : component(engine)!.variables['names found'] !== true && (said.time as number) < computedTo ? `its time is ${said.time}, and it is ${computedTo} now`
    : halfSaid(said) ?? (said.component === undefined && said.say === undefined ? 'nothing happens in it' : undefined)
  if (why !== undefined) return why
  const written = [...(said.component === undefined ? [] : [said.component as string]), ...(said.show ?? []) as readonly string[]], full = written.map(one => fullName(engine, one))
  const none = full.indexOf(undefined)
  if (none >= 0) return `"${written[none]}" is no name of a component`
  const whole: Named<Data> = { ...said, ...(said.component === undefined ? {} : { component: full[0]! }), show: full.slice(said.component === undefined ? 0 : 1) as readonly string[] }
  return notSent(whole, { component }) ?? { name, use, names: full.map(one => one!.split('.')[0]!), said: whole }
}

/** Every moment in the files the definition of the engine names, in the order in which they come: of time, then of name. Or what is wrong. */
export const inFiles = async (read: Read): Promise<readonly InFile[] | string> => {
  const all = new Map<string, InFile>()
  for (const file of read.files) {
    let held: unknown
    const text = new TextDecoder().decode(await read.file(file))
    try { held = JSON.parse(text) } catch { return `its file "${file}" is no JSON` }
    if (typeof held !== 'object' || held === null || Array.isArray(held)) return `its file "${file}" does not hold moments by their names`
    for (const [name, x] of Object.entries(held)) {
      const one = all.has(name) ? 'another has this name' : inFile(name, x, read)
      if (typeof one === 'string') return `the moment "${name}" in its file "${file}" cannot come: ${one}`
      all.set(name, one)
    }
  }
  return [...all.values()].sort((a, b) => (a.said.time as number) - (b.said.time as number) || (a.name < b.name ? -1 : 1))
}
