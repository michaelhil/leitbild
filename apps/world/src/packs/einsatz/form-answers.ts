// What the dispatch plugin answers about the things of a scene (packages/components, Plugin): the words it adds to its
// units, calls and kinds of load, the priorities of calls as a condition of the scene, what a unit can be told and what
// the plugin itself can be told, and that a person may play a group.
// All of it is read from its item schemas, its configuration's schema and its commands; nothing is written down twice.
import type { Offered, Plugin } from '@shared/components'
import { commandsOf, wordsOf } from '../../core/scenes/words.ts'
import { einsatzCapabilities, einsatzCommandIds } from './capabilities.ts'
import { einsatzConfigShapeSchema, loadClassSchema, taskTemplateSchema, unitTypeSchema } from './config-schema.ts'
import { einsatzPackId } from './ids.ts'
import { taskItemSchema, unitItemSchema } from './scenario.ts'
import { capabilityFaults } from './unit-capabilities.ts'

/** The roles of its things: a unit (the dispatch library's base), a call, a group, which a person may play, and a kind of
 *  load. */
export const UNIT = 'dispatch-unit', CALL = 'call', GROUP = 'group', LOAD = 'load-class'

/** What a scene says of a thing in the form's own words: its name, label, place and component. */
const FORM = ['pack', 'type', 'id', 'label', 'position']

/** A unit's words beside its library type's: its side, the group it answers to, where it returns, and the values of the
 *  properties its type declares. */
const unitWords: Readonly<Record<string, Offered>> = {
  ...wordsOf(unitItemSchema, [...FORM, 'unitType', 'values']),
  group: { holds: 'thing', label: 'The group it answers to' },
  values: { holds: 'table', label: 'Values of the properties its type declares' },
}
/** A call's words: those of its kind (a task template) and those a placed call sets. */
const callWords: Readonly<Record<string, Offered>> = { ...wordsOf(taskTemplateSchema, ['id', 'label']), ...wordsOf(taskItemSchema, [...FORM, 'template']) }

/** A kind of load's words: its short code and what one and several of it are called. */
const loadWords: Readonly<Record<string, Offered>> = wordsOf(loadClassSchema, ['id', 'label'])

const commands = commandsOf(einsatzCapabilities, einsatzPackId)
/** Said by an event's add (a unit, a call) and alter (a site), not told. */
const said = new Set<string>([einsatzCommandIds.unitCreate, einsatzCommandIds.taskCreate, einsatzCommandIds.siteSet].map(id => id.slice(`world.${einsatzPackId}.`.length)))
const unitTells = commands.filter(c => !said.has(c.name) && c.input.includes('unitId')).map(c => c.name)

/** The words every unit type states, as its schema has no default for them (its icon, its tags, whether every side sees
 *  it); its id and label are its name and label in the scene. */
const STATED = Object.entries(unitTypeSchema.shape).filter(([word, schema]) => word !== 'id' && word !== 'label' && !schema.safeParse(undefined).success).map(([word]) => word)

/** The dispatch plugin's answers (WorldPack.answers). */
export const einsatzAnswers: Omit<Plugin, 'id' | 'plays'> = {
  words: (_, roles) => roles.includes(UNIT) ? unitWords : roles.includes(CALL) ? callWords : roles.includes(LOAD) ? loadWords : undefined,
  // The priorities of calls, the most urgent first, hold for the whole scene.
  conditions: { priorities: wordsOf(einsatzConfigShapeSchema).priorities! },
  // A unit states every word its type always states, and its capabilities are whole, as the one table judges its
  // settings in force (unit-capabilities.ts).
  whole: (is, set, roles) => {
    if (!roles.includes(UNIT)) return undefined
    const unstated = STATED.filter(word => set[word] === undefined).map(word => `neither it nor ${is} states ${word}, which every unit type states`)
    const faults = [...unstated, ...capabilityFaults(set).map(fault => `it ${fault.text}`)]
    return faults.length === 0 ? undefined : faults.join('; ')
  },
  tells: (_, roles) => roles.includes(UNIT) ? unitTells : undefined,
  pluginTells: commands.filter(c => !said.has(c.name) && !c.input.includes('unitId')).map(c => c.name),
  roles: [GROUP],
}
