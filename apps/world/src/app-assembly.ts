import type { WorldPlugin } from './core/plugins/protocol.ts'
import { fieldworkPlugin } from './packs/fieldwork/plugin.ts'
import { electricGridPlugin } from './packs/electric-grid/plugin.ts'
import { electricGridReferenceDatasetBuilders } from './packs/electric-grid/reference-datasets.ts'
import { processPlantPlugin } from './packs/process-plant/plugin.ts'
import { physicalLayoutPlugin } from './packs/physical-layout/plugin.ts'
import { weatherPlugin } from './packs/weather/plugin.ts'
import { situationMonitorPlugin } from './packs/situation-monitor/plugin.ts'
import { createSituationMonitorRuntimeAdapter } from './packs/situation-monitor/runtime.ts'
import type { RoutingAdapter } from './routing/protocol.ts'
import type { PluginRuntimeAdapter } from './simulation/protocol.ts'
import { validateWorldAssembly } from './core/plugins/assembly.ts'
import { createLocalElectricGridPluginRuntimeAdapter } from './packs/electric-grid/sim/adapter.ts'
import { createFieldworkPluginRuntimeAdapter } from './packs/fieldwork/runtime/adapter.ts'
import { createLocalProcessPlantPluginRuntimeAdapter } from './packs/process-plant/sim/adapter.ts'
import { createLocalWeatherPluginRuntimeAdapter } from './packs/weather/sim/adapter.ts'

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
  processPlantPlugin,
  physicalLayoutPlugin,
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
      createLocalProcessPlantPluginRuntimeAdapter(),
      createLocalElectricGridPluginRuntimeAdapter(),
    ]
  return validateWorldAssembly({ plugins: worldPlugins, runtimeAdapters })
}
