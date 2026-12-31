import type { OperationalObject } from '../../core/model/index.ts'
import { pluginField, pluginStatus } from '../../core/plugins/presentation.ts'
import { createWorldPluginDescriptor, type PluginObjectPresentation, type WorldPluginView } from '../../core/plugins/protocol.ts'
import { lineDataOf, railwayPluginId, railwayRuntimeId, trainDataOf } from '../../engines/rail/laws/model.ts'

const presentation = (object: OperationalObject): PluginObjectPresentation => {
  const train = trainDataOf(object), line = lineDataOf(object), trouble = object.alerts.length > 0
  if (train !== undefined) {
    const { now } = train
    return {
      categoryId: 'trains', icon: 'train-front', color: '#4b6584', summary: now.state, status: pluginStatus(now.state === 'stuck' ? 'error' : 'ready', now.state),
      // As much as the dispatcher knows: its exact place and speed belong to its driver.
      fields: [pluginField('section', 'Where', now.section ?? 'not on the line'), pluginField('driver', 'Driver', now.driver === 'hand' ? 'by hand' : 'automatic')],
      mapIconVisible: now.here, mapIconSizePx: 18,
    }
  }
  if (line === undefined) throw new Error(`${object.id} is no thing of the railway`)
  return {
    categoryId: 'railway-lines', icon: 'map', color: '#4b6584', summary: `${line.trains} trains, ${line.routes} routes set`, status: pluginStatus(trouble ? 'error' : 'ready', trouble ? 'alarm' : 'running'),
    fields: [pluginField('trains', 'Trains on the line', String(line.trains)), pluginField('routes', 'Routes set', String(line.routes)), pluginField('incidents', 'Incidents', String(line.incidents)), pluginField('signals', 'Signals', 'placed by our rule, not as in reality')],
    mapIconVisible: false, mapIconSizePx: 14,
  }
}

export const railwayPluginView = {
  descriptor: createWorldPluginDescriptor({
    id: railwayPluginId, version: '1.0.0', name: 'Railway',
    description: 'Trains on a railway line, with signals, routes, points and level crossings: a dispatcher sets the way, a person or the automatic driver drives.',
    contributions: ['runtime', 'recording', 'scene', 'presentation', 'knowledge'],
  }),
  runtime: { runtimes: [{ id: railwayRuntimeId, version: '1.0.0', label: 'Railway', kind: 'local', clock: 'simulation' }], defaultRuntimeId: railwayRuntimeId },
  presentation: {
    categories: [
      { id: 'trains', label: 'Trains', emptyLabel: 'No trains', matches: object => trainDataOf(object) !== undefined },
      { id: 'railway-lines', label: 'Railway lines', emptyLabel: 'No railway line', matches: object => lineDataOf(object) !== undefined },
    ],
    presentObject: presentation,
  },
  ui: {
    insideView: { offers: object => trainDataOf(object) !== undefined, load: async () => await import('./ui/InsideTrain.svelte') },
    surfacePanels: [
      { id: 'railway.dispatcher', label: 'Train dispatcher', defaultOpen: true, overMap: true, load: async () => await import('./ui/DispatcherPanel.svelte') },
      { id: 'railway.driver', label: 'Train driver', defaultOpen: false, load: async () => await import('./ui/DriverPanel.svelte') },
    ],
  },
} satisfies WorldPluginView
