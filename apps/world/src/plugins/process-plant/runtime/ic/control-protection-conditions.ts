import type { CompiledProcessPlant } from '../../plant-compiler.ts'
import { processPlantSignalView, resolveProcessPlantSignalBinding } from '../../signals.ts'
import type { ProcessPlantSignalView } from '../../signals.ts'
import type { ProcessPlantRuntime, ProcessPlantVariableSnapshot } from '../model.ts'
import type { ProcessPlantIcComparisonOperator, ProcessPlantIcCondition } from './control-protection-model.ts'

export interface ProcessPlantIcSignalRead {
  readonly signal: ProcessPlantSignalView
  readonly variable: ProcessPlantVariableSnapshot
  readonly comparison?: {
    readonly operator: ProcessPlantIcComparisonOperator
    readonly value: number | boolean
    readonly matches: boolean
  }
}

export interface ProcessPlantIcConditionEvaluation {
  readonly matches: boolean
  readonly signalsRead: ReadonlyArray<ProcessPlantIcSignalRead>
}

const compareValues = (
  left: number | boolean,
  operator: ProcessPlantIcComparisonOperator,
  right: number | boolean,
): boolean => {
  if (operator === '==' || operator === '!=') return operator === '==' ? left === right : left !== right
  if (typeof left !== 'number' || typeof right !== 'number') throw new Error(`operator ${operator} requires numeric values`)
  if (operator === '<') return left < right
  if (operator === '<=') return left <= right
  if (operator === '>') return left > right
  return left >= right
}

type ProcessPlantIcComparison = Extract<ProcessPlantIcCondition, { readonly type: 'comparison' }>

/** Whether the condition holds, by what each of its comparisons gives. Every one is read, also once the answer stands: a signal that cannot be read fails the condition. */
const holds = (condition: ProcessPlantIcCondition, compare: (comparison: ProcessPlantIcComparison) => boolean): boolean => {
  if (condition.type === 'comparison') return compare(condition)
  if (condition.type === 'not') return !holds(condition.condition, compare)
  let matching = 0
  for (const child of condition.conditions) if (holds(child, compare)) matching += 1
  if (condition.type === 'all') return matching === condition.conditions.length
  if (condition.type === 'any') return matching > 0
  return matching >= condition.required
}

interface ProcessPlantIcConditionInput {
  readonly system: CompiledProcessPlant
  readonly runtime: ProcessPlantRuntime
  readonly condition: ProcessPlantIcCondition
}

/** Whether the condition holds, and no more: every rule asks this in every step. */
export const processPlantIcConditionHolds = ({ system, runtime, condition }: ProcessPlantIcConditionInput): boolean => holds(condition, comparison =>
  compareValues(runtime.readVariable(resolveProcessPlantSignalBinding(system.graph, comparison.signal).path), comparison.operator, comparison.value))

/** Whether the condition holds, with each signal it read, for those who show them. */
export const evaluateProcessPlantIcCondition = (config: ProcessPlantIcConditionInput): ProcessPlantIcConditionEvaluation => {
  const signalsRead: ProcessPlantIcSignalRead[] = []
  const matches = holds(config.condition, condition => {
    const binding = resolveProcessPlantSignalBinding(config.system.graph, condition.signal)
    const variable = config.runtime.readVariableSnapshot(binding.path)
    const matches = compareValues(variable.value, condition.operator, condition.value)
    signalsRead.push({
      signal: processPlantSignalView(binding),
      variable,
      comparison: {
        operator: condition.operator,
        value: condition.value,
        matches,
      },
    })
    return matches
  })
  return { matches, signalsRead }
}
