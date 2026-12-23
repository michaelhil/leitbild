import type { Aspect, DistantAspect } from '../engine/interlocking.ts'

/** The lamps of a Norwegian signal from the top down, and which of them burn for what it says. */
export type LampColour = 'green' | 'red' | 'yellow'
export type Lamp = 'dark' | 'lit' | 'blinks'
export const MAIN_LAMPS = ['green', 'red', 'green'] as const satisfies ReadonlyArray<LampColour>
export const DISTANT_LAMPS = ['yellow', 'green'] as const satisfies ReadonlyArray<LampColour>
export const mainLamps = (aspect: Aspect, kind: 'entry' | 'exit' | 'end'): readonly [Lamp, Lamp, Lamp] =>
  [aspect === 'stop' ? 'dark' : 'lit', aspect !== 'stop' ? 'dark' : kind === 'entry' ? 'blinks' : 'lit', aspect === 'proceed' ? 'lit' : 'dark']
export const distantLamps = (aspect: DistantAspect): readonly [Lamp, Lamp] =>
  [aspect === 'expect-stop' || aspect === 'expect-reduced' ? 'blinks' : 'dark', aspect === 'expect-proceed' || aspect === 'expect-reduced' ? 'blinks' : 'dark']
