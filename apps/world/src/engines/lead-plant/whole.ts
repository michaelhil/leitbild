// What a unit tells of itself as a whole: how it stands, its mode and safety functions, what tripped it, what to look at first, the
// procedure that fits. Every word of it is the plant's own (plugins/lfr-1/projection.ts, list.ts and plant/automation.ts); this file only
// lays it into variables of the unit.
import type { Data, Named } from '@leitbild/scenario'
import { lfrPluginId, lfrStatusLabel, startingProjection, type LfrProjection } from '../../plugins/lfr-1/model.ts'
import { operatingMode } from '../../plugins/lfr-1/plant-kit.ts'
import { projectUnit } from '../../plugins/lfr-1/projection.ts'
import type { LfrUnit } from '../../plugins/lfr-1/sim/unit.ts'
import { evaluateSafetyFunctions } from '../../plugins/process-plant/safety-functions.ts'

const EPOCH = '1970-01-01T00:00:00.000Z' as never
const list = <T>(all: readonly T[] | undefined): Data => (all === undefined || all.length === 0 ? null : { list: all as unknown as Data })

export const wholeOf = (unit: LfrUnit, id: string, secondOf: (elapsedMs: number) => number): Named<Data> => {
  // The plant says how a unit reads as one object of the old kind; of that object only what it says is taken.
  const blank = { id, revision: 0, operational: {}, timestamps: {}, alerts: [], pluginId: lfrPluginId, pluginData: { type: lfrPluginId, projection: startingProjection } } as never
  const now = (projectUnit(blank, unit, EPOCH, EPOCH).pluginData as unknown as { readonly projection: LfrProjection }).projection
  const { plant, runtime } = unit.instance
  return {
    mode: operatingMode({ system: plant, runtime, modes: plant.automation.operatingModes })?.label ?? null,
    'safety functions': list(evaluateSafetyFunctions(plant, runtime).map(({ label, status, meaning }) => ({ label, status, meaning }))),
    state: lfrStatusLabel(now), tripped: now.tripped, 'tripped by': now.firstCause ?? null, 'stood at trip': now.stoodAtTrip ?? null, 'shut down': now.shutDown, 'starting up': now.startingUp,
    leading: list(now.fields.map(({ label, value }) => ({ label, value }))), 'steam generators': now.steamGenerators ?? null, lead: now.lead ?? null, outlets: now.outlets ?? null, inlets: now.inlets ?? null,
    first: now.first === undefined ? null : now.first.title === undefined ? now.first.text : `${now.first.title}: ${now.first.text}`,
    asks: list(now.asks), facts: list(now.facts), procedure: now.procedure === undefined ? null : `${now.procedure.id} ${now.procedure.title}`,
    sheet: list(unit.sheet().map(({ elapsedMs, ...line }) => ({ time: secondOf(elapsedMs), ...line }))),
  }
}
