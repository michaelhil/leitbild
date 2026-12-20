import type { GeoJsonPolygon, IsoTimestamp } from '../../core/model/index.ts'
import type { PluginMapFeature } from '../../core/plugins/protocol.ts'
import type { MapPerformanceDiagnostics } from './map-performance-diagnostics.ts'
import type { MapRuntimeHandle } from './types.ts'

export interface PluginOverlayControllerRefreshContext {
  readonly viewport: GeoJsonPolygon
  readonly zoom: number
  readonly currentTime?: IsoTimestamp
  readonly signal?: AbortSignal
}

export interface PluginOverlayControllerConfig {
  readonly getRuntime: () => MapRuntimeHandle | null
  readonly getViewport: () => GeoJsonPolygon | null
  readonly getCurrentTime: () => IsoTimestamp | undefined
  readonly getSourceRevisionKey: () => string
  /** Actual viewport demand; covered/hidden maps retain data but request nothing. */
  readonly active: () => boolean
  readonly enabled: () => boolean
  readonly loadFeatures: (context: PluginOverlayControllerRefreshContext) => Promise<ReadonlyArray<PluginMapFeature>>
  readonly setFeatures: (features: ReadonlyArray<PluginMapFeature>) => void
  readonly onError: (message: string) => void
  readonly performanceDiagnostics: MapPerformanceDiagnostics
  readonly refreshIntervalMs?: number
}

export interface PluginOverlayController {
  readonly refresh: () => Promise<void>
  readonly syncEnabled: () => void
  readonly setCameraGestureActive: (active: boolean) => void
  readonly abort: (reason: string) => void
  readonly destroy: () => void
}

const defaultRefreshIntervalMs = 2_000

const roundedKey = (value: number, digits: number): string =>
  value.toFixed(digits)

const viewportKeyFor = (
  viewport: GeoJsonPolygon,
  zoom: number,
): string => {
  const coordinates = viewport.coordinates.flatMap(ring => ring)
  const west = Math.min(...coordinates.map(coordinate => coordinate[0]))
  const east = Math.max(...coordinates.map(coordinate => coordinate[0]))
  const south = Math.min(...coordinates.map(coordinate => coordinate[1]))
  const north = Math.max(...coordinates.map(coordinate => coordinate[1]))
  const digits = zoom < 7 ? 2 : zoom < 10 ? 3 : 4
  return [
    roundedKey(west, digits),
    roundedKey(south, digits),
    roundedKey(east, digits),
    roundedKey(north, digits),
  ].join(',')
}

const timeBucketKey = (time: IsoTimestamp | undefined): string => {
  if (!time) return 'none'
  const epochMs = Date.parse(time)
  if (!Number.isFinite(epochMs)) return String(time)
  return String(Math.floor(epochMs / 2_000))
}

const requestKeyFor = (config: {
  readonly viewport: GeoJsonPolygon
  readonly zoom: number
  readonly currentTime?: IsoTimestamp
  readonly sourceRevisionKey: string
}): string => [
  viewportKeyFor(config.viewport, config.zoom),
  String(Math.floor(config.zoom * 4) / 4),
  timeBucketKey(config.currentTime),
  // Evidence expiry and other wall-clock presentation can change while simulation time is paused.
  String(Math.floor(Date.now() / 60000)),
  config.sourceRevisionKey,
].join('|')

export const createPluginOverlayController = (
  config: PluginOverlayControllerConfig,
): PluginOverlayController => {
  let refreshInterval: ReturnType<typeof setInterval> | null = null
  let requestSerial = 0
  let requestInFlight = false
  let refreshQueued = false
  let abortController: AbortController | null = null
  let requestKey: string | null = null
  let cacheKey: string | null = null
  let cameraGestureActive = false
  let featuresApplied = false
  let disabledReadyReported = false
  let enabledActive = false

  const stopAutoRefresh = (): void => {
    if (refreshInterval === null) return
    clearInterval(refreshInterval)
    refreshInterval = null
  }

  const clearFeatures = (): void => {
    if (!featuresApplied && disabledReadyReported) return
    const runtime = config.getRuntime()
    if (!featuresApplied && !runtime) return
    config.setFeatures([])
    featuresApplied = false
    cacheKey = null
    requestKey = null
    runtime?.reportDiagnosticPhase({
      phase: 'operational-static',
      status: 'ready',
      message: 'No plugin area features active',
      details: [],
    })
    disabledReadyReported = Boolean(runtime)
  }

  const abort = (reason: string): void => {
    refreshQueued = false
    if (!abortController) return
    requestSerial += 1
    const pending = abortController
    abortController = null
    requestKey = null
    requestInFlight = false
    pending.abort(new Error(reason))
  }

  const refresh = async (): Promise<void> => {
    if (!config.enabled()) {
      clearFeatures()
      return
    }
    if (!config.active()) return
    const runtime = config.getRuntime()
    const viewport = config.getViewport()
    if (!runtime || !viewport) return
    disabledReadyReported = false
    const zoom = runtime.map.getZoom()
    const currentTime = config.getCurrentTime()
    const nextRequestKey = requestKeyFor({
      viewport,
      zoom,
      sourceRevisionKey: config.getSourceRevisionKey(),
      ...(currentTime === undefined ? {} : { currentTime }),
    })
    if (cacheKey === nextRequestKey) return
    if (requestInFlight) {
      if (requestKey === nextRequestKey) return
      refreshQueued = true
      return
    }

    const serial = ++requestSerial
    const nextAbortController = new AbortController()
    abortController = nextAbortController
    requestKey = nextRequestKey
    requestInFlight = true
    runtime.reportDiagnosticPhase({
      phase: 'operational-static',
      status: 'running',
      message: 'Refreshing plugin area features',
      details: [
        { label: 'Zoom', value: zoom.toFixed(2) },
      ],
    })
    try {
      const features = await config.performanceDiagnostics.measureAsync(
        'operational-static',
        'pluginOverlay.loadFeatures',
        async () => config.loadFeatures({
          viewport,
          zoom,
          signal: nextAbortController.signal,
          ...(currentTime === undefined ? {} : { currentTime }),
        }),
        { zoom: Number(zoom.toFixed(2)) },
      )
      if (serial !== requestSerial || !config.active()) return
      config.setFeatures(features)
      featuresApplied = features.length > 0
      cacheKey = nextRequestKey
      runtime.reportDiagnosticPhase({
        phase: 'operational-static',
        status: 'ready',
        message: 'Plugin area features ready',
        details: [
          { label: 'Features', value: String(features.length) },
          { label: 'Zoom', value: zoom.toFixed(2) },
        ],
      })
      } catch (err) {
      if (serial !== requestSerial || !config.active()) return
      const message = err instanceof Error ? err.message : String(err)
      runtime.reportDiagnosticPhase({
        phase: 'operational-static',
        status: 'failed',
        message,
        error: {
          phase: 'operational-static',
          message,
          recoverable: true,
        },
      })
      config.onError(message)
    } finally {
      // An aborted provider may settle after a newer request has started.
      // Its finally block owns none of that newer request's state.
      if (abortController === nextAbortController) {
        abortController = null
        requestKey = null
        requestInFlight = false
        if (refreshQueued) {
          refreshQueued = false
          setTimeout(() => { void refresh() }, 0)
        }
      }
    }
  }

  const startAutoRefresh = (): void => {
    if (refreshInterval !== null) return
    refreshInterval = setInterval(() => {
      if (!config.enabled() || !config.active() || cameraGestureActive) return
      void refresh()
    }, config.refreshIntervalMs ?? defaultRefreshIntervalMs)
  }

  return {
    refresh,
    syncEnabled: () => {
      if (!config.enabled()) {
        enabledActive = false
        abort('plugin area features disabled')
        stopAutoRefresh()
        clearFeatures()
        return
      }
      if (!config.active()) {
        enabledActive = false
        abort('plugin area viewport suspended')
        stopAutoRefresh()
        return
      }
      const firstEnable = !enabledActive
      enabledActive = true
      startAutoRefresh()
      if (firstEnable || (!requestInFlight && cacheKey === null)) void refresh()
    },
    setCameraGestureActive: active => {
      cameraGestureActive = active
    },
    abort,
    destroy: () => {
      stopAutoRefresh()
      abort('plugin overlay controller was destroyed')
      requestInFlight = false
      refreshQueued = false
      cacheKey = null
      requestKey = null
      cameraGestureActive = false
      featuresApplied = false
      disabledReadyReported = false
      enabledActive = false
    },
  }
}
