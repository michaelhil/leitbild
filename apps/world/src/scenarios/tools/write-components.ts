// Writes the definitions of the shared components again, after packages/components was changed:
//   bun apps/world/src/scenarios/tools/write-components.ts [file with the tables of the machines]
// The file is one that gives SIMULATIONS, each by the component it is of. What the rule cannot say is printed.

import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { checkDefinition } from '@leitbild/scenario'
import { COMMON, read } from '@shared/components'
import { definitionsOf, type Machine } from './component-rule.ts'
import { unitFaults } from './units.ts'
import { writtenAsText } from './written-as-text.ts'

const OUT = join(import.meta.dir, '../definitions')
/** The first paragraph written at the top of a component's file. */
export const described = async (ids: Iterable<string>): Promise<Map<string, string>> => new Map((await Promise.all([...ids].map(async (id): Promise<[string, string]> => {
  const lines = (await Bun.file(join(COMMON, id, 'component.toml')).text()).split(/\r?\n/), end = lines.findIndex(line => !/^#\s*\S/.test(line))
  return [id, lines.slice(0, end).map(line => line.replace(/^#\s*/, '')).join(' ').trim()]
}))).filter(([, text]) => text !== ''))

const machinesIn = async (file: string): Promise<Map<string, Machine>> => {
  const { SIMULATIONS } = await import(resolve(file)) as { SIMULATIONS: Record<string, { load(): Promise<{ simulation: Machine }> }> }
  return new Map(await Promise.all(Object.entries(SIMULATIONS).map(async ([id, { load }]): Promise<[string, Machine]> => [id, (await load()).simulation])))
}

if (import.meta.main) {
  const library = read([COMMON]), tables = process.argv[2]
  const { definitions, notSaid } = definitionsOf({ library, described: await described(library.comps.keys()), ...(tables === undefined ? {} : { machines: await machinesIn(tables) }) })
  const faults = definitions.flatMap(one => [...checkDefinition(one).faults ?? [], ...unitFaults(library.words.units, one)].map(fault => `${one.name}: ${fault.in}: ${fault.why}`))
  if (faults.length > 0) { console.error(faults.join('\n')); process.exit(1) }
  await rm(OUT, { recursive: true, force: true })
  let size = 0
  for (const one of definitions) {
    const file = join(OUT, `${one.name}.json`), text = `${writtenAsText(one)}\n`
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, text)
    size += text.length
  }
  console.log(notSaid.join('\n'))
  console.log(`${library.comps.size} components, ${definitions.length} definitions, ${Math.round(size / 1000)} kB, ${notSaid.length} not said`)
}
