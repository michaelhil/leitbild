import type { OperationalObject } from '../../core/model/index.ts'
import { pluginField, pluginStatus } from '../../core/plugins/presentation.ts'
import type { PluginObjectPresentation, PluginObjectStatusTone, WorldPluginView } from '../../core/plugins/protocol.ts'
import { createWorldPluginDescriptor } from '../../core/plugins/protocol.ts'
import { lfrCategoryId, lfrPluginId, lfrProjectionOf, lfrStatusLabel } from '../../engines/lead-plant/laws/model.ts'
import { lfrProcedures } from '../../engines/lead-plant/laws/procedures.ts'
import { lfrRuntimeId } from '../../engines/lead-plant/laws/sim/constants.ts'

const colors: Readonly<Record<PluginObjectStatusTone, string>> = { ready: '#0f915f', working: '#c17a13', error: '#c7352b', idle: '#6e788c' }

const present = (object: OperationalObject): PluginObjectPresentation => {
  const projection = lfrProjectionOf(object)
  if (projection === null) {
    return {
      categoryId: 'unknown', icon: 'circle-question-mark', color: colors.idle, summary: object.operational.status,
      status: pluginStatus('idle', object.operational.status), fields: [pluginField('warning', 'Warning', 'This object is not an LFR-01 unit')],
    }
  }
  const tone = projection.state === 'stopped' || projection.tripped ? 'error' : projection.state === 'starting' ? 'idle' : projection.activeAlarms > 0 ? 'working' : 'ready'
  const label = lfrStatusLabel(projection)
  const summary = projection.reason ?? projection.firstCause ?? projection.fields.slice(0, 2).map(field => `${field.label} ${field.value}`).join(' · ')
  return {
    categoryId: lfrCategoryId, icon: 'factory', color: colors[tone], summary: summary === '' ? label : summary, status: pluginStatus(tone, label),
    glance: summary === '' ? [label] : [label, summary],
    fields: projection.fields.map(field => pluginField(field.key, field.label, field.value)),
    noteworthyUpdates: tone !== 'ready',
  }
}

/** LFR-01 as the page loads it; its runtime stays on the server (plugin.ts). */
export const lfrPluginView = {
  descriptor: createWorldPluginDescriptor({
    id: lfrPluginId,
    version: '1.0.0',
    name: 'LFR-01',
    description: 'The LFR-01 reactor plant: a fictional small unit cooled by liquid lead, with eight steam generators and one turbine, its displays, alarms and trips.',
    contributions: ['runtime', 'recording', 'knowledge', 'scene', 'presentation', 'observation'],
  }),
  runtime: {
    runtimes: [{ id: lfrRuntimeId, version: '1.0.0', label: 'Local LFR-01 unit', kind: 'local', clock: 'simulation' }],
    defaultRuntimeId: lfrRuntimeId,
  },
  presentation: {
    categories: [{ id: lfrCategoryId, label: 'LFR-01', emptyLabel: 'No LFR-01 unit', matches: object => lfrProjectionOf(object) !== null }],
    presentObject: present,
  },
  procedures: lfrProcedures,
  ui: {
    surfacePanels: [{ id: `${lfrPluginId}.controls`, label: 'LFR-01 controls', defaultOpen: true, load: async () => await import('./ui/ControlsPanel.svelte') }],
    // The head of the display window: what to do after a trip, the procedure, the log, pages about the plant, the instructor.
    windowTools: async () => await import('./ui/WindowTools.svelte'),
    // A press on the unit opens its generated overview display.
    displayOnPress: true,
    audibleAlarms: true,
  },
} satisfies WorldPluginView
