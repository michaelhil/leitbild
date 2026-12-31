import type { AdapterId, PluginId } from '../../../core/model/index.ts'
import { weatherPluginId } from '../../../engines/weather/laws/model.ts'

export const weatherSimRuntimeId = 'weather.local'
export const weatherSimAdapterId = 'adapter:weather.local' as AdapterId
export const weatherSimPluginId = weatherPluginId as PluginId
