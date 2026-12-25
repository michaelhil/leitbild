import { BY_THRUSTERS, KNOT, ONLY_GUIDED } from '@leitbild/sea'
import type { OperationalObject } from '../../core/model/index.ts'
import { pluginField, pluginStatus } from '../../core/plugins/presentation.ts'
import { createWorldPluginDescriptor, type PluginObjectPresentation, type WorldPluginView } from '../../core/plugins/protocol.ts'
import { maritimePluginId, maritimeRuntimeId, vesselDataOf } from './model.ts'

const presentation = (object: OperationalObject): PluginObjectPresentation => {
  const data = vesselDataOf(object)
  if (data === undefined) throw new Error(`${object.id} is no vessel`)
  const { does, berth, astern, why, waits, hand } = data.now, { position, route } = object.spatial, knots = `${((position?.speedMps ?? 0) / KNOT).toFixed(1)} kn`, degrees = (d: number): string => `${String(Math.round(d) % 360).padStart(3, '0')}°`, heading = degrees(position?.headingDeg ?? 0)
  // the way it goes, which is not where its bow points when its stern leads
  const goes = degrees((position?.headingDeg ?? 0) + (astern ? 180 : 0))
  const guided = does === 'guided-in' || does === 'guided-out', there = route?.etaSeconds === undefined ? undefined : `${Math.max(1, Math.round(route.etaSeconds / 60))} min`
  const stands = (position?.speedMps ?? 0) < 0.05, stays = waits === undefined ? '' : waits === 'berth' ? ', to wait there' : ', to wait outside', leaving = waits === 'berth' ? ', to wait at the next berth' : stays
  const says = {
    lies: `${waits === undefined ? 'lies' : 'waits'} at ${berth}`, 'guided-out': `leaves ${berth}, guided${leaving}`, sails: waits === 'here' ? `${stands ? 'waits' : 'stops'} on the water, bound for ${berth}` : `sails to ${berth}${stays}`,
    'guided-in': `comes in at ${berth}, guided${stays}`, undocks: `leaves ${berth}${leaving}`, docks: `comes in at ${berth}${stays}`, stopped: `has stopped off ${berth}`, hand: `steered by ${hand?.by ?? 'somebody'}`,
  }[does], ordered = hand === undefined ? undefined : `${degrees(hand.course)}, ${hand.knots.toFixed(1)} kn`
  return {
    categoryId: 'vessels', icon: 'ship', color: '#1f6f8b', summary: says, status: pluginStatus(does === 'stopped' ? 'error' : does === 'lies' ? 'idle' : 'working', does === 'stopped' ? 'stopped' : guided ? 'guided' : does === 'docks' ? 'docking' : does === 'undocks' ? 'leaving' : waits !== undefined && (does === 'lies' || waits === 'here') ? 'waiting' : does === 'hand' ? 'taken over' : does === 'lies' ? 'at berth' : 'sailing'),
    fields: [
      pluginField('does', 'Now', says), ...(why === undefined ? [] : [pluginField('why', 'Why', why)]), ...(ordered === undefined ? [] : [pluginField('ordered', 'Ordered', ordered)]), pluginField('speed', 'Speed', knots), pluginField('heading', 'Heading', heading),
      ...(there === undefined ? [] : [pluginField('there', 'Next berth in', there)]),
      ...(guided ? [pluginField('guided', 'Guided', ONLY_GUIDED)] : does === 'docks' || does === 'undocks' ? [pluginField('docking', 'At the berth', BY_THRUSTERS)] : []),
    ],
    glance: [says, ...(does === 'lies' || does === 'stopped' || waits === 'here' && stands ? [] : [`${knots} on ${goes}${there === undefined ? '' : `, there in ${there}`}`]), ...(ordered === undefined ? [] : [`ordered ${ordered}`])],
    mapIconVisible: true, mapIconSizePx: 22, mapLabel: guided || does === 'stopped' || hand !== undefined ? `${object.label} · ${hand !== undefined ? `${hand.by} has it` : guided ? 'guided' : 'stopped'}` : object.label,
  }
}

export const maritimePluginView = {
  descriptor: createWorldPluginDescriptor({
    id: maritimePluginId, version: '1.0.0', name: 'Maritime',
    description: 'Vessels that sail a route from berth to berth by themselves, or by the orders of whoever takes them over, by a law of motion. At its berths a vessel with thrusters docks by them; any other is only guided along a drawn curve.',
    contributions: ['runtime', 'scene', 'presentation', 'knowledge'],
  }),
  runtime: { runtimes: [{ id: maritimeRuntimeId, version: '1.0.0', label: 'Maritime', kind: 'local', clock: 'simulation' }], defaultRuntimeId: maritimeRuntimeId },
  presentation: {
    categories: [{ id: 'vessels', label: 'Vessels', emptyLabel: 'No vessels', matches: object => vesselDataOf(object) !== undefined }],
    presentObject: presentation,
  },
  ui: {
    insideView: { offers: object => vesselDataOf(object) !== undefined, load: async () => await import('./ui/InsideVessel.svelte') },
    surfacePanels: [
      { id: 'maritime.orders', label: 'Give orders', defaultOpen: false, load: async () => await import('./ui/OrdersPanel.svelte') },
      { id: 'maritime.ride', label: 'Ride along', defaultOpen: false, load: async () => await import('./ui/RidePanel.svelte') },
    ],
  },
} satisfies WorldPluginView
