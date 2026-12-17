// What the drone plugin answers about the drones of a scene (packages/components, Plugin): the words of a drone, read
// from its item schema, and the scene's conditions it owns, read from its configuration's schema; nothing is written down
// twice.
import type { Plugin } from '@shared/components'
import { wordsOf } from '../../core/scenes/words.ts'
import { dronePackConfigSchema } from './config.ts'
import { droneSpecSchema } from './scenario.ts'

/** The role of a drone. */
export const DRONE = 'drone'

const droneWords = wordsOf(droneSpecSchema, ['pack', 'type', 'id', 'label', 'position'])

/** The drone plugin's answers (WorldPack.answers). */
export const droneAnswers: Omit<Plugin, 'id' | 'plays'> = {
  words: (_, roles) => roles.includes(DRONE) ? droneWords : undefined,
  conditions: wordsOf(dronePackConfigSchema),
}
