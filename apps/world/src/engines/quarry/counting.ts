// A task of the quarry between its component and the law that counts it (plugins/shared-place/task.ts): the engine counts with it,
// and the task's panel says it in words.
import type { Data, Named } from '@leitbild/scenario'
import type { TaskData, TaskWork } from '../../plugins/shared-place/model.ts'

/** For how many seconds of the task a machine moved, stood with a driver, and had none. */
export type Worked = { readonly moved: number; readonly stood: number; readonly nobody: number }
export const workOf = (variables: Named<Data>): readonly (readonly [string, Worked])[] => Object.entries((variables.work ?? {}) as Named<Worked>)

/** A task as the law has it. Before the first driver it has counted nothing. */
export const taskOf = (parameters: Named<Data>, variables: Named<Data>): TaskData => {
  const said = (what: string): number => { const x = parameters[what]; if (typeof x !== 'number') throw new Error(`the task says no ${what}`); return x }
  const now = (what: string): number => (variables[what] as number | null | undefined) ?? 0, { does } = variables
  if (typeof parameters.carrier !== 'string') throw new Error('the task says no carrier')
  // An engine is not told who has taken a role, only that it is taken: so the law's list of drivers stays empty.
  const work = Object.fromEntries(workOf(variables).map(([name, { moved, stood, nobody }]): [string, TaskWork] => [name, { by: [], movedS: moved, stoodS: stood, emptyS: nobody }]))
  return {
    place: '', carrier: parameters.carrier, tonnes: said('stone'), minutes: said('time'), withinM: said('within'),
    ...(does === undefined || does === 'waits' ? {} : { state: {
      spentS: now('spent'), load: now('counted'), loadedT: now('loaded'), broughtT: now('brought'), elsewhereT: now('elsewhere'), work,
      ...(does === 'done' || does === 'late' ? { ended: does } : {}),
    } }),
  }
}
const clock = (seconds: number): string => `${Math.floor(Math.round(seconds) / 60)} min ${Math.round(seconds) % 60} s`
/** What it has come to, in a sentence: said anew only when it begins and when it ends, so that a view may show it whenever it changes. */
const cameTo = ({ tonnes, minutes, state }: TaskData): string => (state?.ended === 'done' ? `The task is done: ${state.broughtT.toFixed(1)} t were brought in ${clock(state.spentS)}.`
  : state?.ended === 'late' ? `The time is over: ${state.broughtT.toFixed(1)} of ${tonnes} t were brought in ${minutes} min.`
  : `The task runs: ${tonnes} t are to be brought within ${minutes} min.`)
/** What a look tells of it. `time`: that of the session. It is counted no further once it has ended, so that is when it did. */
export const toldOf = (task: TaskData, time: number): Named<Data> => { const { state } = task; return (state === undefined ? { does: 'waits' } : {
  does: state.ended ?? 'runs', 'came to': cameTo(task), spent: state.spentS, counted: state.load, loaded: state.loadedT, brought: state.broughtT, elsewhere: state.elsewhereT, 'ended at': state.ended === undefined ? null : time,
  work: Object.fromEntries(Object.entries(state.work).map(([name, { movedS, stoodS, emptyS }]) => [name, { moved: movedS, stood: stoodS, nobody: emptyS }])),
}) }
