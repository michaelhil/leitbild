// What the weather plugin answers about a scene (packages/components, Plugin): the schema it checks a weather area's
// settings with, which its words and the shapes describe gives are read from (core/scenes/words.ts); the scene's conditions
// it owns (the air and the ground everywhere else, and how finely it reckons the ground: its configuration's schema); and
// what it can be told. All of it is read from its item schemas, its configuration's schema and its commands; nothing is
// written down twice.
import type { Plugin } from '@shared/components'
import { z } from 'zod'
import type { PackRole } from '../../core/packs/protocol.ts'
import { weatherCommandSchemas } from './commands.ts'
import { weatherAreaSchema } from './model.ts'

/** The roles of its things. */
export const AREA = 'weather-area', PROBE = 'weather-probe'

/** An area's words but those the form says itself: its plugin, what it is, its name and label, and where it stands. */
const { pack: _pack, type: _type, id: _id, label: _label, center: _center, ...areaWords } = weatherAreaSchema.shape

/** The roles it plays: an area, checked with its item's words, and a probe, which has none of its own. */
export const weatherPlays: Readonly<Record<string, PackRole>> = {
  [AREA]: { as: 'weather_area', settings: z.object(areaWords).strict() },
  [PROBE]: { as: 'weather_probe' },
}

/** The weather plugin's other answers (WorldPack.answers). */
export const weatherAnswers: Omit<Plugin, 'id' | 'plays' | 'words' | 'conditions'> = {
  pluginTells: Object.keys(weatherCommandSchemas).map(id => id.slice('world.weather.'.length)),
}
