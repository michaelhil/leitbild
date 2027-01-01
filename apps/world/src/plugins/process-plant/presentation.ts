import type { OperationalObject } from '../../core/model/index.ts'
import { pluginField, pluginStatus } from '../../core/plugins/presentation.ts'
import type { PluginObjectPresentation, PluginPresentationContribution } from '../../core/plugins/protocol.ts'
import {
  emptyProcessPlantProjection,
  processPlantUnitPluginDataSchema,
  type ProcessPlantUnitPluginData,
  type ProcessPlantUnitProjection,
} from '../../engines/plant/laws/model.ts'

// A Plant whose runtime is pending is drawn grey, as an object the plugin does not know is.
// A known Plant keeps one colour whatever its tone: its status is a word and its
// alarms are alerts, never a hue (plan v3.1 §2.7, D9).
const colorByTone: Readonly<Record<ProcessPlantUnitProjection['statusTone'], string>> = {
  error: '#0f915f',
  working: '#0f915f',
  ready: '#0f915f',
  idle: '#6e788c',
}

const parseUnitData = (object: OperationalObject): ProcessPlantUnitPluginData | null => {
  const parsed = processPlantUnitPluginDataSchema.safeParse(object.pluginData)
  return parsed.success ? parsed.data : null
}

// What the Plant's hover card leads with: its status and the operating mode
// it is in, then the energy its sources put in and its sinks take out. A Plant
// whose runtime is pending has no energy to state yet.
const glanceOf = (projection: ProcessPlantUnitProjection): ReadonlyArray<string> => projection.statusTone === 'idle'
  ? [projection.statusLabel]
  : [projection.modeLabel === undefined ? projection.statusLabel : `${projection.statusLabel} · ${projection.modeLabel}`, projection.summary]

const presentationForUnit = (object: OperationalObject, data: ProcessPlantUnitPluginData): PluginObjectPresentation => {
  const projection = data.projection ?? emptyProcessPlantProjection(object.timestamps.updatedAt)
  return {
    categoryId: 'process-plants',
    icon: 'factory',
    color: colorByTone[projection.statusTone],
    summary: projection.summary,
    status: pluginStatus(projection.statusTone, projection.statusLabel),
    glance: glanceOf(projection),
    fields: [
      pluginField('model', 'Model', data.model.ref),
      pluginField('operating-point', 'Operating point', data.operatingPoint.ref),
      ...(data.coolingWater === undefined ? [] : [pluginField('cooling-water', 'Cooling water', data.coolingWater)]),
      ...projection.fields,
    ],
    noteworthyUpdates: projection.statusTone !== 'ready',
  }
}

export const processPlantPresentation: PluginPresentationContribution = {
  categories: [{
    id: 'process-plants', label: 'Process plants', emptyLabel: 'No process plants',
    matches: (object): boolean => parseUnitData(object) !== null,
  }],
  presentObject: (object: OperationalObject): PluginObjectPresentation => {
    const data = parseUnitData(object)
    if (data) return presentationForUnit(object, data)
    return {
      categoryId: 'unknown', icon: 'circle-question-mark', color: colorByTone.idle, summary: object.operational.status,
      status: pluginStatus('idle', object.operational.status),
      fields: [pluginField('warning', 'Warning', 'Object is outside the process-plant plugin vocabulary')],
    }
  },
}
