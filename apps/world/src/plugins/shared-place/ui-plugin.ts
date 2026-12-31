import type { OperationalObject } from '../../core/model/index.ts'
import { pluginField, pluginStatus } from '../../core/plugins/presentation.ts'
import { createWorldPluginDescriptor, type WorldPluginView } from '../../core/plugins/protocol.ts'
import { machineDataSchema, sharedPlacePluginId, sharedPlaceRuntimeId, taskDataSchema, type MachineData, type TaskData } from '../../engines/quarry/laws/model.ts'
import { taskText } from '../../engines/quarry/laws/task.ts'

export const sharedPlacePanelId = 'shared-place.machines'

/** The task of a shared place: the one thing there that is no machine. */
export const isTask = (object: OperationalObject): boolean => object.pluginId === sharedPlacePluginId && object.kind === 'facility'
/** A task's data; null for any other object. */
export const taskDataOf = (object: OperationalObject): TaskData | null => isTask(object) ? taskDataSchema.parse(object.pluginData) : null
/** A machine's data; null for any other object. */
export const machineDataOf = (object: OperationalObject): MachineData | null =>
  object.pluginId === sharedPlacePluginId && !isTask(object) ? machineDataSchema.parse(object.pluginData) : null

/** A reading as a person reads it. */
export const readingText = ({ value, unit }: { readonly value: number; readonly unit: string }): string =>
  `${value.toLocaleString('en', { minimumFractionDigits: 0, maximumFractionDigits: 1 })}${unit === '' ? '' : unit === 'deg' ? '°' : ` ${unit}`}`

export const sharedPlacePluginView = {
  descriptor: createWorldPluginDescriptor({ id: sharedPlacePluginId, version: '1.0.0', name: 'Shared place', description: 'Machines that several people drive together in a 3D place in Norway: where they are, who drives them and what they carry, with the view from the air.', contributions: ['runtime', 'scene', 'presentation', 'knowledge'] }),
  runtime: { runtimes: [{ id: sharedPlaceRuntimeId, version: '1.0.0', label: 'Shared place', kind: 'remote', clock: 'live' }], defaultRuntimeId: sharedPlaceRuntimeId },
  presentation: {
    categories: [
      { id: 'shared-place', label: 'Machines', emptyLabel: 'No machines', matches: object => object.pluginId === sharedPlacePluginId && !isTask(object) },
      { id: 'shared-place-task', label: 'Task', emptyLabel: 'No task', matches: isTask },
    ],
    mapFeatureLayers: [],
    presentObject: object => {
      const task = taskDataOf(object)
      if (task !== null) return {
        categoryId: 'shared-place-task',
        icon: 'flag',
        color: '#2f6fb0',
        summary: taskText(task),
        status: task.state === undefined ? pluginStatus('ready', 'Not begun') : task.state.ended === undefined ? pluginStatus('working', 'Under way') : task.state.ended === 'done' ? pluginStatus('ready', 'Done') : pluginStatus('idle', 'Time is up'),
        fields: [],
        noteworthyUpdates: false,
      }
      const data = machineDataOf(object), state = data?.state
      const load = state?.readings.find(reading => reading.id === 'load')
      return {
        categoryId: 'shared-place',
        icon: data?.symbol ?? 'truck',
        color: '#c58a00',
        summary: state === undefined ? 'Not heard yet' : state.by === undefined ? 'Nobody drives' : `${state.by} drives`,
        status: state?.by === undefined ? pluginStatus('ready', 'Free') : pluginStatus('working', 'Driven'),
        fields: (state?.readings ?? []).map(reading => pluginField(reading.id, reading.label, readingText(reading))),
        mapLabel: load === undefined ? object.label : `${object.label} · ${readingText(load)}`,
        noteworthyUpdates: false,
      }
    },
  },
  ui: {
    surfacePanels: [{ id: sharedPlacePanelId, label: 'Shared place', defaultOpen: true, load: async () => await import('./ui/PlacePanel.svelte') }],
  },
} satisfies WorldPluginView
