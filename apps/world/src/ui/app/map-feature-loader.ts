import type { SceneId, GeoJsonPolygon, IsoTimestamp, OperationalObject } from '../../core/model/index.ts'
import { pluginMapFeatureSchema, type PluginMapFeature, type PluginMapFeatureQuery, type PluginObjectPresentationContext } from '../../core/plugins/protocol.ts'
import type { ActivePluginViews } from '../../core/plugins/active-views.ts'
import { querySceneCapability, type SceneRequestOptions } from '../scene-client.ts'

export interface MapFeatureLoaderContext {
  readonly viewport: GeoJsonPolygon
  readonly zoom: number
  readonly currentTime?: IsoTimestamp
  readonly signal?: AbortSignal
}

export interface MapFeatureRuntimeConfig {
  readonly plugin: () => ActivePluginViews | null
  readonly objects: () => ReadonlyArray<OperationalObject>
  readonly sceneId: () => SceneId | null
  readonly currentTime: () => IsoTimestamp | undefined
  /**
   * The roles the screen shows plugins in a role scene (the role dialog's See
   * boxes), or null in open mode. A plugin's map features receive it as its
   * object presentation does, so what a screen does not see stays off the
   * map in every layer a plugin draws.
   */
  readonly seenRoleIds: () => ReadonlyArray<string> | null
  /**
   * The object the map selects, or null. Only the map feature hooks of a
   * Plugin that declares `mapFeaturesFollowSelection` receive it.
   */
  readonly selectedObjectId: () => string | null
  /**
   * The revision of the scene data plugins read besides its objects: the World
   * view's per-plugin data revisions in this perspective. A load that changes
   * nothing but the selection keeps the last map-area query results only
   * while it holds.
   */
  readonly dataRevision: () => string
  readonly queryTimeoutMs?: number
  readonly onWarnings?: (messages: ReadonlyArray<string>) => void
  readonly queryCapability?: (
    sceneId: SceneId,
    request: PluginMapFeatureQuery,
    options?: SceneRequestOptions,
  ) => Promise<unknown>
}

const defaultMapFeatureQueryTimeoutMs = 1_500

const mapFeaturesFromQueryResult = (result: unknown): ReadonlyArray<PluginMapFeature> => {
  if (typeof result !== 'object' || result === null || !('features' in result)) {
    throw new Error('plugin map feature query returned no features field')
  }
  const features = (result as { readonly features?: unknown }).features
  if (!Array.isArray(features)) throw new Error('plugin map feature query features field is not an array')
  return features.map((feature, index) => {
    const parsed = pluginMapFeatureSchema.safeParse(feature)
    if (!parsed.success) throw new Error(`plugin map feature query returned invalid feature ${index}: ${parsed.error.message}`)
    return parsed.data as PluginMapFeature
  })
}

const createAbortSignalWithTimeout = (
  parent: AbortSignal | undefined,
  timeoutMs: number,
): { readonly signal: AbortSignal; readonly dispose: () => void } => {
  const controller = new AbortController()
  const timeout = setTimeout(() => {
    controller.abort(new Error(`plugin map feature query timed out after ${timeoutMs}ms`))
  }, timeoutMs)
  const abortFromParent = (): void => {
    controller.abort(parent?.reason)
  }
  parent?.addEventListener('abort', abortFromParent, { once: true })
  if (parent?.aborted) abortFromParent()
  return {
    signal: controller.signal,
    dispose: () => {
      clearTimeout(timeout)
      parent?.removeEventListener('abort', abortFromParent)
    },
  }
}

/**
 * What a load asked the scene for: its map-area requests, over which objects,
 * data revision and selection, and what came back.
 */
interface QueriedLoad {
  readonly key: string
  readonly objects: ReadonlyArray<OperationalObject>
  readonly selectedObjectId: string | null
  readonly results: ReadonlyMap<string, MapQueryResult>
}

interface MapQueryResult {
  readonly features: ReadonlyArray<PluginMapFeature>
  readonly warning?: string
}

/**
 * Loads the active plugins' synchronous features and typed scene queries.
 * A selection change redraws synchronous features and keeps the results of
 * unchanged queries over the same objects, data revision and roles.
 */
export const createMapFeatureLoader = (
  config: MapFeatureRuntimeConfig,
): ((context: MapFeatureLoaderContext) => Promise<ReadonlyArray<PluginMapFeature>>) => {
  let lastQueried: QueriedLoad | null = null
  return async (context: MapFeatureLoaderContext): Promise<ReadonlyArray<PluginMapFeature>> => {
    const currentTime = context.currentTime ?? config.currentTime()
    const seenRoleIds = config.seenRoleIds()
    const selectedObjectId = config.selectedObjectId()
    const objects = config.objects()
    const presentation: PluginObjectPresentationContext = {
      objects,
      map: { viewport: context.viewport, zoom: context.zoom },
      ...(currentTime === undefined ? {} : { currentTime }),
      ...(seenRoleIds === null ? {} : { seenRoleIds }),
      ...(selectedObjectId === null ? {} : { selectedObjectId }),
    }
    const plugin = config.plugin()
    if (!plugin) { lastQueried = null; config.onWarnings?.([]); return [] }
    const syncFeatures = plugin.presentation.mapFeatures?.(presentation) ?? []
    const sceneId = config.sceneId()
    if (!sceneId) { lastQueried = null; config.onWarnings?.([]); return syncFeatures }
    const requests = plugin.presentation.mapFeatureQueries?.(presentation) ?? []
    if (requests.length === 0) { lastQueried = null; config.onWarnings?.([]); return syncFeatures }
    const key = JSON.stringify([sceneId, config.dataRevision(), seenRoleIds])
    const previous = lastQueried
    const reused = previous?.key === key && previous.objects === objects && previous.selectedObjectId !== selectedObjectId ? previous.results : undefined
    const query = config.queryCapability ?? (async (id, request, options) =>
      await querySceneCapability(id, request.capabilityId, request.input, options))
    const timeout = createAbortSignalWithTimeout(
      context.signal,
      config.queryTimeoutMs ?? defaultMapFeatureQueryTimeoutMs,
    )
    try {
      const responses = await Promise.all(requests.map(async (request): Promise<readonly [string, MapQueryResult]> => {
        const requestKey = JSON.stringify(request)
        const known = reused?.get(requestKey)
        if (known !== undefined) return [requestKey, known]
        try {
          const result = await query(sceneId, request, { signal: timeout.signal })
          const truncated = typeof result === 'object' && result !== null && 'truncated' in result && result.truncated === true
          return [requestKey, {
            features: mapFeaturesFromQueryResult(result),
            ...(truncated ? { warning: request.capabilityId + ': map coverage limited; zoom in for more detail.' } : {}),
          }]
        } catch (error) {
          if (context.signal?.aborted) throw error
          if (!config.onWarnings) throw error
          return [requestKey, { features: [], warning: request.capabilityId + ': ' + String(error) }]
        }
      }))
      if (context.signal?.aborted) throw context.signal.reason
      lastQueried = { key, objects, selectedObjectId, results: new Map(responses) }
      config.onWarnings?.(responses.flatMap(([, result]) => result.warning === undefined ? [] : [result.warning]))
      return [...syncFeatures, ...responses.flatMap(([, result]) => result.features)]
    } finally {
      timeout.dispose()
    }
  }
}
