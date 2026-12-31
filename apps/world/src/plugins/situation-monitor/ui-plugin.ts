import { createWorldPluginDescriptor, type WorldPluginView } from '../../core/plugins/protocol.ts'
import { situationPluginId, situationRuntimeId } from '../../engines/monitor/laws/model.ts'

export const situationMonitorPluginView: WorldPluginView = {
  descriptor: createWorldPluginDescriptor({ id: situationPluginId, version: '1.0.0', name: 'Situation Monitor', description: 'Live external reports, geographic features, forecasts and on-demand media, with provenance and explicit freshness. Independent of simulation time and physics.', contributions: ['runtime', 'scene', 'presentation', 'knowledge'] }),
  runtime: { runtimes: [{ id: situationRuntimeId, version: '1.0.0', label: 'External observations', kind: 'local', clock: 'live' }], defaultRuntimeId: situationRuntimeId },
  presentation: {
    categories: [],
    mapFeatureLayers: ['situation-monitor'],
    mapFeatureSourcePluginIds: ['situation-monitor'],
    mapFeatureQueries: context => {
      const ring = context.map?.viewport.coordinates[0]
      if (!ring?.[0] || !ring[2]) return []
      return [{ capabilityId: 'world.situation-monitor.map.features', input: { bounds: [ring[0][0], ring[0][1], ring[2][0], ring[2][1]], limit: 1000 } }]
    },
    presentObject: () => { throw new Error('Situation Monitor owns external records, not operational objects') },
  },
  ui: {
    surfacePanels: [{ id: 'situation-monitor.records', label: 'Situation Monitor', defaultOpen: true, load: async () => await import('./ui/MonitorPanel.svelte') }],
  },
}
