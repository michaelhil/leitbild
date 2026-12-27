import { givenSceneOf, type GivenScene } from '../../src/core/scenes/stored.ts'
import { areaDefault } from '../../src/plugins/weather/ui-plugin.ts'
import { builtinScene } from '../../src/scenes/definitions.ts'

/**
 * Authored test example, not an alternate production startup or default catalog: a scene of every plugin. The
 * offsite-power scene's plants, drawings and grid without its events, the supply run's depots, trucks, calls and their
 * kinds with its desk's words, a weather area and probe, a lead-cooled unit, a feed the monitor does not read, a machine of
 * a shared place that this server does not have, a train on a line, a ferry between two berths, and a bin that is lit at one of the calls after ten
 * minutes, with the truth of its fire recorded.
 */
export const allPluginAuthoringExample = (): GivenScene => {
  const { arranged: { events: _events, ...power }, told: { says: _says, ...told } } = givenSceneOf(builtinScene('halden-offsite-power-restoration'))
  const { arranged: supply, told: { wording } } = givenSceneOf(builtinScene('supply-run'))
  return structuredClone({
    arranged: {
      ...power, id: 'all-plugin-authoring-example', label: 'All plugin authoring example',
      conditions: { ...supply.conditions, ...power.conditions },
      parts: {
        ...power.parts, ...supply.parts,
        'example-weather': { is: 'weather-area', label: 'Example weather area', at: { lon: 11.4, lat: 59.1 }, set: { ...areaDefault, keyframes: [{ atSeconds: 120 }, { atSeconds: 300, atmosphere: { windSpeedMps: 8 } }] } },
        'example-probe': { is: 'weather-probe', label: 'Example weather probe', at: { lon: 11.4, lat: 59.1 } },
        'example-lead-cooled-unit': { is: 'lfr-01', label: 'Example lead-cooled unit', at: { lon: 11.05, lat: 59.02 } },
        'example-disabled': { is: 'feed', label: 'Explicitly disabled source', set: { adapter: 'rss', url: 'https://example.com/feed', enabled: false, intervalSeconds: 600, retentionHours: 12 } },
        'example-loader': { is: 'place-machine', label: 'Example machine at a shared place', at: { lon: 11.474, lat: 59.0042 }, set: { place: 'halden-quarry', machine: 'loader' } },
        'example-line': { is: 'railway-line', label: 'Example line', set: { line: 'sarpsborg-halden' } },
        'example-train': { is: 'regional-train', label: 'Example train', set: { direction: 'down', from: 'skjeberg-1' } },
        'example-ferry': { is: 'car-ferry', label: 'Example ferry', set: { route: [{ at: [10.49, 59.41], berth: { name: 'West', out: 90, stands: 60 } }, { at: [10.6, 59.41], berth: { name: 'East', out: 270, stands: 60 } }] } },
      },
      types: { ...power.types, ...supply.types },
      events: { 'example-fire': { at: 600, label: 'A bin burns at the field kitchen', do: [{ tell: 'ignite', by: 'fire', with: { at: [11.3381, 59.1491], call: 'field-kitchen', kind: 'bin' } }] } },
    },
    told: { ...told, ...(wording !== undefined && { wording }), records: { ...told.records, fire: { profileId: 'truth' } } },
  })
}
