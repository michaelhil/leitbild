import type { WorldPlugin } from '../../core/plugins/protocol.ts'
import { trafficConditionsSchema } from './model.ts'
import { trafficPluginView } from './ui-plugin.ts'

export const trafficPlugin: WorldPlugin = {
  ...trafficPluginView,
  inspectionReferences: () => [],
  sceneConfigSchema: trafficConditionsSchema,
  conditions: trafficConditionsSchema,
  scene: {
    // Its cars are no objects, and the things a scene names are none of its.
    validateInitialObjects: (_objects, config, _at, sides) => {
      if (sides.length > 0 && trafficConditionsSchema.parse(config).traffic !== undefined) throw new Error('conditions.traffic: a scene with sides has no traffic; every side would see the same cars, whatever it can see')
    },
  },
  guide: {
    beforeStart: 'conditions.traffic puts other cars on the roads: area is where (its middle as longitude, then latitude, and radiusM), level is light, normal or busy, and trips are cars the scene sends itself, each by a name: leave is seconds after the beginning, from and to are longitude, then latitude, and via lists the places on its way in order, each with at and, where it stops, waitS. Only in Norway. Not in a scene with sides.',
    liveChanges: 'Nothing about the traffic is changed while the scene plays: the cars take no orders.',
    needsArranging: 'Changing conditions.traffic takes effect when the scene begins again. A restored scene goes on with its trips where they were; the background traffic is spread anew.',
    judging: 'Read world.traffic.cars for where the cars are and whether each trip is waiting, driving or done, and why one could not drive.',
  },
  knowledge: { wikiRefs: [{ name: 'Traffic', url: '/wiki?path=world%2Fplugins%2Ftraffic%2Findex.md' }] },
}
