import { join } from 'node:path'
import type { WorldPlugin } from '../../core/plugins/protocol.ts'
import { weatherPluginConfigSchema, weatherPluginDataSchema } from '../../engines/weather/laws/model.ts'
import { weatherQuantities, weatherRecordingProfiles } from '../../engines/weather/laws/quantities.ts'
import { weatherAnswers, weatherPlays } from './form-answers.ts'
import { weatherSceneSupport } from './scene.ts'
import { weatherDataOf, weatherPluginView } from './ui-plugin.ts'

/** The weather plugin on the server: its view (ui-plugin.ts), its scene support, guide, recording and observation, and
 *  the components it brings (weather-library/: the weather area and the weather probe; a root's folder name is its own
 *  in the program's library). */
export const weatherPlugin: WorldPlugin = {
  ...weatherPluginView,
  inspectionReferences: object => weatherPluginDataSchema.parse(object.pluginData).sample.activeInfluenceIds,
  sceneConfigSchema: weatherPluginConfigSchema,
  guide: {
    beforeStart: "Its conditions are the air (atmosphere) and the ground (surface) wherever no weather area is, and gridResolution, how finely it reckons the ground (an H3 resolution). A weather area is a part of weather-area: at is its centre, its radii are in metres, and its keyframes are endpoints in seconds from when it is made, between which it changes smoothly. Fractions are 0 to 1; windDirectionDeg is where the wind comes FROM, clockwise from north. A weather probe is a part of weather-probe and sets nothing.",
    liveChanges: "While the scene plays, tell the plugin (by: weather) create or set-enabled to change its areas and probes, and intervene-ground to record what is done to the ground. world.weather.update replaces one over the revision that was read, so no event of a scene can give it; the area keeps the moment it was made. Reading forecasts does not bring the weather outside into the scene.",
    needsArranging: "Changing its conditions changes the scene's arrangement and takes effect when it begins again; while it plays the ground's cells stay as they began, and a restored scene keeps its ground.",
    judging: "Judge a play by world.weather.sample-at-point and world.weather.summarize-area at the moments that matter, against what the scene's areas and their keyframes say, and by what its probes recorded (world.scene.history-series.list).",
  },
  knowledge: { wikiRefs: [{ name: 'Weather knowledge', url: '/wiki?path=world%2Fplugins%2Fweather%2Findex.md' }] },
  recording: { profiles: weatherRecordingProfiles, estimateSeries: objects => 2 + objects.filter(object => weatherDataOf(object)?.definition.type === 'weather_probe').length * weatherQuantities.length },
  scene: weatherSceneSupport,
  // The runtime's Capabilities (observation/), named here so the main app never loads them; assembly checks they exist.
  observation: { categories: ['weather'], declarations: 'world.weather.observation.declarations', read: 'world.weather.observation.read' },
  components: [join(import.meta.dir, 'weather-library')],
  plays: weatherPlays,
  conditions: weatherPluginConfigSchema,
  answers: weatherAnswers,
}
