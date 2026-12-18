import type { PackScenarioAuthoringContribution, PackScenarioAuthoringField } from '../../core/packs/protocol.ts'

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

export const einsatzAuthoring: PackScenarioAuthoringContribution = {
  configuration: {
    beforeStart: "A unit is a part of a type of the dispatch library, each made from its base \"dispatch-unit\": choose the type and set only what differs from it. A type the library does not hold is a kept setting (types) whose is is \"dispatch-unit\" and which sets every value a unit needs; icon, tags and public have no default, so set them on every type whose library type leaves them unstated. Each number is a plain number in the unit its word names. A call is a part of call, or of a kept setting made from it; its priority is one of the scene's priorities (a condition, the most urgent first) and its loads count kinds of load, parts of load-class. A group is a part of group; once a scene has one, every unit that is not public sets group, { to: \"<group>\" }, and in a scene with sides a group's side agrees with its units'. A unit that does not move and accepts load is a site.",
    liveChanges: "While the scene plays, tell a unit (to) or the plugin (by: einsatz) its commands: give units plans (unit.order), remove a stop, undo an order, return a unit to its base, adjust a unit's values (by property id), create and close calls and open or close sites; world.einsatz.situation shows what is happening. A scene that declares no roles or sides is open: any caller, an AI agent among them, commands every unit. A scene that declares roles refuses AI callers.",
    needsArranging: "Changing a unit's or a call's type, the priorities, the groups, sides or roles changes the scene's arrangement and takes effect when it begins again; commands while it plays do not change them.",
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
