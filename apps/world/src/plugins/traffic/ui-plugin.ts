import { createWorldPluginDescriptor, type WorldPluginView } from '../../core/plugins/protocol.ts'
import { trafficPluginId, trafficRuntimeId } from './model.ts'

export const trafficLayerGroupId = 'traffic'

export const trafficPluginView = {
  descriptor: createWorldPluginDescriptor({
    id: trafficPluginId, version: '1.0.0', name: 'Traffic',
    description: 'Other cars on the roads of a scene in Norway: background traffic that chooses its own way at every junction, and cars a scene sends itself. They keep the rules of the road, give way to the scene\'s vehicles, and take no orders. They are marks on the map, not objects.',
    contributions: ['runtime', 'scene', 'presentation', 'knowledge'],
  }),
  runtime: { runtimes: [{ id: trafficRuntimeId, version: '1.0.0', label: 'Traffic', kind: 'local', clock: 'simulation' }], defaultRuntimeId: trafficRuntimeId },
  presentation: {
    categories: [],
    presentObject: () => { throw new Error('Traffic has no operational objects') },
    movingMarks: { layerGroup: { id: trafficLayerGroupId, label: 'Background traffic', defaultVisible: true, layerIdPattern: 'leitbild-moving-marks' }, panelId: 'fieldwork.dispatch', watchCapabilityId: 'world.traffic.watch' },
  },
} satisfies WorldPluginView
