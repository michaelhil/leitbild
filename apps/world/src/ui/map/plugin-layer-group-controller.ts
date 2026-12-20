import type { Map as MapLibreMap } from 'maplibre-gl'
import { layerIdsMatching } from '../../core/plugins/layer-id-glob.ts'
import type { PluginMapLayerGroup } from '../../core/plugins/protocol.ts'

// Plugin-rail-driven map layer visibility.
//
// Given the active plugin(s) and a visibility state (group id → boolean), the
// controller walks every registered MapLibre layer id, picks the ones matching
// each group's `layerIdPattern`, and calls `setLayoutProperty(id, 'visibility',
// ...)`. Toggles arriving before a layer exists are buffered; the controller
// re-applies on every call so a fresh registration picks up the right state.
//
// See ADR 0023.

export interface PluginLayerGroupController {
  /** Replace visibility state and apply to the map immediately. */
  readonly apply: (visibility: Readonly<Record<string, boolean>>) => void
  /** All groups exposed by the active plugins, in plugin-declaration order. */
  readonly groups: ReadonlyArray<PluginMapLayerGroup>
  /** Default visibility derived from `defaultVisible` on each group. */
  readonly defaults: Readonly<Record<string, boolean>>
}

const allLayerIds = (map: MapLibreMap): string[] => {
  const style = map.getStyle()
  const layers = style?.layers ?? []
  return layers.map(l => l.id)
}

const safeSetVisibility = (map: MapLibreMap, layerId: string, visible: boolean): void => {
  try {
    if (!map.getLayer(layerId)) return
    map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none')
  } catch (err) {
    console.warn(`plugin-layer-group: setLayoutProperty failed for ${layerId} —`, err)
  }
}

export const createPluginLayerGroupControllerFromGroups = (config: {
  readonly map: MapLibreMap
  readonly groups: ReadonlyArray<PluginMapLayerGroup>
}): PluginLayerGroupController => {
  const groups = config.groups
  const defaults: Record<string, boolean> = {}
  for (const g of groups) defaults[g.id] = g.defaultVisible

  return {
    groups,
    defaults,
    apply: (visibility) => {
      const ids = allLayerIds(config.map)
      for (const group of groups) {
        const visible = visibility[group.id] ?? group.defaultVisible
        const matches = layerIdsMatching(ids, group.layerIdPattern)
        for (const layerId of matches) safeSetVisibility(config.map, layerId, visible)
      }
    },
  }
}

