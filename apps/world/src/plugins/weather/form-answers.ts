// What the weather plugin answers about a scene (packages/components, Plugin): the schema it checks a weather area's
// settings with, which its words and the shapes describe gives are read from (core/scenes/words.ts); the scene's conditions
// it owns (the air and the ground everywhere else, and how finely it reckons the ground: its configuration's schema); and
// what it can be told. All of it is read from its item schemas, its configuration's schema and its commands; nothing is
// written down twice.
import { z } from 'zod'
import type { PluginAnswers, PluginRole } from '../../core/plugins/protocol.ts'
import { weatherEventCommands } from './commands.ts'
import { weatherAreaSchema } from '../../engines/weather/laws/model.ts'

/** An area's words but those the form says itself: its plugin, what it is, its name and label, and where it stands. */
const { plugin: _plugin, type: _type, id: _id, label: _label, center: _center, ...areaWords } = weatherAreaSchema.shape

/** The roles it plays: an area, checked with its item's words, and a probe, which has none of its own. */
export const weatherPlays: Readonly<Record<string, PluginRole>> = {
  'weather-area': { as: 'weather_area', at: true, settings: z.object(areaWords).strict() },
  'weather-probe': { as: 'weather_probe', at: true },
}

/** The weather plugin's other answers (WorldPlugin.answers). */
export const weatherAnswers: PluginAnswers = {
  pluginTells: weatherEventCommands.map(id => id.slice('world.weather.'.length)),
}
