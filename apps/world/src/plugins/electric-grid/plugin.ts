import type { WorldPlugin } from '../../core/plugins/protocol.ts'
import { electricGridPluginConfigSchema } from '../../engines/grid/laws/config.ts'
import { gridModelCatalogEntry } from '../../engines/grid/laws/definition-refs.ts'
import { electricGridRecordingProfiles, gridRecordingSeriesCount } from './recording.ts'
import { electricGridPluginDataSchema } from '../../engines/grid/laws/model.ts'
import { electricGridSceneSupport } from './scene.ts'
import { electricGridPluginView } from './ui-plugin.ts'
import { gridObservationDeclarationsQuery } from './observation/declarations.ts'
import { gridObservationReadQuery } from './observation/read.ts'
import { gridObservationTopologyQuery } from './observation/topology.ts'
import { describeElectricGridPhysicalTargets } from './physical-targets.ts'
import { electricGridAnswers, electricGridPlays } from './form-answers.ts'

export const electricGridPlugin: WorldPlugin = {
  inspectionReferences: () => [],
  ...electricGridPluginView,
  physicalTargets: describeElectricGridPhysicalTargets,
  sceneConfigSchema: electricGridPluginConfigSchema,
  referenceData: { builders: [], datasetIds: electricGridPluginView.referenceData?.datasetIds ?? [] },
  guide: {
    beforeStart: "A grid is a part of a grid component. Set start (the operating point it starts at), automation, and start-overrides only to set that operating point's values otherwise; the load and generation-availability scales are plain multipliers. A plant joins a grid at a connection point the grid publishes.",
    liveChanges: "While the scene plays, tell a grid (to) one of its commands: breakers, dispatch, storage, load and automation, as its model has them (world.electric-grid.* gives their inputs). They change its state, never its model or the operating point it began at.",
    needsArranging: "Changing a grid's component, start, start-overrides or automation, or what joins it, changes the scene's arrangement and takes effect when it begins again; a restored scene keeps its grids' models and saved state.",
    judging: "Judge a play by world.electric-grid.alarms.list, each alarm raised at its scene time, by the history the scene records (world.scene.history-series.list and history-samples.read), such as the lowest frequency of the play, and by world.electric-grid.islands.list for what was split off.",
  },
  knowledge: { wikiRefs: [{ name: 'Electric grid knowledge', url: '/wiki?path=world%2Fplugins%2Felectric-grid%2Findex.md' }] },
  recording: { profiles: electricGridRecordingProfiles, estimateSeries: (objects, profileId) => objects.reduce((sum, object) => {
    const data = electricGridPluginDataSchema.parse(object.pluginData)
    return sum + gridRecordingSeriesCount(gridModelCatalogEntry(data.model.ref).assetCounts, profileId)
  }, 0) },
  scene: electricGridSceneSupport,
  plays: electricGridPlays,
  answers: electricGridAnswers,
  observation: {
    categories: ['electric-grids'], declarations: gridObservationDeclarationsQuery.capability.id, read: gridObservationReadQuery.capability.id,
    topology: { family: 'network', capability: gridObservationTopologyQuery.capability.id },
  },
}
