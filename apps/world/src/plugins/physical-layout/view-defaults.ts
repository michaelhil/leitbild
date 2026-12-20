import { physicalSceneInitialVisibleLayers, type PhysicalSceneViewDefaults, type PluginPhysicalSceneDescriptor } from '../../core/plugins/scene.ts'

interface Source {
  readonly elements: ReadonlyArray<{ readonly kind: string; readonly layerId?: string | undefined }>
  readonly routing?: { readonly connections: ReadonlyArray<{ readonly layerId: string }> } | undefined
}
/** Plugin presentation policy follows actual declared conduit-layer references.
 * No plant name, layer caption or globally meaningful layer id is required. */
export const physicalLayoutViewDefaults = (source: Source, layers: PluginPhysicalSceneDescriptor['layers']): PhysicalSceneViewDefaults => {
  const visibleLayerIds = [...new Set([
    ...source.elements.flatMap(element => (element.kind === 'pipe' || element.kind === 'conductor') && element.layerId !== undefined ? [element.layerId] : []),
    ...(source.routing?.connections.map(connection => connection.layerId) ?? []),
  ])].sort()
  const viewDefaults = { visibleLayerIds }
  physicalSceneInitialVisibleLayers({ layers, viewDefaults })
  return viewDefaults
}
