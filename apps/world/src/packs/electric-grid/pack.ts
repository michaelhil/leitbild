import type { WorldPack } from '../../core/packs/protocol.ts'
import { electricGridPackConfigSchema } from './config.ts'
import { gridModelCatalogEntry } from './definition-refs.ts'
import { electricGridRecordingProfiles, gridRecordingSeriesCount } from './recording.ts'
import { electricGridPackDataSchema } from './model.ts'
import { electricGridScenarioSupport } from './scenario.ts'
import { electricGridPackView } from './ui-pack.ts'
import { gridObservationDeclarationsQuery } from './observation/declarations.ts'
import { gridObservationReadQuery } from './observation/read.ts'
import { gridObservationTopologyQuery } from './observation/topology.ts'
import { describeElectricGridPhysicalTargets } from './physical-targets.ts'
import { electricGridAnswers, electricGridPlays } from './form-answers.ts'

export const electricGridPack: WorldPack = {
  inspectionReferences: () => [],
  ...electricGridPackView,
  physicalTargets: describeElectricGridPhysicalTargets,
  scenarioConfigSchema: electricGridPackConfigSchema,
  referenceData: { builders: [], datasetIds: electricGridPackView.referenceData?.datasetIds ?? [] },
  guide: {
    beforeStart: "A grid is a part of a grid component. Set start (the operating point it starts at), automation, and start-overrides only to set that operating point's values otherwise; the load and generation-availability scales are plain multipliers. A plant joins a grid at a connection point the grid publishes.",
    liveChanges: "While the scene plays, tell a grid (to) one of its commands: breakers, dispatch, storage, load and automation, as its model has them (world.electric-grid.* gives their inputs). They change its state, never its model or the operating point it began at.",
    needsArranging: "Changing a grid's component, start, start-overrides or automation, or what joins it, changes the scene's arrangement and takes effect when it begins again; a restored scene keeps its grids' models and saved state.",
  },
  recording: { profiles: electricGridRecordingProfiles, estimateSeries: (objects, profileId) => objects.reduce((sum, object) => {
    const data = electricGridPackDataSchema.parse(object.packData)
    return sum + gridRecordingSeriesCount(gridModelCatalogEntry(data.model.ref).assetCounts, profileId)
  }, 0) },
  scenario: electricGridScenarioSupport,
  plays: electricGridPlays,
  answers: electricGridAnswers,
  observation: {
    categories: ['electric-grids'], declarations: gridObservationDeclarationsQuery.capability.id, read: gridObservationReadQuery.capability.id,
    topology: { family: 'network', capability: gridObservationTopologyQuery.capability.id },
  },
}
