import type { SceneRole } from '../../core/model/index.ts'
import type { PluginSceneRolesContext } from '../../core/plugins/protocol.ts'
import { fieldworkConfigShapeSchema, type Group } from '../../engines/dispatch/laws/config-schema.ts'
import { groupRoleId } from '../../engines/dispatch/laws/ids.ts'

/**
 * Groups as roles, in sided scenes only. In a scene with sides each
 * declared group becomes one operator role, which core adds to the
 * Scene's declared roles at compile (`WorldPlugin.sceneRoles`): its id is
 * `group:<group id>`, its label the group's label, its category the group's
 * category, and it sees the group's side. It commands exactly the group's
 * units, and its queue holds the tasks of its picture that those units can
 * serve (`picture.ts`). In a scene without sides a group is a heading
 * only: it makes no role, so the scene stays open, with no role gate, and
 * every caller, an AI agent included, commands every unit.
 */
export const groupRole = (group: Group): SceneRole => ({
  id: groupRoleId(group.id),
  label: group.label,
  class: 'operator',
  category: group.category,
  // A sided scene's group without a side is refused (`group_side_required`) before its role compiles.
  ...(group.side === undefined ? {} : { sees: [group.side] }),
})

/** The roles a Fieldwork configuration derives: in a sided scene one per declared group, in declaration order; none without sides. */
export const fieldworkSceneRoles = (raw: unknown, context: PluginSceneRolesContext): ReadonlyArray<SceneRole> =>
  context.sides.length === 0 ? [] : fieldworkConfigShapeSchema.parse(raw).groups.map(groupRole)
