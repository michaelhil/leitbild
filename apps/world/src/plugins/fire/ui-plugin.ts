import type { OperationalObject } from '../../core/model/index.ts'
import { pluginField, pluginStatus } from '../../core/plugins/presentation.ts'
import { createWorldPluginDescriptor, type PluginObjectPresentation, type PluginObjectStatusTone, type WorldPluginView } from '../../core/plugins/protocol.ts'
import { fireDataOf, firePluginId, fireRuntimeId } from '../../engines/fire/laws/model.ts'
import type { ReportedStage } from '../../engines/fire/laws/report.ts'

const TONE: Readonly<Record<ReportedStage, PluginObjectStatusTone>> = { growing: 'error', flared: 'error', falling: 'working', held: 'working', out: 'idle', burnt: 'idle', 'nothing found': 'idle' }

/** A fire on the map: the last report from its call, in the report's own words. */
const presentation = (object: OperationalObject): PluginObjectPresentation => {
  const fire = fireDataOf(object)
  if (fire === undefined) throw new Error(`${object.id} is no fire`)
  const { smoke, flames, stage, by, at } = fire.report, words = `smoke ${smoke}, flames ${flames}`
  return {
    categoryId: 'fires', icon: 'flame', color: '#c0392b', summary: `${stage}: ${words}`, status: pluginStatus(TONE[stage], stage),
    fields: [pluginField('stage', 'Stage', stage), pluginField('smoke', 'Smoke', smoke), pluginField('flames', 'Flames', flames), pluginField('reported-by', 'Reported by', by), pluginField('reported-at', 'Reported at', at)],
    glance: [stage, words, `reported by ${by}`],
    mapIconVisible: true, mapIconSizePx: 18, muted: TONE[stage] === 'idle',
  }
}

export const firePluginView = {
  descriptor: createWorldPluginDescriptor({
    id: firePluginId, version: '1.0.0', name: 'Fire',
    description: 'A thing that burns at a call: it grows by a law of its own, the units that stand at the call bring water to it, and it is put out or burns out. The map shows what a unit at the call has reported, never the fire\'s own numbers.',
    contributions: ['runtime', 'recording', 'scene', 'presentation', 'knowledge'],
  }),
  runtime: { runtimes: [{ id: fireRuntimeId, version: '1.0.0', label: 'Fire', kind: 'local', clock: 'simulation' }], defaultRuntimeId: fireRuntimeId },
  presentation: {
    categories: [{ id: 'fires', label: 'Fires', emptyLabel: 'No fire reported', matches: object => object.pluginId === firePluginId }],
    presentObject: presentation,
  },
} satisfies WorldPluginView
