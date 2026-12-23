import { join } from 'node:path'
import { geoPointFromLonLat, objectIdSchema, type IsoTimestamp, type OperationalObject } from '../../core/model/index.ts'
import type { PluginSceneThing, WorldPlugin } from '../../core/plugins/protocol.ts'
import { placeMachineSchema, sharedPlaceConfigSchema, sharedPlacePluginId, sharedPlaceRuntimeId } from './model.ts'
import { sharedPlacePluginView } from './ui-plugin.ts'

const ROLE = 'place-machine'

/** A machine as the scene begins with it: where the scene says, until the place is heard. */
const machineObject = (thing: PluginSceneThing, at: IsoTimestamp): OperationalObject => ({
  id: objectIdSchema.parse(thing.id),
  kind: 'mobile_entity',
  pluginId: sharedPlacePluginId,
  label: thing.label ?? thing.id,
  lifecycle: 'active',
  revision: 0,
  spatial: { position: { point: geoPointFromLonLat(...thing.at!), observedAt: at }, frame: { kind: 'wgs84' } },
  operational: { status: 'active', priority: 'low', mode: 'simulated' },
  alerts: [],
  provenance: { source: 'simulator', adapterId: sharedPlaceRuntimeId, externalId: thing.id },
  timestamps: { createdAt: at, updatedAt: at },
  pluginData: placeMachineSchema.parse(thing.inForce),
})

export const sharedPlacePlugin: WorldPlugin = {
  ...sharedPlacePluginView,
  inspectionReferences: () => [],
  knowledge: { wikiRefs: [{ name: 'Shared place knowledge', url: '/wiki?path=world%2Fplugins%2Fshared-place%2Findex.md' }] },
  sceneConfigSchema: sharedPlaceConfigSchema,
  components: [join(import.meta.dir, 'place-library')],
  plays: { [ROLE]: { as: ROLE, at: true, settings: placeMachineSchema } },
  scene: { make: (thing, context) => ({ objects: [machineObject(thing, context.at)] }), config: () => ({}) },
  guide: {
    beforeStart: 'A machine is a part of place-machine: place names the shared place, machine its name there, and at is where it stands until the place is heard. A scene shows one place. Which places and machines there are is the program\'s own.',
    liveChanges: 'Nothing is told to a machine from here: people drive it in the 3D page (world.shared-place.view gives its address).',
    needsArranging: 'Adding or taking away a machine changes the scene\'s arrangement and takes effect when it begins again. The place itself goes on: a Reset of the scene does not put its machines or its ground back.',
    judging: 'Judge by the machines\' objects: who drives each, its load and where it is. The place keeps its own time, so a paused scene does not stop it.',
  },
}
