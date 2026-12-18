import type { Happening, Kept, Thing } from '@shared/components'
import type { StoredScene } from '../../../core/scenes/stored.ts'
import { createDirectRoutingAdapter } from '../../../routing/direct-adapter.ts'
import type { PackRuntimeAdapter } from '../../../simulation/protocol.ts'
import { groupRoleId } from '../ids.ts'
import { createEinsatzPackRuntimeAdapter } from '../runtime/adapter.ts'
import { engineScene, low, templates, types } from './engine-harness.ts'
import { keptName } from './run-harness.ts'

/**
 * Test-only: the Einsatz part of a sided scene. Each of two sides holds a
 * carrier in its crew group, whose role (`group:<crew>`) the side's player
 * holds, the second side's nearer the first side's task, and a task of its
 * own; a public site serves both, and only a role seeing the truth opens and
 * closes it. An event a minute in sends the second side's carrier to the
 * first side's task, which the same-side invariant refuses. The scene also
 * keeps a scout and a shooter, which no thing is: a step creates them to
 * fight, so tracks, damage and step-loss tasks appear only once it does.
 * Every id and label carries the nonce after a name no other name of the Run
 * starts or ends with. Production code never imports this file.
 */

/** A side of the Run and its crew group, whose role (`group:<crew>`) plays its units. */
export interface SidedPlayer {
  readonly side: string
  readonly crew: string
}

/** The role a side's crew group becomes. */
export const crewRoleId = (player: SidedPlayer): string => groupRoleId(player.crew)

export const einsatzSidedNames = (nonce: string) => {
  const object = (kind: string, name: string) => ({ id: `${kind}:${name}-${nonce}`, label: `${name} ${nonce}` })
  return {
    firstCarrier: object('unit', 'ecarfirst'),
    secondCarrier: object('unit', 'ecarsecond'),
    firstTask: object('task', 'ecallfirst'),
    secondTask: object('task', 'ecallsecond'),
    site: object('site', 'epost'),
    scout: object('unit', 'escout'),
    nearGun: object('unit', 'egunnear'),
    farGun: object('unit', 'egunfar'),
  }
}

const crewTag = 'crew'
const scoutTag = 'scout'
const scoutType = 'escout-type'
const gunType = 'egun-type'

/**
 * A scout that sees far and is seen little, and loses a step to a step-loss
 * task, and a shooter that fires on scouts at will: both in their side's
 * crew group, like its carrier. Each is kept as a scene keeps a unit type of
 * its own: of the dispatch library's base, set in its words.
 */
const combatTypes = {
  [scoutType]: {
    is: 'dispatch-unit', label: 'Scout', set: {
      icon: 'binoculars', tags: [crewTag, scoutTag], public: false,
      'mobility-mode': 'road', 'speed-factor': 1, 'mobilize-time': 30, 'detect-range': 3000, 'identify-range': 2000,
      'signature-factor': 0.6, 'halted-factor': 0.5, 'conceal-after': 30, 'fired-factor': 2, 'step-fire-time': 20,
      'withdraw-when-damaged': true, 'on-step-lost': { createTask: templates.load, perStep: { [low]: 1 } },
    },
  },
  [gunType]: {
    is: 'dispatch-unit', label: 'Shooter', set: {
      icon: 'shield', tags: [crewTag], public: false,
      'mobility-mode': 'road', 'speed-factor': 1, 'mobilize-time': 30, 'detect-range': 1500, 'identify-range': 1000,
      'signature-factor': 1, 'halted-factor': 0.5, 'conceal-after': 30, 'fired-factor': 2,
      'weapon-range': 2000, 'fire-rate': 1, targets: [scoutTag], 'step-fire-time': 90, 'rules-of-engagement': 'free',
    },
  },
} satisfies Readonly<Record<string, Kept>>

/**
 * A scene made sided for the dispatch fixture: the engine scene's kinds,
 * priorities and words, its road carrier tagged as a crew's, and the scout and
 * shooter; each side's crew group, whose role commands its units; and each
 * side hostile to the other. Its own things, roles and sides stay; the two
 * sides must be among them.
 */
export const einsatzSided = (scene: StoredScene, first: SidedPlayer, second: SidedPlayer): StoredScene => {
  const engine = engineScene.arranged, carrier = keptName(types.roadCarrier), sides = scene.arranged.sides ?? {}
  const sidesOf = (player: SidedPlayer, foe: SidedPlayer) => {
    const side = sides[player.side]
    if (side === undefined) throw new Error(`${player.side} is no side of ${scene.arranged.id}`)
    return { [player.side]: { ...side, hostile: [foe.side] } }
  }
  const crew = (player: SidedPlayer): Record<string, Thing> => ({ [player.crew]: { is: 'group', label: `Crew ${player.side}`, set: { category: 'Crews', side: player.side } } })
  return {
    arranged: {
      ...scene.arranged,
      conditions: { ...scene.arranged.conditions, priorities: engine.conditions.priorities },
      types: {
        ...scene.arranged.types,
        ...engine.types,
        [carrier]: { ...engine.types![carrier]!, set: { ...engine.types![carrier]!.set, tags: [crewTag] } },
        ...combatTypes,
      },
      sides: { ...sides, ...sidesOf(first, second), ...sidesOf(second, first) },
      parts: { ...crew(first), ...crew(second), ...scene.arranged.parts },
    },
    told: { ...scene.told, wording: { ...scene.told.wording, ...engineScene.told.wording } },
  }
}

/** The things of the sided dispatch part: each side's carrier in its crew group and its task, and the public site. */
export const einsatzSidedThings = (nonce: string, first: SidedPlayer, second: SidedPlayer): Record<string, Thing> => {
  const names = einsatzSidedNames(nonce)
  const thing = (name: { readonly id: string; readonly label: string }, kind: string, [lon, lat]: readonly [number, number], set: Thing['set'] = {}) =>
    ({ [name.id]: { is: keptName(kind), label: name.label, at: { lon, lat }, ...(Object.keys(set).length > 0 && { set }) } })
  return {
    ...thing(names.firstCarrier, types.roadCarrier, [10.70, 59.91], { side: first.side, group: { to: first.crew } }),
    ...thing(names.secondCarrier, types.roadCarrier, [10.719, 59.919], { side: second.side, group: { to: second.crew } }),
    ...thing(names.firstTask, templates.load, [10.72, 59.92], { side: first.side, loads: { [low]: 1 } }),
    ...thing(names.secondTask, templates.load, [10.80, 59.94], { side: second.side, loads: { [low]: 1 } }),
    ...thing(names.site, types.publicSite, [10.75, 59.935]),
  }
}

/** An event a minute in that sends the second side's carrier to the first side's task. */
export const einsatzCrossSideEvent = (nonce: string): Record<string, Happening> => {
  const names = einsatzSidedNames(nonce)
  return { 'einsatz-cross-side': { at: 60, do: [{ tell: 'unit.order', by: 'einsatz', with: { units: [names.secondCarrier.id], stops: [{ taskId: names.firstTask.id }] } }] } }
}

/**
 * The `unit.create` inputs of a fight: the first side's scout, the second
 * side's shooter 200 m away, which identifies and fires on it, and a second
 * shooter 2.5 km away, which the scout holds only as a contact.
 */
export const einsatzSidedCombat = (nonce: string, first: SidedPlayer, second: SidedPlayer) => {
  const names = einsatzSidedNames(nonce)
  const at = (east: number) => ({ type: 'Point' as const, coordinates: [10.60 + east, 59.85] as [number, number] })
  return {
    scout: { type: scoutType, side: first.side, group: first.crew, at: at(0), label: names.scout.label },
    nearGun: { type: gunType, side: second.side, group: second.crew, at: at(0.00358), label: names.nearGun.label },
    farGun: { type: gunType, side: second.side, group: second.crew, at: at(0.0447), label: names.farGun.label },
  }
}

export const createEinsatzSidedRuntimeAdapter = (): PackRuntimeAdapter => createEinsatzPackRuntimeAdapter({ routing: createDirectRoutingAdapter() })
