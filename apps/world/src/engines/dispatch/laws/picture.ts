import type { RoleClass, RoleSees } from '../../../core/model/index.ts'
import type { TaskTemplate, UnitType } from './config-schema.ts'
import { groupOfRoleId } from './ids.ts'
import { capabilityOf } from './unit-capabilities.ts'

/**
 * Who sees, commands and queues which Fieldwork record (§3.1), as pure rules
 * over the configuration. They import nothing from the engine, so the
 * browser may apply them exactly as written here.
 *
 * There are two scene kinds. An open scene (no sides, so no roles) has no
 * viewer roles: everyone commands every unit. A sided scene plays roles:
 *
 * - The picture is the union of the held roles' `sees`: the whole truth, or
 *   the records of the sides seen and every public unit.
 * - A role commands and queues only within its own picture: a role set
 *   commands the union of what each of its roles commands, never one role's
 *   selector across another role's sides. A side role commands only units of
 *   its sides, never a public one, though every side sees it.
 * - A controller-class viewer commands every unit and queues every task in
 *   its picture.
 * - A group's role (`group:<id>`, derived from a declared group) commands
 *   exactly the units of its group, and queues the tasks of its picture that
 *   those units can serve: a requirement one of their types provides, or a
 *   load class one of them carries. Which types a group holds is scene state,
 *   so the queue reads it from the units the caller holds (`GroupUnitTypes`).
 */

/** A held role as the scene declares it; without sides a role declares no `sees` and sees everything. */
export interface PictureRole {
  readonly id: string
  readonly class: RoleClass
  readonly sees?: RoleSees | undefined
}

/** A screen's role set: its class, the union of its roles' pictures, and the roles themselves. */
export interface PictureViewer {
  readonly class: RoleClass
  readonly sees: RoleSees
  readonly roles: ReadonlyArray<PictureRole>
}

/** The configuration the rules read: each unit type's visibility, tags and components, and each template's requirements. */
export interface PictureTypes {
  readonly unitType: (unitTypeId: string) => UnitType
  readonly taskTemplate: (templateId: string) => Pick<TaskTemplate, 'requires'>
}

export interface PictureUnit {
  readonly type: 'unit'
  readonly unitType: string
  readonly side?: string | undefined
  readonly group?: string | undefined
}
export interface PictureTask {
  readonly type: 'task'
  readonly template: string
  readonly side?: string | undefined
  /** Load waiting and load picked up, per class: what a carrier could serve. */
  readonly loads: Readonly<Record<string, number>>
  readonly pickedUp: Readonly<Record<string, number>>
}

/** The unit types the units of a group have now; none for a group without units. */
export type GroupUnitTypes = (groupId: string) => ReadonlyArray<string>

/** The unit types of each group among these units, in the order first met. */
export const groupUnitTypesOf = (units: Iterable<PictureUnit>): GroupUnitTypes => {
  const byGroup = new Map<string, string[]>()
  for (const unit of units) {
    if (unit.group === undefined) continue
    const known = byGroup.get(unit.group) ?? []
    if (!known.includes(unit.unitType)) known.push(unit.unitType)
    byGroup.set(unit.group, known)
  }
  return groupId => byGroup.get(groupId) ?? []
}

/** Whether units of these types can serve a task: one provides a requirement of its template, or carries a class of its load. */
const typesServe = (types: PictureTypes, unitTypeIds: ReadonlyArray<string>, task: PictureTask): boolean => {
  const required = types.taskTemplate(task.template).requires.map(requirement => requirement.provides)
  const classes = [...Object.keys(task.loads), ...Object.keys(task.pickedUp)]
  return unitTypeIds.some(unitTypeId => {
    const type = types.unitType(unitTypeId), service = capabilityOf(type, 'service'), carry = capabilityOf(type, 'carry')
    return service?.provides.some(provided => required.includes(provided)) === true || carry?.['carry-classes'].some(carried => classes.includes(carried)) === true
  })
}

/** The group a held role plays, when it is a group's operator role. */
const groupOf = (role: PictureRole): string | undefined => role.class === 'operator' ? groupOfRoleId(role.id) : undefined

const seesOf = (role: PictureRole): RoleSees => role.sees ?? 'all'

const inPictureOf = (types: PictureTypes, sees: RoleSees, record: PictureUnit | PictureTask): boolean => {
  if (sees === 'all') return true
  if (record.type === 'unit' && types.unitType(record.unitType).public === true) return true
  return record.side !== undefined && sees.includes(record.side)
}

/** Whether a viewer's picture holds a record: the union of its roles' pictures. */
export const inPicture = (types: PictureTypes, viewer: PictureViewer, record: PictureUnit | PictureTask): boolean =>
  inPictureOf(types, viewer.sees, record)

/** A role seeing the truth commands any unit; a side role only units of a side it sees, so never a public one. */
const commandableBy = (sees: RoleSees, unit: PictureUnit): boolean =>
  sees === 'all' || (unit.side !== undefined && sees.includes(unit.side))

/**
 * One role's commandable set: a controller role commands every unit; a
 * group's role, the units of its group on a side it sees; any other
 * operator role commands nothing.
 */
export const roleCommands = (role: PictureRole, unit: PictureUnit): boolean => {
  if (role.class === 'controller') return true
  const group = groupOf(role)
  return group !== undefined && unit.group === group && commandableBy(seesOf(role), unit)
}

const roleQueues = (types: PictureTypes, role: PictureRole, task: PictureTask, groups: GroupUnitTypes): boolean => {
  if (role.class === 'controller') return true
  if (!inPictureOf(types, seesOf(role), task)) return false
  const group = groupOf(role)
  return group !== undefined && typesServe(types, groups(group), task)
}

/** The commandable set: a controller commands every unit in its picture; an operator, the union of what each of its roles commands. */
export const commandsUnit = (types: PictureTypes, viewer: PictureViewer, unit: PictureUnit): boolean =>
  inPicture(types, viewer, unit) && (viewer.class === 'controller' || viewer.roles.some(role => roleCommands(role, unit)))


/** The queue: a controller queues every task in its picture; an operator, the union of its roles' queues, each within its own picture. */
export const queuesTask = (types: PictureTypes, viewer: PictureViewer, task: PictureTask, groups: GroupUnitTypes): boolean =>
  inPicture(types, viewer, task) && (viewer.class === 'controller' || viewer.roles.some(role => roleQueues(types, role, task, groups)))
