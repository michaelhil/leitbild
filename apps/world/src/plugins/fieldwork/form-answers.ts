// What the dispatch plugin answers about the things of a scene (packages/components, Plugin): for each role it plays (its
// units, calls, groups and kinds of load), the schema it checks a thing's settings with, which its words and the shapes
// describe gives are read from (core/scenes/words.ts); the priorities of calls as a condition of the scene; whether a unit
// is whole; what a unit and the plugin itself can be told; and that a person may play a group.
// All of it is read from its item schemas, its configuration's schema and its commands; nothing is written down twice.
import { z } from 'zod'
import type { PluginAnswers, PluginRole } from '../../core/plugins/protocol.ts'
import { commandsOf, thingSchema } from '../../core/scenes/words.ts'
import { fieldworkCapabilities, fieldworkCommandIds } from './capabilities.ts'
import { fieldworkConfigShapeSchema, groupSchema, loadClassSchema, taskTemplateSchema, unitTypeSchema } from '../../engines/dispatch/laws/config-schema.ts'
import { fieldworkPluginId } from '../../engines/dispatch/laws/ids.ts'
import { taskItemSchema, unitItemSchema } from './scene.ts'
import { capabilityFaults } from '../../engines/dispatch/laws/unit-capabilities.ts'

/** The roles of its things: a unit (the dispatch library's base), a call, a group, which a person may play, and a kind of
 *  load. */
export const UNIT = 'dispatch-unit', CALL = 'call', GROUP = 'group', LOAD = 'load-class'

/** What a scene says of a kind of thing in the form's own words: its name and label. */
const NAMED = { id: true, label: true } as const
/** And of a placed thing: also its plugin, what it is and where it stands. */
const PLACED = { ...NAMED, plugin: true, type: true, position: true } as const

/** A unit's own words, as a placed unit says them: its side, the group it answers to, where it returns and the values of
 *  the properties its type declares; and a call's. */
const unitWords = unitItemSchema.omit({ ...PLACED, unitType: true }).extend({
  group: thingSchema.optional().describe('The group it answers to'),
  values: unitItemSchema.shape.values.describe("Values of the properties its type declares, by property id; one it leaves out takes the type's default"),
})
const callWords = taskItemSchema.omit({ ...PLACED, template: true })

/** The roles it plays, each with the schema it checks a thing of it with. A unit is checked with its type's words, which
 *  the dispatch library's base offers (lexicon, properties and on-step-lost are tables of this configuration's own form),
 *  and with its own; a call with its template's words and its own; a group and a kind of load with theirs. Units and calls
 *  stand on the map; a unit's type, a call's template and a kind of load are kinds. */
export const fieldworkPlays: Readonly<Record<string, PluginRole>> = {
  [UNIT]: { as: 'unit', at: true, settings: unitTypeSchema.omit(NAMED).extend(unitWords.shape), own: unitWords },
  [CALL]: { as: 'task', at: true, settings: taskTemplateSchema.omit(NAMED).extend(callWords.shape), own: callWords },
  [GROUP]: { as: 'group', settings: groupSchema.omit(NAMED) },
  [LOAD]: { as: 'load-class', settings: loadClassSchema.omit(NAMED), own: z.object({}) },
}

/** The priorities of calls, the most urgent first, hold for the whole scene; and so do whether the desk hides what calls need, and
 *  whether it shows scripted advice in place of its own suggestion, the incident types a call may be given, and the sets Ride along shows of
 *  the special places. */
export const fieldworkConditions = fieldworkConfigShapeSchema.pick({ priorities: true, needsHidden: true, scriptedAdvice: true, incidentTypes: true, placeSets: true })

const commands = commandsOf(fieldworkCapabilities, fieldworkPluginId)
/** Said by an event's add (a unit, a call) and alter (a site), not told. */
const said = new Set<string>([fieldworkCommandIds.unitCreate, fieldworkCommandIds.taskCreate, fieldworkCommandIds.siteSet].map(id => id.slice(`world.${fieldworkPluginId}.`.length)))
const unitTells = commands.filter(c => !said.has(c.name) && c.input.includes('unitId')).map(c => c.name)

/** The dispatch plugin's other answers (WorldPlugin.answers). */
export const fieldworkAnswers: PluginAnswers = {
  // A unit's capabilities are whole, as the one table judges its settings in force (unit-capabilities.ts).
  whole: (_, set, roles) => {
    const faults = roles.includes(UNIT) ? capabilityFaults(set) : []
    return faults.length === 0 ? undefined : faults.map(fault => `it ${fault.text}`).join('; ')
  },
  tells: (_, roles) => roles.includes(UNIT) ? unitTells : undefined,
  pluginTells: commands.filter(c => !said.has(c.name) && !c.input.includes('unitId')).map(c => c.name),
  roles: [GROUP],
}
