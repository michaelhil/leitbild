import type { OperationalObject } from '../../core/model/index.ts'
import { pluginField, pluginStatus } from '../../core/plugins/presentation.ts'
import { createWorldPluginDescriptor, type WorldPluginView } from '../../core/plugins/protocol.ts'
import { machineDataSchema, sharedPlacePluginId, sharedPlaceRuntimeId, type MachineData } from './model.ts'

export const sharedPlacePanelId = 'shared-place.machines'

/** A machine's data; null for any other object. */
export const machineDataOf = (object: OperationalObject): MachineData | null =>
  object.pluginId === sharedPlacePluginId ? machineDataSchema.parse(object.pluginData) : null

/** A reading as a person reads it. */
export const readingText = ({ value, unit }: { readonly value: number; readonly unit: string }): string =>
  `${value.toLocaleString('en', { minimumFractionDigits: 0, maximumFractionDigits: 1 })}${unit === '' ? '' : unit === 'deg' ? '°' : ` ${unit}`}`

export const sharedPlacePluginView = {
  descriptor: createWorldPluginDescriptor({ id: sharedPlacePluginId, version: '1.0.0', name: 'Shared place', description: 'Machines that several people drive together in a 3D place in Norway: where they are, who drives them and what they carry, with the view from the air.', contributions: ['runtime', 'scene', 'presentation', 'knowledge'] }),
  runtime: { runtimes: [{ id: sharedPlaceRuntimeId, version: '1.0.0', label: 'Shared place', kind: 'remote', clock: 'live' }], defaultRuntimeId: sharedPlaceRuntimeId },
  presentation: {
    categories: [{ id: 'shared-place', label: 'Machines', emptyLabel: 'No machines', matches: object => object.pluginId === sharedPlacePluginId }],
    mapFeatureLayers: [],
    presentObject: object => {
      const data = machineDataOf(object), state = data?.state
      const load = state?.readings.find(reading => reading.id === 'load')
      return {
        categoryId: 'shared-place',
        icon: 'truck',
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
