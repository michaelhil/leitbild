import { declOf } from '@shared/components'
import type { PackScenarioAuthoringContribution, PackScenarioAuthoringField } from '../../core/packs/protocol.ts'
import { componentLibrary } from '../../core/scenes/components.ts'
import { dispatchLibraryRoot, tableWords, unitTypeWords } from './library.ts'

/**
 * What the Scenario Builder offers for an Einsatz Pack Selection: a unit and
 * a task placed on the map. Their type, template and group come only from
 * the Selection's own configuration, so no type is built in and a new item
 * has none until the author picks one. A unit's group applies once the
 * configuration declares groups, and a side once the Scenario declares sides;
 * a task's priority is typed in its JSON.
 * The side is typed, not derived from the group, so its field tells the
 * author that a grouped unit's side must equal its group's side. Compile
 * refuses an item that leaves either out or mixes them, and a type or
 * template the configuration no longer declares, in the Pack's own words
 * (`group_required`, `group_side_mismatch`, `side_required`,
 * `unknown_unit_type`, `unknown_task_template`). Base, property values and
 * counted load are edited in the item's JSON.
 */

const fromConfig = (path: string, label: string, records: 'unitTypes' | 'taskTemplates' | 'groups', description: string): PackScenarioAuthoringField => ({
  path: [path],
  label,
  description,
  control: { kind: 'select', options: [], extendFromConfig: { path: [records], valueKey: 'id', labelKey: 'label' } },
})

const side = (description: string): PackScenarioAuthoringField => ({
  path: ['side'],
  label: 'Side',
  description,
  control: { kind: 'text' },
})

/** Each library word with the unit its number is in, as the dispatch library's base declares it (a share or a multiple has
 *  none), or "a table" where the base offers a table. */
const base = componentLibrary([dispatchLibraryRoot]), dispatchUnit = base.comps.get('dispatch-unit')!, tables = tableWords(base, 'dispatch-unit')
const libraryWords = unitTypeWords.map(word => {
  const unit = declOf(base, dispatchUnit, word)?.unit
  return tables.has(word) ? `${word} (a table)` : unit === undefined || unit === '1' ? word : `${word} (${unit})`
}).join(', ')

/** What the guide says of a unit type: chosen from the dispatch library and set, never declared. */
const unitTypes = `Each of unitTypes chooses a library type and sets what differs: { id, is, label, set }. is names a type of the dispatch library, made from its base; a type of the scene's own chooses the base itself, is "dispatch-unit", and sets every value it needs. Making the scene refuses a name the library does not hold. set is in the library's words, each number a plain number in the unit the library declares, named here beside it: ${libraryWords}. Set icon, tags and public on every type whose library type leaves them unstated: nothing defaults them, and making the scene refuses a unit whose type does not state one, naming the type and the word. A table is written as the dispatch configuration's schema has it.`

export const einsatzAuthoring: PackScenarioAuthoringContribution = {
  configuration: {
    beforeStart: `${unitTypes} Declare taskTemplates, priorities (highest first), counted load classes, groups and lexicon before authoring unit/task references. Units reference unitType; tasks reference template and may name a priority. A type that does not move is a site: set what it accepts. Durations and rates use their owning schema units. Once groups exist, non-public units require a group; in a Scenario with sides, a group's side must agree with its units'. Load is counted per declared load class; the configuration defines its meaning.`,
    liveChanges: "The world.einsatz command schemas give units plans (world.einsatz.unit.order), remove a stop, undo an order, return a unit to base, adjust a unit's values (values: by property id, as a unit is created with them), create and close tasks and open or close sites; world.einsatz.situation shows what is running. An open Run declares no roles or sides: any caller, an AI agent included, commands every unit. A Run that declares roles refuses AI callers.",
    needsArranging: "Replacing unit/task type definitions, priorities, lexicon, groups, sides or role declarations is a change to the scene's arrangement and takes effect when it begins again. Runtime commands do not hot-replace the configuration language or admitted role picture.",
  },
  itemTypes: [
    {
      id: 'unit',
      label: 'Unit',
      description: 'A unit of a type the configuration declares, in one of its declared groups once it declares any. A type that receives load and does not move makes it a site.',
      idPrefix: 'unit',
      defaultItem: {},
      placement: { kind: 'point', path: ['position'] },
      fields: [
        fromConfig('unitType', 'Unit type', 'unitTypes', 'One of the unit types this Selection\'s configuration declares.'),
        fromConfig('group', 'Group', 'groups', 'One of the groups this Selection\'s configuration declares; required once it declares any, unless the type is public.'),
        side('The id of the declared side this unit belongs to. A grouped unit\'s side must equal its group\'s side, so type the side of the group chosen above; compile refuses any other (group_side_mismatch). Required exactly when the Scenario declares sides, unless the type is public.'),
      ],
    },
    {
      id: 'task',
      label: 'Task',
      description: 'Located demand from a task template the configuration declares, with counted load per load class.',
      idPrefix: 'task',
      defaultItem: {},
      placement: { kind: 'point', path: ['position'] },
      fields: [
        fromConfig('template', 'Task template', 'taskTemplates', 'One of the task templates this Selection\'s configuration declares.'),
        side('The id of the declared side this task belongs to; required exactly when the Scenario declares sides.'),
      ],
    },
  ],
}
