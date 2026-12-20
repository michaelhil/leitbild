// Plugin-owned presentation of reference datasets and map legends. Browser-safe
// data only: the generic map adds the vector source, the published layer ids,
// `source-layer`, stacking order and visibility; the plugin owns every filter,
// paint and layout decision.

export type PluginMapTheme = 'light' | 'dark'

/** How the map is currently drawn. Styles derive their palette from it. */
export interface PluginMapAppearance {
  readonly theme: PluginMapTheme
}

export type PluginReferenceLayerType = 'fill' | 'line' | 'circle' | 'symbol'

export interface PluginReferenceLayerSpec {
  /** `<group>:<kind>`, unique within the dataset. Published as `reference:<datasetId>:<id>`. */
  readonly id: string
  readonly type: PluginReferenceLayerType
  readonly minzoom?: number
  readonly filter: ReadonlyArray<unknown>
  readonly layout?: Readonly<Record<string, unknown>>
  readonly paint: Readonly<Record<string, unknown>>
}

export interface PluginReferenceDatasetStyle {
  readonly datasetId: string
  /** Vector tile layer the dataset build writes; must match the published manifest. */
  readonly outputLayer: string
  /** Manifest categories the layers draw. Registration fails for a populated category outside this list. */
  readonly categories: ReadonlyArray<string>
  /** Layers in paint order, bottom first. */
  readonly layersFor: (appearance: PluginMapAppearance) => ReadonlyArray<PluginReferenceLayerSpec>
}

export interface PluginMapThemedColor {
  readonly light: string
  readonly dark: string
}

export type PluginMapLegendSymbol = 'line' | 'dashed-line' | 'circle' | 'ring'

export interface PluginMapLegendSwatch {
  readonly symbol: PluginMapLegendSymbol
  readonly color: PluginMapThemedColor
  /** Line width or circle diameter in CSS pixels. */
  readonly sizePx: number
}

export interface PluginMapLegendEntry extends PluginMapLegendSwatch {
  readonly id: string
  readonly label: string
}

export interface PluginMapLegend {
  readonly id: string
  readonly title: string
  readonly entries: ReadonlyArray<PluginMapLegendEntry>
}
