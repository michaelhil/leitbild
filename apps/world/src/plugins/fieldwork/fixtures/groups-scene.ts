import type { Role, Side, Thing } from '@shared/components'
import type { StoredScene } from '../../../core/scenes/stored.ts'
import { low, templates, types } from './engine-harness.ts'
import { engineSceneWith, lonLat, taskItem, unitItem } from './scene-harness.ts'

/**
 * Test-only: a sided role scene of the engine fixture scene with groups.
 * North holds two carrier groups, a guard group and a desk role beside
 * them, which commands nothing, since only a group's role commands units;
 * South holds one carrier group. A public clinic receives load; North's
 * tasks need carriage, guarding, and nothing a unit serves. Production code
 * never imports this file.
 */

/** North and South, each hostile to the other. */
const groupSides: Readonly<Record<string, Side>> = {
  north: { label: 'North', colour: '#1565c0', hostile: ['south'] },
  south: { label: 'South', colour: '#c62828', hostile: ['north'] },
}

/** Its roles: a controller, and one operator role beside the groups, commanding no unit. */
export const groupDeclaredRoles: Readonly<Record<string, Role>> = {
  'north-desk': { label: 'North desk', class: 'operator', sees: ['north'] },
  control: { label: 'Control', class: 'controller', sees: 'all' },
}

/** A group of a scene by its name, a thing a person may play: its label, the heading it reads under, and its side. */
export const groupThing = (id: string, label: string, category: string, side?: string): Record<string, Thing> =>
  ({ [id]: { is: 'group', label, set: { category, ...(side === undefined ? {} : { side }) } } })

export const groups = {
  ...groupThing('haul-a', 'Haulers A', 'Haulers', 'north'),
  ...groupThing('haul-b', 'Haulers B', 'Haulers', 'north'),
  ...groupThing('guards', 'Guards', 'Guards', 'north'),
  ...groupThing('raid', 'Raiders', 'Haulers', 'south'),
}

/** A unit's side and the group it answers to, in a scene's words. */
export const inGroup = (side: string, group: string) => ({ side, group: { to: group } })

/** Two North carrier groups, a North guard, a South carrier; a public clinic; tasks needing carriage, guarding and nothing. */
export const groupItems = {
  ...unitItem('a1', types.roadCarrier, lonLat(0), inGroup('north', 'haul-a')),
  ...unitItem('a2', types.directCarrier, lonLat(0.001), inGroup('north', 'haul-a')),
  ...unitItem('b1', types.roadCarrier, lonLat(0.002), inGroup('north', 'haul-b')),
  ...unitItem('g1', types.pairServer, lonLat(0.003), inGroup('north', 'guards')),
  ...unitItem('r1', types.roadCarrier, lonLat(0.004), inGroup('south', 'raid')),
  ...unitItem('clinic', types.publicSite, lonLat(0.02)),
  ...taskItem('load', templates.load, lonLat(0.01), { [low]: 1 }, { side: 'north' }),
  ...taskItem('pair', templates.pair, lonLat(0.01), undefined, { side: 'north' }),
  ...taskItem('note', templates.report, lonLat(0.01), undefined, { side: 'north' }),
}

/** The scene: its sides and roles, its groups, and their units and tasks. */
export const groupScene: StoredScene = engineSceneWith({ ...groups, ...groupItems }, { roles: groupDeclaredRoles, sides: groupSides })
