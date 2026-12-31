import { join } from 'node:path'
import { geoPointFromLonLat, objectIdSchema, type IsoTimestamp, type OperationalObject } from '../../core/model/index.ts'
import type { PluginSceneThing, WorldPlugin } from '../../core/plugins/protocol.ts'
import { isMapSymbol } from '../../core/map-symbols/catalog.ts'
import { placeMachineSchema, placeTaskSchema, sharedPlaceConfigSchema, sharedPlacePluginId, sharedPlaceRuntimeId } from '../../engines/quarry/laws/model.ts'
import { sharedPlacePluginView } from './ui-plugin.ts'

const MACHINE = 'place-machine', TASK = 'place-task'
const machineSettings = placeMachineSchema.extend({ symbol: placeMachineSchema.shape.symbol.refine(isMapSymbol, 'Unknown map symbol; discover names with world.map.symbols') })

/** A machine or a task as the scene begins with it: a machine stands where the scene says until the place is heard, a task's place stays there. */
const placeObject = (thing: PluginSceneThing, at: IsoTimestamp): OperationalObject => ({
  id: objectIdSchema.parse(thing.id),
  kind: thing.as === TASK ? 'facility' : 'mobile_entity',
  pluginId: sharedPlacePluginId,
  label: thing.label ?? thing.id,
  lifecycle: 'active',
  revision: 0,
  spatial: { position: { point: geoPointFromLonLat(...thing.at!), observedAt: at }, frame: { kind: 'wgs84' } },
  operational: { status: 'active', priority: 'low', mode: 'simulated' },
  alerts: [],
  provenance: { source: 'simulator', adapterId: sharedPlaceRuntimeId, externalId: thing.id },
  timestamps: { createdAt: at, updatedAt: at },
  pluginData: thing.as === TASK ? placeTaskSchema.parse(thing.inForce) : placeMachineSchema.parse(thing.inForce),
})

export const sharedPlacePlugin: WorldPlugin = {
  ...sharedPlacePluginView,
  inspectionReferences: () => [],
  knowledge: { wikiRefs: [{ name: 'Shared place knowledge', url: '/wiki?path=world%2Fplugins%2Fshared-place%2Findex.md' }] },
  sceneConfigSchema: sharedPlaceConfigSchema,
  components: [join(import.meta.dir, 'place-library')],
  plays: { [MACHINE]: { as: MACHINE, at: true, settings: machineSettings }, [TASK]: { as: TASK, at: true, settings: placeTaskSchema } },
  scene: { make: (thing, context) => ({ objects: [placeObject(thing, context.at)] }), config: () => ({}) },
  guide: {
    beforeStart: 'A machine is a part of place-machine: place names the shared place, machine its name there, and at is where it stands until the place is heard. A part of place-task gives the people there something to do: the carrier brings so many tonnes to within withinM metres of its at, in so many minutes. A scene shows one place and has at most one task. Which places and machines there are is the program\'s own.',
    liveChanges: 'Nothing is told to a machine from here: people drive it in the 3D page (world.shared-place.view gives its address).',
    needsArranging: 'Adding or taking away a machine changes the scene\'s arrangement and takes effect when it begins again. The place itself goes on: a Reset of the scene begins the task anew, but does not put the machines or the ground back.',
    judging: 'Judge by the task\'s object, which holds what was brought, the time spent and how long each machine moved, stood and had no driver, and by the machines\' objects, which go on changing while the scene is paused.',
  },
}
