// What the dispatch plugin answers about the things of a scene (packages/components, Plugin): the words it adds to its
// units, calls and kinds of load, the priorities of calls as a condition of the scene, what a unit can be told and what
// the plugin itself can be told, and that a person may play a group.
// All of it is read from its item schemas, its configuration's schema and its commands; nothing is written down twice.
import type { Offered, Plugin } from '@shared/components'
import { commandsOf, wordsOf } from '../../core/scenes/words.ts'
import { einsatzCapabilities, einsatzCommandIds } from './capabilities.ts'
import { einsatzConfigShapeSchema, loadClassSchema, taskTemplateSchema } from './config-schema.ts'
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
  ...wordsOf(unitItemSchema, [...FORM, 'unitType', 'properties']),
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

/** The dispatch plugin's answers (WorldPack.answers). */
export const einsatzAnswers: Omit<Plugin, 'id' | 'plays'> = {
  words: (_, roles) => roles.includes(UNIT) ? unitWords : roles.includes(CALL) ? callWords : roles.includes(LOAD) ? loadWords : undefined,
  // The priorities of calls, the most urgent first, hold for the whole scene.
  conditions: { priorities: wordsOf(einsatzConfigShapeSchema).priorities! },
  // A unit's capabilities are whole, as the one table judges its settings in force (unit-capabilities.ts).
  whole: (_, set, roles) => {
    const faults = roles.includes(UNIT) ? capabilityFaults(set) : []
    return faults.length === 0 ? undefined : faults.map(fault => `it ${fault.text}`).join('; ')
  },
  tells: (_, roles) => roles.includes(UNIT) ? unitTells : undefined,
  pluginTells: commands.filter(c => !said.has(c.name) && !c.input.includes('unitId')).map(c => c.name),
  roles: [GROUP],
}
