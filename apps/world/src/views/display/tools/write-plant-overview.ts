// Writes the display that shows a whole unit of the plant, from the plant's own model and with the layout of today's drawings, after either
// was changed:
//   bun apps/world/src/views/display/tools/write-plant-overview.ts
// What today's drawing binds to a value that is worked out outside the plant is bound to the plant's own variable here, or to nothing.
import { join } from 'node:path'
import type { Data, Definition } from '@leitbild/scenario'
import type { TopologyGraph } from '../../../core/observation/topology.ts'
import { kebab, localOf, wordsOf } from '../../../engines/plant/words.ts'
import { flowWithin, overviewOf, topologySection } from '../../../features/displays/compose/topology.ts'
import { declaredObservable } from '../../../plugins/process-plant/observation/declarations.ts'
import { plantTopology, servedPlantTopology } from '../../../plugins/process-plant/observation/topology.ts'
import { compileProcessPlant } from '../../../plugins/process-plant/plant-compiler.ts'
import { createPwrReferencePlantDefinition } from '../../../plugins/process-plant/plant-definitions.ts'
import { writtenAsText } from '../../../scenarios/tools/written-as-text.ts'
import type { Drawn } from '../readings.ts'

const plant = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'unit' })), { graph } = plant
type Id = TopologyGraph['objectId']; type Binding = TopologyGraph['nodes'][number]['bindings'][number]
const unit = 'unit' as Id, words = wordsOf(graph), parts = new Map(graph.components.map(part => [String(part.id), part]))
const pathOf = (ref: string): string => ref.slice(ref.indexOf('#') + 1)
/** The variable of a part that has what the plant computes under this path: `rcp-a.running`. Undefined: no part has it. */
const variableOf = (path: string): string | undefined => {
  const part = parts.get(path.slice(0, path.indexOf('.'))), word = part && words.get(part.kind)?.get(localOf(path))
  return word === undefined ? undefined : `${kebab(String(part!.id))}.${word.name}`
}
const own = new Map(plantTopology(unit, graph, plant.modelDigest).nodes.map(node => [node.id, node.bindings]))
/** What the words of a derived path stand for, by the path of the plant's own that stands in its place. */
const wordsFor = new Map<string, string>()
const boundTo = (node: string, bindings: readonly Binding[]): Binding[] => bindings.flatMap(({ commanded: _command, trace: _trace, ...binding }) => {
  if (binding.while !== undefined && variableOf(pathOf(binding.while)) === undefined) return []
  if (variableOf(pathOf(binding.ref)) !== undefined) return [binding]
  const instead = own.get(node)?.find(one => one.role === binding.role && variableOf(pathOf(one.ref)) !== undefined && !bindings.some(other => other.ref === one.ref))
  if (instead === undefined || binding.role === 'position') return []
  wordsFor.set(instead.ref, binding.ref)
  return [{ ...binding, ref: instead.ref }]
})
const served = servedPlantTopology(unit, plant)
const topology: TopologyGraph = { ...served, nodes: served.nodes.map(node => ({ ...node, bindings: boundTo(node.id, node.bindings) })), edges: served.edges.map(edge => ({ ...edge, bindings: boundTo('', edge.bindings) })) }
const declared = (ref: string) => {
  const one = declaredObservable(unit, plant, null, pathOf(ref)) ?? undefined, said = wordsFor.get(ref), states = said === undefined ? undefined : declaredObservable(unit, plant, null, pathOf(said))?.states
  if (one === undefined || states === undefined) return one
  // The plant's own is true or false: it has the first word for running and the first for not running.
  const word = (active: boolean) => states.find(state => (state.active === true) === active)?.label ?? ''
  return { ...one, states: [{ value: 'true', label: word(true), active: true as const }, { value: 'false', label: word(false) }] }
}

const named = (x: unknown, under = ''): Data => {
  if (Array.isArray(x)) return x.map(one => named(one)) as Data
  if (typeof x !== 'object' || x === null) return under === 'ref' || under === 'while' ? variableOf(pathOf(x as string))! : under === 'element' ? kebab(x as string) : x as Data
  return Object.fromEntries(Object.entries(x).filter(([, one]) => one !== undefined).map(([name, one]) => [name, named(one, name)]))
}
const scoped = overviewOf(topology), drawing = scoped && flowWithin(scoped, declared)
if (!scoped || !drawing) throw new Error('the overview of the plant cannot be drawn')
const section = topologySection('unit', 'plant', scoped, drawing, drawing.layout.height + 1, declared) as unknown as Drawn
export const overview: Definition = {
  form: 'definition/1', name: 'displays/plant-overview', of: 'tools/display',
  means: 'The reactor, the loops, the steam and the feedwater of a unit as one drawing. It is put into a unit, beside its plant, or shows the plant it names.',
  properties: { drawing: { means: 'The drawing, written by the tool views/display/tools/write-plant-overview.ts.', is: named({ rows: section.rows, layout: section.layout, nodes: section.nodes, edges: section.edges }) } },
  parameters: { label: { means: 'What it is called where it is shown.', is: 'Overview' }, shown: { means: 'The plant it shows.', sort: 'name', is: 'plant' } },
}
export const FILE = join(import.meta.dir, '../../../scenarios/definitions/displays/plant-overview.json')
export const written = `${writtenAsText(overview)}\n`
if (import.meta.main) { await Bun.write(FILE, written); console.log(`${section.nodes.length} drawn, ${section.edges.length} lines, ${written.length} characters`) }
