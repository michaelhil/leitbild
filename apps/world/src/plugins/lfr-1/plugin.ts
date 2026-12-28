// The laws of this plant (its model, its rules and what computes it) lie with the engine that computes them, in
// engines/lead-plant/laws, and this old page reads them from there. It is the one named exception to "no old code imports the move's
// folders" (AGENTS.md): the plant has one set of laws, and what is added to them for the new page need not wait for the day the old page
// is removed (the move's decision 117, with the owner's yes of 28 December 2026). It ends on the removal day, with this folder.
import { join } from 'node:path'
import { z } from 'zod'
import { geoPointFromLonLat, objectIdSchema, type PluginId } from '../../core/model/index.ts'
import type { WorldPlugin } from '../../core/plugins/protocol.ts'
import { lfrObservationIds } from './capabilities.ts'
import { compileLfr } from '../../engines/lead-plant/laws/definition.ts'
import { lfrCategoryId, lfrEventId, lfrEvents, lfrPluginId, lfrStarts, startingProjection } from '../../engines/lead-plant/laws/model.ts'
import { plantRecordingProfiles, recordedPlantVariables } from '../../engines/lead-plant/laws/plant-kit.ts'
import { lfrAdapterId } from '../../engines/lead-plant/laws/sim/constants.ts'
import { lfrPluginView } from './ui-plugin.ts'

const startSchema = z.enum(lfrStarts).describe('Where it starts: at full power, or on the third day after a trip, with the lead held warm')

/** LFR-01 on the server: its view, how a scene makes a unit, and what of it is recorded and observed. */
export const lfrPlugin: WorldPlugin = {
  ...lfrPluginView,
  inspectionReferences: () => [],
  sceneConfigSchema: z.object({}).strict(),
  components: [join(import.meta.dir, 'lfr-1-library')],
  plays: { 'lfr-1-plant': { as: 'plant', at: true, settings: z.object({ start: startSchema.optional() }).strict() } },
  // What an event of a scene can tell a unit: whatever an instructor can let happen to it.
  answers: { tells: (_, roles) => roles.includes('lfr-1-plant') ? lfrEvents.map(({ id }) => id) : undefined },
  guide: {
    beforeStart: 'An LFR-01 unit is a part of lfr-01 with a place. It starts at full power, or, with start set to third-day, three days after a trip by hand: shut down, with the lead held at about 400 °C.',
    liveChanges: 'While the scene plays, a person or an agent works the unit\'s controls (world.lfr-1.control.write) and resets a trip (world.lfr-1.trip.reset). A person lets something happen to it from LFR-01 controls (world.lfr-1.event.cause), and an event of the scene tells it the same by name.',
    needsArranging: 'Where the unit stands is part of the scene\'s arrangement.',
    judging: 'Judge a play by the alarms the unit shows (world.lfr-1.alarms.status) and by its recorded values (world.scene.history-series.list).',
  },
  knowledge: { wikiRefs: [{ name: 'LFR-01 knowledge', url: '/wiki?path=world%2Fplugins%2Flfr-1%2Findex.md' }] },
  recording: {
    profiles: plantRecordingProfiles,
    estimateSeries: (objects, profileId) => objects.reduce((sum, object) => sum + recordedPlantVariables(compileLfr(String(object.id)), profileId).length, 0),
  },
  observation: {
    categories: [lfrCategoryId],
    declarations: lfrObservationIds.declarations,
    read: lfrObservationIds.read,
    topology: { family: 'flow', capability: lfrObservationIds.topology },
  },
  scene: {
    make: (thing, context) => {
      if (thing.at === undefined) throw new Error(`LFR-01 unit ${thing.id} has no place on the map`)
      return { objects: [{
        id: objectIdSchema.parse(thing.id),
        kind: 'facility',
        pluginId: lfrPluginId as PluginId,
        label: thing.label ?? 'LFR-01',
        lifecycle: 'active',
        revision: 0,
        spatial: { position: { point: geoPointFromLonLat(thing.at[0], thing.at[1]), observedAt: context.at, staleAfterMs: 60_000 }, frame: { kind: 'wgs84' } },
        operational: { status: 'initializing', priority: 'normal', mode: 'simulated' },
        alerts: [],
        provenance: { source: 'simulator', adapterId: lfrAdapterId, externalId: thing.id },
        timestamps: { createdAt: context.at, updatedAt: context.at },
        pluginData: { type: lfrPluginId, ...(thing.inForce.start === undefined ? {} : { start: startSchema.parse(thing.inForce.start) }), projection: startingProjection },
      }] }
    },
    act: (act, thing) => thing !== undefined && 'tell' in act ? act.with !== undefined ? `${act.tell} takes nothing with it` : { capabilityId: lfrEventId, input: { plantId: thing.id, event: act.tell } } : undefined,
  },
}
