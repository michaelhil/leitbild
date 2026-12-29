// Writes the definitions of the plant's parts, faults, alarms and trips from the plant's own model, after that model was changed:
//   bun apps/world/src/engines/plant/tools/write-parts.ts
// The other definitions of the unit are written by hand.
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { checkDefinition, type Definition, type Named, type Spec, type Use } from '@leitbild/scenario'
import { COMMON, read } from '@shared/components'
import { processPlantActionCatalog } from '../../../plugins/process-plant/actions.ts'
import { compileProcessPlant } from '../../../plugins/process-plant/plant-compiler.ts'
import { createPwrReferencePlantDefinition } from '../../../plugins/process-plant/plant-definitions.ts'
import { unitFaults } from '../../../scenarios/tools/units.ts'
import { writtenAsText } from '../../../scenarios/tools/written-as-text.ts'
import { LOGIC, READ_OUT, readOutsOf, variablesOfReadOuts } from '../read-outs.ts'
import { alarmDefinitions } from './alarm-definitions.ts'
import { ASKING, definitionOf, FAULTS_THAT_STAY, kebab, localOf, ordersOf, PART, wordsOf, type Word } from '../words.ts'

const plant = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'unit' })), { graph } = plant
const words = wordsOf(graph), form = 'definition/1' as const
type Part = (typeof graph.components)[number]
const sentence = (x: string): string => `${x[0]!.toUpperCase()}${x.slice(1)}.`
const meant = ({ said, inWords }: Word): string => `${said.label}${inWords === undefined ? '' : `, in ${inWords}`}.`
const limitsOf = ({ said }: Word): Pick<Spec, 'limits'> => (said.limits?.hardRange === undefined ? {} : { limits: [said.limits.hardRange.min, said.limits.hardRange.max] })

const variablesOf = (part: Part): Named<Spec> => Object.fromEntries(part.variables.flatMap(({ path, unit: of }) => {
  const word = words.get(part.kind)!.get(localOf(path))
  // No limits: what is computed may pass by a hair what may be ordered, and what was kept must start.
  return word === undefined ? [] : [[word.name, { means: meant(word), sort: of === 'boolean' ? 'true or false' : 'number', ...(word.unit === undefined ? {} : { unit: word.unit }) } satisfies Spec]]
}))
const actionsOf = (part: Part): Definition['actions'] => Object.fromEntries([...ordersOf(part)].map(([action, { means, is, local }]) => {
  const word = words.get(part.kind)!.get(local)!
  return [action, { means: sentence(means), ...(is === undefined ? { with: {
    to: { means: meant(word), sort: 'number' as const, ...(word.unit === undefined ? {} : { unit: word.unit }), ...limitsOf(word) },
    over: { means: 'Within how many seconds it goes there, evenly. Not sent: at once.', sort: 'number' as const, unit: 's', limits: [1, 86_400] as const },
  } } : {}) }]
}))
const some = <T extends object>(name: string, x: T | undefined): object => (x === undefined || Object.keys(x).length === 0 ? {} : { [name]: x })

/** One part of each definition: those with the same definition have the same variables, or none of this is written. */
const sorts = new Map<string, Part>()
for (const part of graph.components) {
  const name = definitionOf(part), one = sorts.get(name) ?? part, locals = (of: Part): string => of.variables.map(said => localOf(said.path)).sort().join()
  if (locals(one) !== locals(part)) throw new Error(`${part.id} and ${one.id} are both ${name} and have not the same variables`)
  sorts.set(name, one)
}
/** The definitions of the parts that ask before an order: each action as its sort says it, and what is lost by it. */
const asking = [...new Map(graph.components.flatMap(part => { const its = ASKING[String(part.id)]; return its === undefined ? [] : [[its.name, { its, part }] as const] })).values()].map(({ its, part }): Definition => {
  const actions = actionsOf(part)!
  return {
    form, name: its.name, of: definitionOf(part), means: its.means,
    actions: Object.fromEntries(Object.entries(its.loses).map(([action, loses]) => {
      if (actions[action] === undefined) throw new Error(`${String(part.id)} has no "${action}" that could ask`)
      return [action, { ...actions[action], loses }]
    })),
    ...(its.called === undefined ? {} : { visuals: { text: { shows: { label: 'label' }, fits: Object.fromEntries(Object.entries(its.called).map(([action, as]) => [action, [{ as }]])) } } }),
  }
})
/** What of a definition is not said already by the one it is of. */
const more = <T extends object>(all: T | undefined, base: T | undefined): T => Object.fromEntries(Object.entries(all ?? {}).filter(([name]) => !Object.hasOwn(base ?? {}, name))) as T
export const definitions: readonly Definition[] = [
  {
    form, name: PART, means: 'A part of the plant, whatever its sort. The engine of a unit moves all that are of it.',
    parameters: {
      part: { means: 'Which part it is, by its name in the plant\'s own model.', sort: 'text' },
      label: { means: 'What it is called where it is shown.', sort: 'text' },
    },
    variables: {
      'slow-orders': { means: 'The orders of it that go slowly and are under way, each by the variable it moves: from what (from), to what (to), how far it is as a share (so-far), and the second of the session at which it is there (there-at). Not set: none.', sort: 'data' },
    },
  },
  ...[...sorts].map(([name, part]): Definition => {
    // One with a controller is of the one without, and says what its controller adds.
    const plain = name.replace(/ with controller$/, ''), base = plain === name ? undefined : sorts.get(plain)
    if (plain !== name && base === undefined) throw new Error(`there is no ${plain} that ${name} can be of`)
    return {
      form, name, of: base === undefined ? PART : plain, means: `A part of the plant: ${kebab(part.kind).replaceAll('-', ' ')}${name.endsWith('with controller') ? ', with a controller that sets its position while it is set to automatic' : ''}.`,
      ...some('variables', more(variablesOf(part), base && variablesOf(base))), ...some('actions', more(actionsOf(part), base && actionsOf(base))),
    }
  }),
  ...asking,
  {
    form, name: READ_OUT, means: 'What the plant\'s own model works out and no part of the plant has. The engine of a unit moves all that are of it.',
    parameters: {
      which: { means: 'Which one it is, by its name in the plant\'s own model.', sort: 'text' },
      label: { means: 'What it is called where it is shown.', sort: 'text' },
    },
  },
  ...Object.entries(variablesOfReadOuts(graph)).map(([name, { means, variables }]): Definition => ({
    form, name, of: READ_OUT, means, variables,
    // One panel for the safety functions of every unit that is seen, by itself on the page: it stands at the logic, which a unit has once.
    ...(name === LOGIC ? { visuals: { panel: { code: 'safety-functions', opens: 'once' } } } : {}),
  })),
  {
    form, name: 'plant/pwr', of: 'pwr/pwr',
    means: 'The plant of one unit with its parts, each a component of its own: pumps, valves, tanks, buses, breakers. Its engine computes all of them together. Fictional: for understanding and planning, not for operating a plant.',
    contains: Object.fromEntries(graph.components.map((part): [string, Use] => [kebab(String(part.id)), { of: ASKING[String(part.id)]?.name ?? definitionOf(part), parameters: { part: String(part.id), label: part.label } }]).concat(
      readOutsOf(plant).map(({ id, of, name, label, joins }): [string, Use] => [name, { of, parameters: { which: id, label }, ...(joins === undefined ? {} : { connected: joins }) }]))),
  },
  {
    form, name: 'plant/faults',
    means: 'What can go wrong in a unit, for whoever leads an exercise. Nobody who operates the plant requests any of it: leave this component out of their role.',
    actions: {
      leak: { means: 'Open a leak in a pipe, or close it again with an area of 0.', with: {
        pipe: { means: 'The pipe, by its name in the plant\'s own model.', sort: 'text', is: 'rcp-a-to-core', 'one of': graph.links.map(link => String(link.id)).filter(id => graph.variables.some(({ path }) => path === `${id}.leak.areaFraction`)) },
        area: { means: 'How large the hole is, as a share of the pipe\'s own opening.', sort: 'number', unit: '1', limits: [0, 1] },
      } },
      ...Object.fromEntries(processPlantActionCatalog().map(({ id, title, description, parameters }) => [id, {
        means: `${title}. ${description}`,
        ...(FAULTS_THAT_STAY[id] === undefined ? {} : { loses: FAULTS_THAT_STAY[id] }),
        ...some('with', Object.fromEntries(parameters.map(sent => [kebab(sent.id), { means: `${sent.label}.`, is: sent.defaultValue, unit: sent.unit, limits: [sent.min, sent.max] as const } satisfies Spec]))),
      }])),
    },
  },
  ...alarmDefinitions(plant),
]

export const FOLDER = join(import.meta.dir, '../definitions')
export const written = (one: Definition): string => `${writtenAsText(one)}\n`
if (import.meta.main) {
  const { units } = read([COMMON]).words
  const faults = definitions.flatMap(one => [...checkDefinition(one).faults ?? [], ...unitFaults(units, one)].map(fault => `${one.name}: ${fault.in}: ${fault.why}`))
  if (faults.length > 0) { console.error(faults.join('\n')); process.exit(1) }
  await rm(join(FOLDER, 'plant/part'), { recursive: true, force: true })
  for (const one of definitions) { const file = join(FOLDER, `${one.name}.json`); await mkdir(dirname(file), { recursive: true }); await writeFile(file, written(one)) }
  console.log(`${definitions.length} definitions, ${graph.components.length} parts, ${readOutsOf(plant).length} beside them`)
}
