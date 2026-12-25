import { KNOT, ONLY_GUIDED } from '@leitbild/sea'
import type { OperationalObject } from '../../core/model/index.ts'
import { pluginField, pluginStatus } from '../../core/plugins/presentation.ts'
import { createWorldPluginDescriptor, type PluginObjectPresentation, type WorldPluginView } from '../../core/plugins/protocol.ts'
import { maritimePluginId, maritimeRuntimeId, vesselDataOf } from './model.ts'

const presentation = (object: OperationalObject): PluginObjectPresentation => {
  const data = vesselDataOf(object)
  if (data === undefined) throw new Error(`${object.id} is no vessel`)
  const { does, berth, astern, why } = data.now, { position, route } = object.spatial, knots = `${((position?.speedMps ?? 0) / KNOT).toFixed(1)} kn`, degrees = (d: number): string => `${String(Math.round(d) % 360).padStart(3, '0')}°`, heading = degrees(position?.headingDeg ?? 0)
  // the way it goes, which is not where its bow points when its stern leads
  const goes = degrees((position?.headingDeg ?? 0) + (astern ? 180 : 0))
  const guided = does === 'guided-in' || does === 'guided-out', there = route?.etaSeconds === undefined ? undefined : `${Math.max(1, Math.round(route.etaSeconds / 60))} min`
  const says = { lies: `lies at ${berth}`, 'guided-out': `leaves ${berth}, guided`, sails: `sails to ${berth}`, 'guided-in': `comes in at ${berth}, guided`, stopped: `has stopped off ${berth}` }[does]
  return {
    categoryId: 'vessels', icon: 'ship', color: '#1f6f8b', summary: says, status: pluginStatus(does === 'stopped' ? 'error' : does === 'lies' ? 'idle' : 'working', does === 'stopped' ? 'stopped' : guided ? 'guided' : does === 'lies' ? 'at berth' : 'sailing'),
    fields: [
      pluginField('does', 'Now', says), ...(why === undefined ? [] : [pluginField('why', 'Why', why)]), pluginField('speed', 'Speed', knots), pluginField('heading', 'Heading', heading),
      ...(there === undefined ? [] : [pluginField('there', 'Next berth in', there)]),
      ...(guided ? [pluginField('guided', 'Guided', ONLY_GUIDED)] : []),
    ],
    glance: [says, ...(does === 'lies' || does === 'stopped' ? [] : [`${knots} on ${goes}${there === undefined ? '' : `, there in ${there}`}`])],
    mapIconVisible: true, mapIconSizePx: 22, mapLabel: guided || does === 'stopped' ? `${object.label} · ${guided ? 'guided' : 'stopped'}` : object.label,
  }
}

export const maritimePluginView = {
  descriptor: createWorldPluginDescriptor({
    id: maritimePluginId, version: '1.0.0', name: 'Maritime',
    description: 'Vessels that sail a route from berth to berth by themselves, by a law of motion on open water and guided along a drawn curve at the berths.',
    contributions: ['runtime', 'scene', 'presentation', 'knowledge'],
  }),
  runtime: { runtimes: [{ id: maritimeRuntimeId, version: '1.0.0', label: 'Maritime', kind: 'local', clock: 'simulation' }], defaultRuntimeId: maritimeRuntimeId },
  presentation: {
    categories: [{ id: 'vessels', label: 'Vessels', emptyLabel: 'No vessels', matches: object => vesselDataOf(object) !== undefined }],
    presentObject: presentation,
  },
  ui: {
    insideView: { offers: object => vesselDataOf(object) !== undefined, load: async () => await import('./ui/InsideVessel.svelte') },
    surfacePanels: [{ id: 'maritime.ride', label: 'Ride along', defaultOpen: false, load: async () => await import('./ui/RidePanel.svelte') }],
  },
} satisfies WorldPluginView
