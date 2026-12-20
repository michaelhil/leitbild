import type { SceneId, ObjectId, OperationalObject, SceneExecutionState, SimulationClockState } from '../../core/model/index.ts'
import type { StartupStepId } from '../startup.ts'
import type { SceneResponse } from '../types.ts'

export interface ControlSurfaceSnapshotStartupConfig {
  readonly response: SceneResponse
  readonly startStep: (id: StartupStepId) => void
  readonly completeStep: (id: StartupStepId) => void
  readonly setActiveStartupStep: (id: StartupStepId) => void
  readonly setSceneId: (id: SceneId) => void
  readonly setObjects: (objects: OperationalObject[]) => void
  readonly setSceneState: (state: SceneExecutionState | undefined) => void
  readonly setClock: (clock: SimulationClockState | undefined) => void
  readonly setExpectedRealtimePreparedId: (preparedId: string) => void
  readonly setSelectedControllerId: (id: ObjectId | null) => void
  /** The controller this screen starts with selected among a snapshot's objects, if any. */
  readonly startingControllerId: (objects: ReadonlyArray<OperationalObject>) => ObjectId | null
  readonly setSeenRevisions: (seen: Map<string, number>) => void
  readonly setSnapshotReady: (ready: boolean) => void
  readonly loadSurfaceForScene: (preparedId: string) => Promise<void>
  readonly completeObjectsWhenReady: () => Promise<void>
  readonly connectRealtime: (id: SceneId) => void
}

export const completeControlSurfaceStartupFromSnapshot = async (
  config: ControlSurfaceSnapshotStartupConfig,
): Promise<void> => {
  const snapshot = config.response.snapshot
  config.completeStep('scene')
  config.setActiveStartupStep('snapshot')
  config.startStep('snapshot')
  config.setSceneId(config.response.id)
  config.setObjects([...snapshot.objects])
  config.setSceneState(snapshot.scene)
  config.setClock(snapshot.clock)
  if (!snapshot.scene?.preparedId) throw new Error('scene snapshot is missing scene state')
  config.setExpectedRealtimePreparedId(snapshot.scene.preparedId)
  config.setSelectedControllerId(config.startingControllerId(snapshot.objects))
  config.setSeenRevisions(new Map(snapshot.objects.map(object => [object.id, object.revision])))
  config.setSnapshotReady(true)
  config.completeStep('snapshot')
  config.setActiveStartupStep('realtime')
  config.connectRealtime(config.response.id)
  config.setActiveStartupStep('map')
  config.startStep('map')
  await config.loadSurfaceForScene(snapshot.scene.preparedId)
  config.setActiveStartupStep('objects')
  await config.completeObjectsWhenReady()
}
