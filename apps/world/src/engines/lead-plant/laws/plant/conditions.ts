import type { Condition } from '../plant-kit.ts'

// The few forms the unit's rules are written in: one reading against a limit, and several of them together.

export type Comparison = Extract<Condition, { readonly type: 'comparison' }>
export const reads = (path: string, operator: Comparison['operator'], value: number | boolean): Comparison => ({ type: 'comparison', signal: { path } as Comparison['signal'], operator, value })
export const is = (path: string): Comparison => reads(path, '==', true)
export const all = (...conditions: readonly Condition[]): Condition => ({ type: 'all', conditions: [...conditions] })
export const any = (...conditions: readonly Condition[]): Condition => ({ type: 'any', conditions: [...conditions] })
const opposite = { '<': '>=', '>=': '<', '>': '<=', '<=': '>', '==': '!=', '!=': '==' } as const
export function not(condition: Comparison): Comparison
export function not(condition: Condition): Condition
export function not(condition: Condition): Condition {
  if (condition.type === 'comparison') return { ...condition, operator: opposite[condition.operator] }
  if (condition.type === 'any') return all(...condition.conditions.map(one => not(one)))
  if (condition.type === 'all') return any(...condition.conditions.map(one => not(one)))
  throw new Error(`No opposite is written for a condition of the kind ${condition.type}`)
}
