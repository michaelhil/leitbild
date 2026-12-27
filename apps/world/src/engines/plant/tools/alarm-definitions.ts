// The definitions that contain the alarms and the trips of a unit, from the rules of the plant's own protection.
import type { Definition, Named, Use } from '@leitbild/scenario'
import type { CompiledProcessPlant } from '../../../plugins/process-plant/plant-compiler.ts'
import type { ProcessPlantIcRule } from '../../../plugins/process-plant/runtime/index.ts'
import { resolveProcessPlantSignalBinding } from '../../../plugins/process-plant/signals.ts'
import { ALARMS } from '../../alarms.ts'
import { plantAlarmPriority } from '../../../plugins/process-plant/ic/alarm-philosophy.ts'
import { ALARM, alarmRules, isTrip, TRIP } from '../alarms.ts'
import { kebab } from '../words.ts'

export const alarmDefinitions = (plant: CompiledProcessPlant): readonly Definition[] => {
  const { annunciatorSystems, firstOutGroups } = plant.automation, rules = alarmRules(plant)
  const useOf = (rule: ProcessPlantIcRule): Use => {
    const tells = rule.effects.flatMap(effect => (effect.type === 'writeSignal' ? [] : [effect])), first = tells[0]!, system = annunciatorSystems.find(one => one.id === first.annunciator?.system)
    const parts = [...new Set(rule.effects.flatMap(effect => {
      if (effect.type !== 'writeSignal') return []
      const { owner } = resolveProcessPlantSignalBinding(plant.graph, effect.signal)
      return owner.type === 'component' ? [`../plant/${kebab(String(plant.graph.components[owner.componentIndex]!.id))}`] : []
    }))]
    const does = [...new Set(tells.flatMap(effect => firstOutGroups.filter(group => group.id === effect.annunciator?.firstOutGroup).map(group => group.label)))]
    return { of: isTrip(rule) ? TRIP : ALARM, parameters: {
      alarm: rule.id, label: isTrip(rule) ? rule.label ?? first.title : first.title, ...(system === undefined ? {} : { 'part of': system.label }), priority: plantAlarmPriority(first.severity ?? (isTrip(rule) ? 'critical' : 'warning'), first.annunciator?.priority),
      ...(isTrip(rule) ? { does, holds: parts } : {}),
    } }
  }
  const all = (trips: boolean): Named<Use> => Object.fromEntries(rules.filter(rule => isTrip(rule) === trips).map(rule => [String(rule.id), useOf(rule)]))
  return [
    { form: 'definition/1', name: 'plant/alarms', of: ALARMS, means: 'The alarms of a unit, each a component. A trip stands in the protection, not here.', contains: all(false) },
    { form: 'definition/1', name: 'plant/protection', of: ALARMS, means: 'The trips of a unit, each a component: what its protection does by itself, why, and what it holds until it is reset.', parameters: { label: { is: 'Protection', means: 'What it is called where it is shown.' } }, contains: all(true) },
  ]
}
