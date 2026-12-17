// What the weather plugin answers about a scene (packages/components, Plugin): the words of a weather area, the scene's
// conditions it owns (the air and the ground everywhere else, and how finely it reckons the ground) and what it can be
// told. All of it is read from its item schemas, its configuration's schema and its commands; nothing is written down
// twice.
import type { Offered, Plugin } from '@shared/components'
import { wordsOf } from '../../core/scenes/words.ts'
import { weatherCommandSchemas } from './commands.ts'
import { weatherAreaSchema, weatherPackConfigSchema } from './model.ts'

/** The roles of its things. */
export const AREA = 'weather-area', PROBE = 'weather-probe'

const areaWords: Readonly<Record<string, Offered>> = wordsOf(weatherAreaSchema, ['pack', 'type', 'id', 'label', 'center'])

/** The weather plugin's answers (WorldPack.answers). */
export const weatherAnswers: Omit<Plugin, 'id' | 'plays'> = {
  words: (_, roles) => roles.includes(AREA) ? areaWords : undefined,
  conditions: wordsOf(weatherPackConfigSchema),
  pluginTells: Object.keys(weatherCommandSchemas).map(id => id.slice('world.weather.'.length)),
}
