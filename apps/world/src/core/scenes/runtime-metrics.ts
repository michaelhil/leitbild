import type { SceneId, IsoTimestamp } from '../model/index.ts'

export interface SceneRuntimeMetricsSnapshot {
  readonly sceneId: SceneId
  readonly createdAt: IsoTimestamp
  readonly closedAt?: IsoTimestamp
  readonly pluginEmissions: {
    readonly count: number
    readonly totalEvents: number
    readonly maxEventsPerEmission: number
    readonly lastRuntimeId?: string
    readonly lastEventCount: number
    readonly lastEmittedAt?: IsoTimestamp
  }
  readonly publishedEvents: {
    readonly batchCount: number
    readonly totalEvents: number
    readonly durableEvents: number
    readonly projectedEvents: number
    readonly maxEventsPerBatch: number
  }
  readonly persistence: {
    readonly snapshotSaveCount: number
    readonly snapshotSaveFailureCount: number
    readonly snapshotSaveTotalMs: number
    readonly lastSnapshotSaveMs: number
    readonly lastSnapshotSavedAt?: IsoTimestamp
    readonly immediateSnapshotSaveCount: number
    readonly projectedSnapshotScheduleCount: number
    readonly projectedSnapshotFlushCount: number
  }
}

export interface SceneRuntimeMetricsRecorder {
  readonly recordPluginEmission: (runtimeId: string, eventCount: number, emittedAt: IsoTimestamp) => void
  readonly recordPublishedEvents: (config: {
    readonly eventCount: number
    readonly durableEventCount: number
    readonly projectedEventCount: number
  }) => void
  readonly recordSnapshotSave: (durationMs: number, savedAt: IsoTimestamp) => void
  readonly recordSnapshotSaveFailure: () => void
  readonly recordImmediateSnapshotSave: () => void
  readonly recordProjectedSnapshotScheduled: () => void
  readonly recordProjectedSnapshotFlushed: () => void
  readonly markClosed: (closedAt: IsoTimestamp) => void
  readonly snapshot: () => SceneRuntimeMetricsSnapshot
}

const roundMetricMs = (value: number): number =>
  Math.round(value * 10) / 10

export const createSceneRuntimeMetricsRecorder = (config: {
  readonly sceneId: SceneId
  readonly createdAt: IsoTimestamp
}): SceneRuntimeMetricsRecorder => {
  let closedAt: IsoTimestamp | undefined
  let pluginEmissionCount = 0
  let pluginEmissionTotalEvents = 0
  let pluginEmissionMaxEvents = 0
  let pluginEmissionLastRuntimeId: string | undefined
  let pluginEmissionLastEventCount = 0
  let pluginEmissionLastEmittedAt: IsoTimestamp | undefined
  let publishedBatchCount = 0
  let publishedTotalEvents = 0
  let publishedDurableEvents = 0
  let publishedProjectedEvents = 0
  let publishedMaxEventsPerBatch = 0
  let snapshotSaveCount = 0
  let snapshotSaveFailureCount = 0
  let snapshotSaveTotalMs = 0
  let lastSnapshotSaveMs = 0
  let lastSnapshotSavedAt: IsoTimestamp | undefined
  let immediateSnapshotSaveCount = 0
  let projectedSnapshotScheduleCount = 0
  let projectedSnapshotFlushCount = 0

  return {
    recordPluginEmission: (runtimeId, eventCount, emittedAt): void => {
      pluginEmissionCount += 1
      pluginEmissionTotalEvents += eventCount
      pluginEmissionMaxEvents = Math.max(pluginEmissionMaxEvents, eventCount)
      pluginEmissionLastRuntimeId = runtimeId
      pluginEmissionLastEventCount = eventCount
      pluginEmissionLastEmittedAt = emittedAt
    },
    recordPublishedEvents: ({ eventCount, durableEventCount, projectedEventCount }): void => {
      publishedBatchCount += 1
      publishedTotalEvents += eventCount
      publishedDurableEvents += durableEventCount
      publishedProjectedEvents += projectedEventCount
      publishedMaxEventsPerBatch = Math.max(publishedMaxEventsPerBatch, eventCount)
    },
    recordSnapshotSave: (durationMs, savedAt): void => {
      snapshotSaveCount += 1
      snapshotSaveTotalMs += durationMs
      lastSnapshotSaveMs = durationMs
      lastSnapshotSavedAt = savedAt
    },
    recordSnapshotSaveFailure: (): void => {
      snapshotSaveFailureCount += 1
    },
    recordImmediateSnapshotSave: (): void => {
      immediateSnapshotSaveCount += 1
    },
    recordProjectedSnapshotScheduled: (): void => {
      projectedSnapshotScheduleCount += 1
    },
    recordProjectedSnapshotFlushed: (): void => {
      projectedSnapshotFlushCount += 1
    },
    markClosed: (nextClosedAt): void => {
      closedAt = nextClosedAt
    },
    snapshot: (): SceneRuntimeMetricsSnapshot => ({
      sceneId: config.sceneId,
      createdAt: config.createdAt,
      ...(closedAt === undefined ? {} : { closedAt }),
      pluginEmissions: {
        count: pluginEmissionCount,
        totalEvents: pluginEmissionTotalEvents,
        maxEventsPerEmission: pluginEmissionMaxEvents,
        ...(pluginEmissionLastRuntimeId === undefined ? {} : { lastRuntimeId: pluginEmissionLastRuntimeId }),
        lastEventCount: pluginEmissionLastEventCount,
        ...(pluginEmissionLastEmittedAt === undefined ? {} : { lastEmittedAt: pluginEmissionLastEmittedAt }),
      },
      publishedEvents: {
        batchCount: publishedBatchCount,
        totalEvents: publishedTotalEvents,
        durableEvents: publishedDurableEvents,
        projectedEvents: publishedProjectedEvents,
        maxEventsPerBatch: publishedMaxEventsPerBatch,
      },
      persistence: {
        snapshotSaveCount,
        snapshotSaveFailureCount,
        snapshotSaveTotalMs: roundMetricMs(snapshotSaveTotalMs),
        lastSnapshotSaveMs: roundMetricMs(lastSnapshotSaveMs),
        ...(lastSnapshotSavedAt === undefined ? {} : { lastSnapshotSavedAt }),
        immediateSnapshotSaveCount,
        projectedSnapshotScheduleCount,
        projectedSnapshotFlushCount,
      },
    }),
  }
}
