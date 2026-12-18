import { join } from 'node:path'
import type { PackScenarioAuthoringField,WorldPack } from '../../core/packs/protocol.ts'
import { precipitationTypeSchema, weatherKeyframeSchema, weatherPackConfigSchema, weatherPackDataSchema } from './model.ts'
import { weatherQuantities, weatherRecordingProfiles } from './quantities.ts'
import { weatherAnswers, weatherPlays } from './form-answers.ts'
import { weatherScenarioSupport } from './scenario.ts'
import { areaDefault, weatherDataOf, weatherPackView } from './ui-pack.ts'

const number = (
  path: (string | number)[],
  label: string,
  defaultValue: number,
  min: number,
  max: number,
  step = 1,
): PackScenarioAuthoringField => ({
    path,
  label,
  control: { kind: 'number', min, max, step },
})
export const atmosphereFields: ReadonlyArray<PackScenarioAuthoringField> = [
  number(['atmosphere', 'airTemperatureC'], 'Air temperature (°C)', 8, -100, 70),
  number(['atmosphere', 'humidity'], 'Humidity (0–1)', 0.65, 0, 1, 0.05),
  number(['atmosphere', 'windSpeedMps'], 'Wind (m/s)', 3, 0, 150, 0.5),
  number(['atmosphere', 'windDirectionDeg'], 'Wind FROM (°)', 240, 0, 360),
  number(['atmosphere', 'visibilityM'], 'Visibility (m)', 12000, 0, 100000, 100),
  number(['atmosphere', 'cloudCover'], 'Cloud cover (0–1)', 0.45, 0, 1, 0.05),
  {
        path: ['atmosphere', 'precipitation', 'type'],
    label: 'Precipitation',
    control: {
      kind: 'select',
      options: precipitationTypeSchema.options.map((value) => ({ value, label: value.replaceAll('_', ' ') })),
    },
  },
  number(['atmosphere', 'precipitation', 'intensityMmPerHour'], 'Precipitation (mm/h)', 0, 0, 500, 0.5),
]

/** The weather plugin on the server: its view (ui-pack.ts), its scene support, authoring, recording and observation, and
 *  the components it brings (weather-library/: the weather area and the weather probe; a root's folder name is its own
 *  in the program's library). */
export const weatherPack: WorldPack = {
  ...weatherPackView,
  inspectionReferences: object => weatherPackDataSchema.parse(object.packData).sample.activeInfluenceIds,
  scenarioConfigSchema: weatherPackConfigSchema,
  authoring: {
    configuration: {
      beforeStart: "Its conditions are the air (atmosphere) and the ground (surface) wherever no weather area is, and gridResolution, how finely it reckons the ground (an H3 resolution). A weather area is a part of weather-area: at is its centre, its radii are in metres, and its keyframes are endpoints in seconds from when it is made, between which it changes smoothly. Fractions are 0 to 1; windDirectionDeg is where the wind comes FROM, clockwise from north. A weather probe is a part of weather-probe and sets nothing.",
      liveChanges: "While the scene plays, tell the plugin (by: weather) create, update or set-enabled to change its areas and probes, and intervene-ground to record what is done to the ground; an updated area keeps the moment it was made. Reading forecasts does not bring the weather outside into the scene.",
      needsArranging: "Changing its conditions changes the scene's arrangement and takes effect when it begins again; while it plays the ground's cells stay as they began, and a restored scene keeps its ground.",
    },
    configFields: [
      number(['gridResolution'], 'Ground H3 resolution (restart required)', 8, 0, 11),
      ...atmosphereFields,
      number(['surface', 'groundTemperatureC'], 'Initial ground temperature (°C)', 8, -100, 100),
      ...(['wetness', 'standingWater', 'snow', 'ice', 'frost'] as const).map((key) =>
        number(['surface', key], 'Initial ' + key, 0, 0, 1, 0.05),
      ),
    ],
    itemTypes: [
      {
        id: 'weather_area',
        label: 'Weather area',
        description:
          'An elliptical atmospheric influence; ground evolves underneath at the configured mesh resolution.',
        idPrefix: 'weather',
        defaultItem: areaDefault,
        placement: { kind: 'point', path: ['center'] },
        collections: [
          {
            path: ['keyframes'],
            label: 'Keyframe endpoints (seconds after area creation)',
            maxItems: 128,
            defaultItem: { atSeconds: 300 },
            keyframes: { timePath: ['atSeconds'], increment: 300 },
            fields: [
              {
                ...number(['atSeconds'], 'Endpoint time (seconds)', 300, 0, 31536000),
                description: weatherKeyframeSchema.shape.atSeconds.description!,
              },
              number(['center', 0], 'Center longitude', 10.7522, -180, 180, 0.001),
              number(['center', 1], 'Center latitude', 59.9139, -80, 80, 0.001),
              number(['semiMajorAxisM'], 'Length radius (m)', 4000, 1, 100000, 100),
              number(['semiMinorAxisM'], 'Width radius (m)', 2000, 1, 100000, 100),
              number(['rotationDeg'], 'Rotation (°)', 0, 0, 360),
              ...atmosphereFields,
            ],
          },
        ],
        fields: [
          number(['semiMajorAxisM'], 'Length radius (m)', 4000, 1, 100000, 100),
          number(['semiMinorAxisM'], 'Width radius (m)', 2000, 1, 100000, 100),
          number(['rotationDeg'], 'Rotation (°)', 0, 0, 360),
          number(['priority'], 'Priority', 0, -1000, 1000),
          { path: ['enabled'], label: 'Enabled', control: { kind: 'boolean',} },
          {
                        path: ['falloff'],
            label: 'Edge blend',
            control: {
              kind: 'select',
              options: [
                { value: 'linear', label: 'Linear' },
                { value: 'uniform', label: 'Uniform' },
              ],
            },
          },
          ...atmosphereFields,
        ],
      },
      {
        id: 'weather_probe',
        label: 'Weather probe',
        description:
          'A named observation point sampling the authoritative field; optionally recorded by the Historian.',
        idPrefix: 'weather-probe',
        defaultItem: {},
        placement: { kind: 'point', path: ['point'] },
        fields: [],
      },
    ],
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
