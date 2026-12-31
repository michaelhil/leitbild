import type { OperationalObject } from '../../core/model/index.ts'
import { fieldworkDataSchema, type UnitData, type TaskData } from '../../engines/dispatch/laws/engine/model.ts'
import { trackDataSchema, trackIndexDataSchema } from '../../engines/dispatch/laws/engine/combat-model.ts'
import { stepTargetId } from '../../engines/dispatch/laws/steps.ts'

const recordReferences = (data: UnitData | TaskData): ReadonlyArray<string> => data.type === 'task'
  ? data.lastAction?.target === undefined ? [] : [data.lastAction.target]
  : [data.taskId, data.siteId, data.engage, data.target, data.lastAction?.target, ...data.orders.map(step => stepTargetId(step.target))].filter((id): id is string => id !== undefined)

export const fieldworkInspectionReferences = (object: OperationalObject): ReadonlyArray<string> => {
  const type = (object.pluginData as { type?: string }).type
  if (type === 'track') { trackDataSchema.parse(object.pluginData); return [] }
  if (type === 'track-index') { const index = trackIndexDataSchema.parse(object.pluginData); return [...Object.keys(index.subjects), ...Object.values(index.subjects)] }
  return recordReferences(fieldworkDataSchema.parse(object.pluginData))
}
