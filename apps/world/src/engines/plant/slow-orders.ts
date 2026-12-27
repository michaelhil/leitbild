// The slow orders of a part: each that waits or runs, by the name of the variable it moves, so that whoever looks sees where it goes,
// how far it is and when it is there. One that is done, or that the protection or a controller has ended, is not there any more.
import type { Data, Named } from '@leitbild/scenario'
import type { ProcessPlantRamp } from '../../plugins/process-plant/runtime/index.ts'
import type { Word } from './words.ts'

export type Slow = Pick<ProcessPlantRamp, 'from' | 'target' | 'startedAtMs' | 'durationMs'>
/** `now`: what the variable is; `secondOf`: the second of the session that a time of the plant is. */
export const slowOrder = ({ tell }: Word, { from, target, startedAtMs, durationMs }: Slow, now: number, secondOf: (elapsedMs: number) => number): Named<Data> => ({
  from: tell(from), to: tell(target), 'so-far': target === from ? 1 : +((now - from) / (target - from)).toFixed(3), 'there-at': secondOf(startedAtMs + durationMs),
})
