// What the dispatch plugin answers about the things of a scene (packages/components, Plugin): for each role it plays (its
// units, calls, groups and kinds of load), the schema it checks a thing's settings with, which its words and the shapes
// describe gives are read from (core/scenes/words.ts); the priorities of calls as a condition of the scene; whether a unit
// is whole; what a unit and the plugin itself can be told; and that a person may play a group.
// All of it is read from its item schemas, its configuration's schema and its commands; nothing is written down twice.
import type { Plugin } from '@shared/components'
import type { PackRole } from '../../core/packs/protocol.ts'
import { commandsOf, thingSchema } from '../../core/scenes/words.ts'
import { einsatzCapabilities, einsatzCommandIds } from './capabilities.ts'
import { einsatzConfigShapeSchema, groupSchema, loadClassSchema, taskTemplateSchema, unitTypeSchema } from './config-schema.ts'
import { einsatzPackId } from './ids.ts'
import { taskItemSchema, unitItemSchema } from './scenario.ts'
import { capabilityFaults } from './unit-capabilities.ts'

/** The roles of its things: a unit (the dispatch library's base), a call, a group, which a person may play, and a kind of
 *  load. */
export const UNIT = 'dispatch-unit', CALL = 'call', GROUP = 'group', LOAD = 'load-class'

/** What a scene says of a kind of thing in the form's own words: its name and label. */
const NAMED = { id: true, label: true } as const
/** And of a placed thing: also its plugin, what it is and where it stands. */
const PLACED = { ...NAMED, pack: true, type: true, position: true } as const

/** The roles it plays, each with the schema it checks a thing of it with. A unit is checked with its type's words, which
 *  the dispatch library's base offers (lexicon, properties and on-step-lost are tables of this configuration's own form),
 *  and with its own as a placed unit says them: its side, the group it answers to, where it returns and the values of the
 *  properties its type declares. A call is checked with its template's words and its own; a group and a kind of load with
 *  theirs. */
export const einsatzPlays: Readonly<Record<string, PackRole>> = {
  [UNIT]: {
    as: 'unit',
    settings: unitTypeSchema.omit(NAMED).extend(unitItemSchema.omit({ ...PLACED, unitType: true }).shape).extend({
      group: thingSchema.optional().describe('The group it answers to'),
      values: unitItemSchema.shape.values.describe("Values of the properties its type declares, by property id; one it leaves out takes the type's default"),
    }),
  },
  [CALL]: { as: 'task', settings: taskTemplateSchema.omit(NAMED).extend(taskItemSchema.omit({ ...PLACED, template: true }).shape) },
  [GROUP]: { as: 'group', settings: groupSchema.omit(NAMED) },
  [LOAD]: { as: 'load-class', settings: loadClassSchema.omit(NAMED) },
}

/** The priorities of calls, the most urgent first, hold for the whole scene. */
export const einsatzConditions = einsatzConfigShapeSchema.pick({ priorities: true })

const commands = commandsOf(einsatzCapabilities, einsatzPackId)
/** Said by an event's add (a unit, a call) and alter (a site), not told. */
const said = new Set<string>([einsatzCommandIds.unitCreate, einsatzCommandIds.taskCreate, einsatzCommandIds.siteSet].map(id => id.slice(`world.${einsatzPackId}.`.length)))
const unitTells = commands.filter(c => !said.has(c.name) && c.input.includes('unitId')).map(c => c.name)

/** The words every unit type states, as its schema has no default for them (its icon, its tags, whether every side sees
 *  it); its id and label are its name and label in the scene. */
const STATED = Object.entries(unitTypeSchema.shape).filter(([word, schema]) => word !== 'id' && word !== 'label' && !schema.safeParse(undefined).success).map(([word]) => word)

/** The dispatch plugin's other answers (WorldPack.answers). */
export const einsatzAnswers: Omit<Plugin, 'id' | 'plays' | 'words' | 'conditions'> = {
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
