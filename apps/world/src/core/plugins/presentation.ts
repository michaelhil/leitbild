import type {
  PluginObjectField,
  PluginObjectStatusIndicator,
  PluginObjectStatusPresentation,
  PluginObjectStatusTone,
} from './protocol.ts'

export const pluginField = (key: string, label: string, value: string): PluginObjectField => ({
  key,
  label,
  value,
})

export const pluginStatus = (
  tone: PluginObjectStatusTone,
  label: string,
  indicator: PluginObjectStatusIndicator = { shape: 'dot' },
): PluginObjectStatusPresentation => ({
  tone,
  label,
  indicator,
})
