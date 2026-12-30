// The names of a grid's components, made from the ids of the law's own model files: "generator:nve-hydro-222" is the component
// "generators/nve-hydro-222" of the grid. One rule for the tool that writes the definitions and for the engine that reads them.
import type { GridModelDefinition } from '../../plugins/electric-grid/grid-model.ts'

export const GROUPS = ['buses', 'lines', 'generators', 'loads', 'links', 'neighbours'] as const
export type Group = (typeof GROUPS)[number]
/** What is asked of the whole grid and changes nothing is asked of this component in it: a role may be given that and no line. */
export const STUDIES = 'studies'
/** One bus, line, generating unit, load, link or neighbour: its name in the grid, its id in the law, and the buses it is connected with. */
export type Asset = { readonly name: string; readonly id: string; readonly group: Group; readonly buses: readonly string[]; readonly at?: readonly [number, number] }

/** What comes after the first colon, with every run of other signs as one "-": a name of one part. */
export const nameOf = (id: string): string => id.slice(id.indexOf(':') + 1).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const busName = (id: string): string => `buses/${nameOf(id)}`

/** Every component of a grid's model, in the model's own order. */
export const assetsOf = (model: GridModelDefinition): readonly Asset[] => {
  const one = (group: Group, id: string, buses: readonly string[], at?: readonly [number, number]): Asset => ({ name: `${group}/${nameOf(id)}`, id, group, buses: buses.map(busName), ...(at ? { at } : {}) })
  const all = [
    ...model.buses.map(({ id, location }) => one('buses', id, [], location)),
    ...model.branches.map(({ id, fromBusId, toBusId }) => one('lines', id, [fromBusId, toBusId])),
    ...model.generators.map(({ id, busId, location }) => one('generators', id, [busId], location)),
    ...model.loads.map(({ id, busId, location }) => one('loads', id, [busId], location)),
    ...model.hvdcLinks.map(({ id, fromBusId, toBusId }) => one('links', id, [fromBusId, toBusId])),
    ...model.externalSystems.map(({ id, boundaryBusIds }) => one('neighbours', id, boundaryBusIds)),
  ]
  const names = new Set(all.map(({ name }) => name))
  if (names.size !== all.length) throw new Error('two components of the grid have the same name')
  return all
}

/** The law's words in a sentence it says, as whoever reads it knows them: its ids as the names of components, its orders as actions. */
const ORDERS: readonly (readonly [RegExp, string])[] = [
  [/\breset-(branch-protection|generator-trip|hvdc-trip)\b/g, 'the action reset'], [/\bclear-derate\b/g, 'the action clear derating'], [/\b(start|stop|trip)-generator\b/g, 'the action $1'],
  [/\b(open|close|derate)-branch\b/g, 'the action $1'], [/\b(restore|shed)-load\b/g, 'the action $1'], [/\bdispatch-generator\b/g, 'the action dispatch'],
  [/\bset-generator-availability\b/g, 'the action set availability'], [/\b(deblock|block|trip)-hvdc\b/g, 'the action $1'], [/\bset-hvdc-setpoint\b/g, 'the action order'],
  [/\b(restore|rearm)-lfdd-stage\b/g, 'the action $1 stage'],
]
export const inOurWords = (said: string, nameById: ReadonlyMap<string, string>): string => ORDERS
  .reduce((text, [old, now]) => text.replace(old, now), said)
  .replace(/\b(?:bus|branch|generator|load|hvdc|external):[A-Za-z0-9@._-]*[A-Za-z0-9]/g, id => nameById.get(id) ?? id)
