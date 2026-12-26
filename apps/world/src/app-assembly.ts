import type { WorldPlugin } from './core/plugins/protocol.ts'
import { fieldworkPlugin } from './plugins/fieldwork/plugin.ts'
import { electricGridPlugin } from './plugins/electric-grid/plugin.ts'
import { electricGridReferenceDatasetBuilders } from './plugins/electric-grid/reference-datasets.ts'
import { lfrPlugin } from './plugins/lfr-1/plugin.ts'
import { createLfrRuntimeAdapter } from './plugins/lfr-1/sim/adapter.ts'
import { processPlantPlugin } from './plugins/process-plant/plugin.ts'
import { physicalLayoutPlugin } from './plugins/physical-layout/plugin.ts'
import { weatherPlugin } from './plugins/weather/plugin.ts'
import { trafficPlugin } from './plugins/traffic/plugin.ts'
import { createTrafficRuntimeAdapter } from './plugins/traffic/runtime.ts'
import { situationMonitorPlugin } from './plugins/situation-monitor/plugin.ts'
import { createSituationMonitorRuntimeAdapter } from './plugins/situation-monitor/runtime.ts'
import { maritimePlugin } from './plugins/maritime/plugin.ts'
import { createMaritimeRuntimeAdapter } from './plugins/maritime/runtime.ts'
import { sharedPlacePlugin } from './plugins/shared-place/plugin.ts'
import { createSharedPlaceRuntimeAdapter } from './plugins/shared-place/runtime.ts'
import { railwayPlugin } from './plugins/railway/plugin.ts'
import { publishedLines } from './plugins/railway/line/published.ts'
import { createRailwayRuntimeAdapter } from './plugins/railway/runtime.ts'
import { firePlugin } from './plugins/fire/plugin.ts'
import { createFireRuntimeAdapter } from './plugins/fire/runtime.ts'
import type { RoutingAdapter } from './routing/protocol.ts'
import type { PluginRuntimeAdapter } from './simulation/protocol.ts'
import { validateWorldAssembly } from './core/plugins/assembly.ts'
import { createLocalElectricGridPluginRuntimeAdapter } from './plugins/electric-grid/sim/adapter.ts'
import { createFieldworkPluginRuntimeAdapter } from './plugins/fieldwork/runtime/adapter.ts'
import { createLocalProcessPlantPluginRuntimeAdapter } from './plugins/process-plant/sim/adapter.ts'
import { createLocalWeatherPluginRuntimeAdapter } from './plugins/weather/sim/adapter.ts'

const withReferenceDatasetBuilders = (
  plugin: WorldPlugin,
  referenceDatasetBuilders: NonNullable<WorldPlugin['referenceData']>['builders'],
): WorldPlugin => ({
  ...plugin,
  referenceData: {
    builders: referenceDatasetBuilders,
    datasetIds: plugin.referenceData?.datasetIds ?? referenceDatasetBuilders.map(builder => builder.id),
  },
})

export const worldPlugins: ReadonlyArray<WorldPlugin> = [
  fieldworkPlugin,
  weatherPlugin,
  situationMonitorPlugin,
  sharedPlacePlugin,
  processPlantPlugin,
  lfrPlugin,
  physicalLayoutPlugin,
  trafficPlugin,
  railwayPlugin,
  firePlugin,
  maritimePlugin,
  withReferenceDatasetBuilders(electricGridPlugin, electricGridReferenceDatasetBuilders),
]

export interface WorldApplicationAssembly {
  readonly plugins: ReadonlyArray<WorldPlugin>
  readonly runtimeAdapters: ReadonlyArray<PluginRuntimeAdapter>
}

export const createWorldApplicationAssembly = (config: {
  readonly routing: RoutingAdapter
}): WorldApplicationAssembly => {
  const runtimeAdapters: ReadonlyArray<PluginRuntimeAdapter> = [
      createFieldworkPluginRuntimeAdapter({ routing: config.routing }),
      createLocalWeatherPluginRuntimeAdapter(),
      createSituationMonitorRuntimeAdapter(),
      createSharedPlaceRuntimeAdapter(),
      createLocalProcessPlantPluginRuntimeAdapter(),
      createLfrRuntimeAdapter(),
      createLocalElectricGridPluginRuntimeAdapter(),
      createTrafficRuntimeAdapter(),
      createRailwayRuntimeAdapter(publishedLines),
      createFireRuntimeAdapter(),
      createMaritimeRuntimeAdapter(),
    ]
  return validateWorldAssembly({ plugins: worldPlugins, runtimeAdapters })
}
