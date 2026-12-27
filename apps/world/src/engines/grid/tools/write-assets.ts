// Writes the definitions of a grid's components again, after a model file of the law was changed:
//   bun apps/world/src/engines/grid/tools/write-assets.ts
// They say where each component is and what it is connected with. What it carries and what it is called the engine tells.
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { writtenAsText } from '../../../scenarios/tools/written-as-text.ts'
import { type Asset, assetsOf, type Group, GROUPS } from '../names.ts'
import { modelOf } from '../law.ts'

const OUT = join(import.meta.dir, '../definitions/grid')
const OF: Readonly<Record<Group, string>> = { buses: 'grid/bus', lines: 'grid/line', generators: 'grid/generator', loads: 'grid/load', links: 'grid/link', neighbours: 'grid/neighbour' }
const MEANS: Readonly<Record<Group, string>> = {
  buses: 'The buses of the grid: where lines, transformers, generating units and loads come together at one voltage.',
  lines: 'The lines, cables and transformers of the grid, each between two buses, with the breakers that open and close it.',
  generators: 'The generating units of the grid.', loads: 'What the grid serves: homes, businesses and industry, by the bus that serves them.',
  links: 'The direct current links to other countries.', neighbours: 'The grids of other countries, as far as they act on this one.',
}
const useOf = ({ group, buses, at }: Asset) => ({
  of: OF[group], ...(at ? { at: { lon: +at[0].toFixed(6), lat: +at[1].toFixed(6) } } : {}), ...(buses.length > 0 ? { connected: buses.map(bus => `../${bus}`) } : {}),
})
const groupOf = (grid: string, group: Group, assets: readonly Asset[], base?: string) => ({
  form: 'definition/1', name: `grid/${grid}/${group}`, means: MEANS[group], ...(base ? { of: base } : {}),
  contains: Object.fromEntries(assets.filter(one => one.group === group).map(one => [one.name.slice(group.length + 1), useOf(one)])),
})
/** Every file, by its name under definitions/grid: Norway's groups, and Halden's where Halden adds something. */
export const filesOfAssets = (): ReadonlyMap<string, string> => {
  const norway = assetsOf(modelOf('norway.transmission')), there = new Set(norway.map(({ name }) => name)), added = assetsOf(modelOf('halden.four-unit')).filter(({ name }) => !there.has(name))
  return new Map([
    ...GROUPS.map(group => groupOf('norway', group, norway)),
    ...GROUPS.filter(group => added.some(one => one.group === group)).map(group => groupOf('halden', group, added, `grid/norway/${group}`)),
  ].map(one => [`${one.name.slice('grid/'.length)}.json`, `${writtenAsText(one)}\n`]))
}

if (import.meta.main) for (const [file, text] of filesOfAssets()) {
  await mkdir(join(OUT, file, '..'), { recursive: true })
  await Bun.write(join(OUT, file), text)
  console.log(`${file}: ${Math.round(text.length / 1000)} kB`)
}
