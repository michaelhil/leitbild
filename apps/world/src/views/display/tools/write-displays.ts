// Writes the displays of the old plant as definitions, from the displays of today: the layout as today's composer makes it, and each value
// from a variable of the plant's components. One for the whole unit, one for each part, and the shelf of a unit that offers them.
// Run it by hand, after the plant or a display of today was changed. It runs the plant for a while and takes two minutes:
//   bun apps/world/src/views/display/tools/write-displays.ts
import { mkdir, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { Data, Definition } from '@leitbild/scenario'
import { kebab } from '../../../engines/plant/words.ts'
import { compileProcessPlant } from '../../../plugins/process-plant/plant-compiler.ts'
import { createPwrReferencePlantDefinition } from '../../../plugins/process-plant/plant-definitions.ts'
import { writtenAsText } from '../../../scenarios/tools/written-as-text.ts'
import type { Drawn } from '../readings.ts'
import { binder } from './bind.ts'
import { type Today, todaysDisplays } from './todays-displays.ts'

const FOLDER = join(import.meta.dir, '../../../scenarios/definitions/displays'), SHELF = 'displays/plant'
const plant = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'unit' })), bind = binder(plant)
const nameOf = (today: Today): string => (today.part === undefined ? 'overview' : kebab(today.part.replaceAll('.', '-')))
const plain = <T extends object>(x: T): Data => JSON.parse(JSON.stringify(x)) as Data

const drawnOf = (name: string, { drawing }: Today): Drawn | undefined => drawing && {
  rows: drawing.rows, layout: drawing.layout,
  // What is pressed is a part of the plant: of a valve in a part, that part.
  nodes: drawing.nodes.map(({ stop, element, ...node }) => ({
    ...node, bindings: bind.bindings(name, node.bindings), ...(element === undefined ? {} : { element: kebab(element.split('.')[0]!) }),
    ...(stop === undefined ? {} : { stop: { ...stop, far: stop.far.map(far => ({ ...far, ...(far.element === undefined ? {} : { element: kebab(far.element.split('.')[0]!) }), bindings: bind.bindings(name, far.bindings) })) } }),
  })) as Drawn['nodes'],
  edges: drawing.edges.map(edge => ({ ...edge, bindings: bind.bindings(name, edge.bindings) })),
}
const definitionOf = (today: Today): Definition => {
  const name = nameOf(today), drawing = drawnOf(name, today), values = today.values.flatMap(value => bind.row(name, value, today.traced.includes(value.ref)))
  return {
    form: 'definition/1', name: `${SHELF}/${name}`, of: 'tools/display',
    means: today.part === undefined ? 'The reactor, the loops, the steam and the feedwater of a unit as one drawing, with what the unit is judged by first.' : `${today.label}: what is read of it, and what it is joined to.`,
    properties: {
      ...(drawing === undefined ? {} : { drawing: { means: 'The drawing, written by the tool views/display/tools/write-displays.ts.', is: plain(drawing) } }),
      ...(values.length === 0 ? {} : { values: { means: 'The values it writes, written by the same tool.', is: { list: plain(values) } } }),
    },
    parameters: { label: { means: 'What it is called where it is shown.', is: today.label }, shown: { means: 'The plant it shows.', sort: 'name', is: '../plant' } },
  }
}

const all = await todaysDisplays(plant), made = all.filter(one => one.refused === undefined).map(definitionOf)
const empty = made.filter(one => one.properties!.drawing === undefined && one.properties!.values === undefined), kept = made.filter(one => !empty.includes(one))
/** The component a display is of: of a valve in a part, that part. The displays of what is in a part come last, so its own is offered before them. */
const aboutOf = new Map<string, readonly string[]>(all.flatMap(today => (today.part === undefined ? [] : [[`${SHELF}/${nameOf(today)}`, [`../plant/${kebab(today.part.split('.')[0]!)}`]]] as const)))
const shelf: Definition = {
  form: 'definition/1', name: SHELF, of: 'tools/shelf', means: 'The displays of a unit of the plant. It is put into the unit, beside its plant.',
  properties: { offers: { means: 'What it offers, written by the tool views/display/tools/write-displays.ts.', is: { list: kept.map(one => ({ of: one.name!, label: (one.parameters!.label as { is: string }).is, ...(aboutOf.has(one.name!) ? { about: aboutOf.get(one.name!)! } : {}) })) } } },
  parameters: {
    label: { means: 'What it is called where it is shown.', is: 'Displays' },
  },
}
await rm(FOLDER, { recursive: true, force: true })
let characters = 0
for (const one of [...kept, shelf]) {
  const file = join(FOLDER, '..', `${one.name}.json`), text = `${writtenAsText(one).replace(/^ {6,}/gm, '      ')}\n` // Deep in a drawing nobody reads the steps.
  await mkdir(dirname(file), { recursive: true }); await Bun.write(file, text); characters += text.length
}
const drawn = kept.filter(one => one.properties!.drawing !== undefined).length
console.log(`${all.length} displays today; ${kept.length} written, ${drawn} of them with a drawing; ${characters} characters`)
for (const { part, refused } of all) if (refused !== undefined) console.log(`not written: ${part}: ${refused}`)
for (const one of empty) console.log(`not written: ${one.name}: nothing it shows has a variable`)
const lacks = [...bind.lacking], whole = new Set(lacks.flatMap(([, one]) => [...one.in]))
console.log(`${kept.filter(one => !whole.has(one.name!.slice(SHELF.length + 1))).length} have all that today's have. ${lacks.length} readings have no variable:`)
for (const [path, one] of lacks) console.log(`  ${path}: ${one.why} (${one.in.size}: ${[...one.in].slice(0, 3).join(', ')})`)
