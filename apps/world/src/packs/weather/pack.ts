import { join } from 'node:path'
import type { WorldPack } from '../../core/packs/protocol.ts'
import { weatherPackConfigSchema, weatherPackDataSchema } from './model.ts'
import { weatherQuantities, weatherRecordingProfiles } from './quantities.ts'
import { weatherAnswers, weatherPlays } from './form-answers.ts'
import { weatherScenarioSupport } from './scenario.ts'
import { weatherDataOf, weatherPackView } from './ui-pack.ts'

/** The weather plugin on the server: its view (ui-pack.ts), its scene support, guide, recording and observation, and
 *  the components it brings (weather-library/: the weather area and the weather probe; a root's folder name is its own
 *  in the program's library). */
export const weatherPack: WorldPack = {
  ...weatherPackView,
  inspectionReferences: object => weatherPackDataSchema.parse(object.packData).sample.activeInfluenceIds,
  scenarioConfigSchema: weatherPackConfigSchema,
  guide: {
    beforeStart: "Its conditions are the air (atmosphere) and the ground (surface) wherever no weather area is, and gridResolution, how finely it reckons the ground (an H3 resolution). A weather area is a part of weather-area: at is its centre, its radii are in metres, and its keyframes are endpoints in seconds from when it is made, between which it changes smoothly. Fractions are 0 to 1; windDirectionDeg is where the wind comes FROM, clockwise from north. A weather probe is a part of weather-probe and sets nothing.",
    liveChanges: "While the scene plays, tell the plugin (by: weather) create or set-enabled to change its areas and probes, and intervene-ground to record what is done to the ground. world.weather.update replaces one over the revision that was read, so no event of a scene can give it; the area keeps the moment it was made. Reading forecasts does not bring the weather outside into the scene.",
    needsArranging: "Changing its conditions changes the scene's arrangement and takes effect when it begins again; while it plays the ground's cells stay as they began, and a restored scene keeps its ground.",
  },
  recording: { profiles: weatherRecordingProfiles, estimateSeries: objects => 2 + objects.filter(object => weatherDataOf(object)?.definition.type === 'weather_probe').length * weatherQuantities.length },
  scenario: weatherScenarioSupport,
  // The runtime's Capabilities (observation/), named here so the main app never loads them; assembly checks they exist.
  observation: { categories: ['weather'], declarations: 'world.weather.observation.declarations', read: 'world.weather.observation.read' },
  components: [join(import.meta.dir, 'weather-library')],
  plays: weatherPlays,
  conditions: weatherPackConfigSchema,
  answers: weatherAnswers,
}
