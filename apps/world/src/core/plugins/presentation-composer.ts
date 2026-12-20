import type { IsoTimestamp, OperationalObject } from '../model/index.ts'
import type {
  PluginObjectPresentation,
  PluginObjectPresentationTier,
} from './protocol.ts'
import type { ActivePluginViews } from './active-views.ts'

export interface PluginPresentationComposerContext {
  readonly plugin: ActivePluginViews | null
  readonly objects: ReadonlyArray<OperationalObject>
  readonly currentTime?: IsoTimestamp
  /** The roles the screen shows in a role scene (`PluginObjectPresentationContext.seenRoleIds`). */
  readonly seenRoleIds?: ReadonlyArray<string>
}

export interface PluginPresentationRequest {
  readonly tier?: PluginObjectPresentationTier
}

export interface PluginPresentationTierDiagnostics {
  readonly calls: number
  readonly cacheHits: number
  readonly cacheMisses: number
  readonly totalMissDurationMs: number
  readonly worstMissDurationMs: number
}

export interface PluginPresentationDiagnosticsSnapshot {
  readonly contextKey: string
  readonly cacheSize: number
  readonly tiers: Readonly<Record<PluginObjectPresentationTier, PluginPresentationTierDiagnostics>>
}

export interface PluginPresentationComposer {
  readonly present: (object: OperationalObject, request?: PluginPresentationRequest) => PluginObjectPresentation
  readonly diagnostics: () => PluginPresentationDiagnosticsSnapshot
  readonly reset: () => void
}

export interface PluginPresentationComposerConfig {
  readonly getContext: () => PluginPresentationComposerContext
  readonly nowMs?: () => number
}

type MutableTierDiagnostics = {
  calls: number
  cacheHits: number
  cacheMisses: number
  totalMissDurationMs: number
  worstMissDurationMs: number
}

const emptyTierDiagnostics = (): MutableTierDiagnostics => ({
  calls: 0,
  cacheHits: 0,
  cacheMisses: 0,
  totalMissDurationMs: 0,
  worstMissDurationMs: 0,
})

const createDiagnostics = (): Record<PluginObjectPresentationTier, MutableTierDiagnostics> => ({
  summary: emptyTierDiagnostics(),
  map: emptyTierDiagnostics(),
  detail: emptyTierDiagnostics(),
})

const snapshotDiagnostics = (
  diagnostics: Record<PluginObjectPresentationTier, MutableTierDiagnostics>,
): Record<PluginObjectPresentationTier, PluginPresentationTierDiagnostics> => ({
  summary: { ...diagnostics.summary },
  map: { ...diagnostics.map },
  detail: { ...diagnostics.detail },
})

const contextKeyFor = (
  context: PluginPresentationComposerContext,
): string => `${context.plugin?.pluginIds.join(',') ?? 'no-plugin'}:${context.currentTime ?? 'no-time'}:${context.seenRoleIds?.join(',') ?? 'all-roles'}`

const objectsForPluginLookup = (
  objects: ReadonlyArray<OperationalObject>,
): ((pluginId: string) => ReadonlyArray<OperationalObject>) => {
  const byPluginId = new Map<string, OperationalObject[]>()
  for (const object of objects) {
    const list = byPluginId.get(object.pluginId) ?? []
    list.push(object)
    byPluginId.set(object.pluginId, list)
  }
  return pluginId => byPluginId.get(pluginId) ?? []
}

export const createPluginPresentationComposer = (
  config: PluginPresentationComposerConfig,
): PluginPresentationComposer => {
  const nowMs = config.nowMs ?? (() => performance.now())
  const cache = new Map<string, PluginObjectPresentation>()
  const diagnostics = createDiagnostics()
  let cacheObjects: ReadonlyArray<OperationalObject> | null = null
  let cacheContextKey = ''
  let objectsForPlugin: ((pluginId: string) => ReadonlyArray<OperationalObject>) = () => []

  const reset = (): void => {
    cache.clear()
    cacheObjects = null
    cacheContextKey = ''
    objectsForPlugin = () => []
    for (const tier of Object.keys(diagnostics) as PluginObjectPresentationTier[]) {
      Object.assign(diagnostics[tier], emptyTierDiagnostics())
    }
  }

  const syncContext = (
    context: PluginPresentationComposerContext,
  ): string => {
    const contextKey = contextKeyFor(context)
    if (cacheObjects !== context.objects || cacheContextKey !== contextKey) {
      cache.clear()
      cacheObjects = context.objects
      cacheContextKey = contextKey
      objectsForPlugin = objectsForPluginLookup(context.objects)
    }
    return contextKey
  }

  return {
    present: (object, request = {}) => {
      const context = config.getContext()
      if (!context.plugin) throw new Error('scene plugins are not loaded')
      syncContext(context)
      const tier = request.tier ?? 'summary'
      const tierDiagnostics = diagnostics[tier]
      tierDiagnostics.calls += 1
      const key = `${object.id}:${object.revision}:${tier}`
      const cached = cache.get(key)
      if (cached) {
        tierDiagnostics.cacheHits += 1
        return cached
      }
      tierDiagnostics.cacheMisses += 1
      const startedAtMs = nowMs()
      try {
        const presentation = context.plugin.presentation.presentObject(object, {
          objects: context.objects,
          objectsForPlugin,
          tier,
          ...(context.currentTime === undefined ? {} : { currentTime: context.currentTime }),
          ...(context.seenRoleIds === undefined ? {} : { seenRoleIds: context.seenRoleIds }),
        })
        cache.set(key, presentation)
        return presentation
      } finally {
        const durationMs = nowMs() - startedAtMs
        tierDiagnostics.totalMissDurationMs += durationMs
        tierDiagnostics.worstMissDurationMs = Math.max(tierDiagnostics.worstMissDurationMs, durationMs)
      }
    },
    diagnostics: () => ({
      contextKey: cacheContextKey,
      cacheSize: cache.size,
      tiers: snapshotDiagnostics(diagnostics),
    }),
    reset,
  }
}
