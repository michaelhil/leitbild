// Writes the definitions of a grid's components again, after a model file of the law was changed:
//   bun apps/world/src/engines/grid/tools/write-assets.ts
// They say where each component is, what it is connected with, and how the way of a line is known. What it carries and what it is called the engine tells.
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { writtenAsText } from '../../../scenarios/tools/written-as-text.ts'
import halden from '../../../plugins/electric-grid/models/halden-four-unit.geometry.json'
import norway from '../../../plugins/electric-grid/models/norway-transmission.geometry.json'
import { type Asset, assetsOf, busName, type Group, GROUPS } from '../names.ts'
import { modelOf } from '../law.ts'
import { ENDS, type RoutesFile, apart, routesIn } from '../routes.ts'

const OUT = join(import.meta.dir, '../definitions/grid')
const OF: Readonly<Record<Group, string>> = { buses: 'grid/bus', lines: 'grid/line', generators: 'grid/generator', loads: 'grid/load', links: 'grid/link', neighbours: 'grid/neighbour' }
const MEANS: Readonly<Record<Group, string>> = {
  buses: 'The buses of the grid: where lines, transformers, generating units and loads come together at one voltage.',
  lines: 'The lines, cables and transformers of the grid, each between two buses, with the breakers that open and close it.',
  generators: 'The generating units of the grid.', loads: 'What the grid serves: homes, businesses and industry, by the bus that serves them.',
  links: 'The direct current links to other countries.', neighbours: 'The grids of other countries, as far as they act on this one.',
}
const FILES = [norway, halden] as unknown as readonly RoutesFile[], mapped = routesIn([FILES[0]!]), designed = routesIn([FILES[1]!])
/** A bus abroad lies where the law's model leaves the country, in the sea or on the border. It is shown at the station that the route of its first link reaches. */
const stations = new Map(FILES.flatMap(({ boundaryBuses }) => boundaryBuses.map(({ id, location }) => [busName(id), location as unknown as readonly [number, number]] as const)))
const placeOf = (at: readonly [number, number]) => ({ lon: +at[0].toFixed(6), lat: +at[1].toFixed(6) })
/** How the way of a line is known, in the words its card says. Nothing where it is not: its definition says that. */
const routeOf = ({ name, id, group, buses }: Asset, places: ReadonlyMap<string, readonly [number, number]>): { readonly route?: string } => {
  if (group !== 'lines' && group !== 'links') return {}
  if (id.endsWith('-equivalent')) return { route: 'none: it stands for lines that are not in the model' }
  if (id.startsWith('branch:transformer')) return { route: 'none: it stands in one place' }
  if (designed.has(name)) return { route: 'not a mapped line: laid along the corridors that are there' }
  const ends = mapped.get(name)?.at(-1)
  return ends === undefined ? {} : { route: apart(ends, placeOf(places.get(buses[1]!)!)) > ENDS ? 'as mapped to within 50 m, and straight where the map of it ends' : 'as mapped, to within 50 m' }
}
const useOf = (asset: Asset, places: ReadonlyMap<string, readonly [number, number]>) => {
  const { name, group, buses } = asset, at = places.get(name), said = routeOf(asset, places)
  return { of: OF[group], ...(at ? { at: placeOf(at) } : {}), ...(said.route === undefined ? {} : { parameters: said }), ...(buses.length > 0 ? { connected: buses.map(bus => `../${bus}`) } : {}) }
}
const groupOf = (grid: string, group: Group, assets: readonly Asset[], places: ReadonlyMap<string, readonly [number, number]>, base?: string) => ({
  form: 'definition/1', name: `grid/${grid}/${group}`, means: MEANS[group], ...(base ? { of: base } : {}),
  contains: Object.fromEntries(assets.filter(one => one.group === group).map(one => [one.name.slice(group.length + 1), useOf(one, places)])),
})
/** Every file, by its name under definitions/grid: Norway's groups, and Halden's where Halden adds something. */
export const filesOfAssets = (): ReadonlyMap<string, string> => {
  const inNorway = assetsOf(modelOf('norway.transmission')), there = new Set(inNorway.map(({ name }) => name)), all = assetsOf(modelOf('halden.four-unit')), added = all.filter(({ name }) => !there.has(name))
  const places = new Map([...inNorway, ...all].flatMap(({ name, at }) => { const its = stations.get(name) ?? at; return its === undefined ? [] : [[name, its] as const] }))
  return new Map([
    ...GROUPS.map(group => groupOf('norway', group, inNorway, places)),
    ...GROUPS.filter(group => added.some(one => one.group === group)).map(group => groupOf('halden', group, added, places, `grid/norway/${group}`)),
  ].map(one => [`${one.name.slice('grid/'.length)}.json`, `${writtenAsText(one)}\n`]))
}

if (import.meta.main) for (const [file, text] of filesOfAssets()) {
  await mkdir(join(OUT, file, '..'), { recursive: true })
  await Bun.write(join(OUT, file), text)
  console.log(`${file}: ${Math.round(text.length / 1000)} kB`)
}
