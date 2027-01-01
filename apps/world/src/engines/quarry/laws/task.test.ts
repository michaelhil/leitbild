import { expect, test } from 'bun:test'
import type { MachineState, TaskData, TaskState } from './model.ts'
import { metresBetween, taskAfter, taskText } from './task.ts'

const there = [11.474726, 59.004665] as const, away: [number, number] = [11.474222, 59.00436]
const task: TaskData = { place: 'halden-quarry', carrier: 'truck', tonnes: 12, minutes: 10, withinM: 12 }
const machine = (label: string, { at = away, speed = 0, load = 0, by }: { at?: [number, number]; speed?: number; load?: number; by?: string }): MachineState =>
  ({ label, at, heading: 0, readings: [{ id: 'speed', label: 'Speed', unit: 'km/h', value: speed }, { id: 'load', label: 'Load', unit: 't', value: load }], ...(by === undefined ? {} : { by }) })
type Said = Parameters<typeof machine>[1]
/** The place heard once a second, each time as it says. */
const heard = (said: ReadonlyArray<{ truck?: Said; loader?: Said; seconds?: number }>, state?: TaskState): TaskState | undefined =>
  said.reduce<TaskState | undefined>((was, { truck = {}, loader = {}, seconds = 1 }) =>
    taskAfter({ ...task, ...(was === undefined ? {} : { state: was }) }, there, { truck: machine('Truck', truck), loader: machine('Loader', loader) }, seconds), state)

test('the clock starts with the first driver, and each machine\'s time is told apart', () => {
  expect(heard([{}, {}])).toBeUndefined()
  const state = heard([{}, { loader: { by: 'Anna' }, seconds: 0 }, { loader: { by: 'Anna', speed: 6 } }, { loader: { by: 'Anna' }, truck: { by: 'Bo' } }, { loader: { by: 'Cy' }, truck: { by: 'Bo', speed: 9 } }])!
  expect(state.spentS).toBe(3)
  expect(state.work).toEqual({ loader: { by: ['Anna', 'Cy'], movedS: 1, stoodS: 2, emptyS: 0 }, truck: { by: ['Bo'], movedS: 1, stoodS: 1, emptyS: 1 } })
})

test('stone counts where it belongs, is told apart elsewhere, and all of it ends the task', () => {
  const by = 'Bo', at: [number, number] = [there[0], there[1]]
  const filled = heard([{ truck: { by } }, { truck: { by, load: 7 } }, { truck: { by, load: 13.5 } }, { truck: { by, load: 13.46 } }, { truck: { by, load: 13 } }])!
  expect(filled.loadedT).toBeCloseTo(13.5)
  expect(filled.elsewhereT).toBeCloseTo(0.5)
  const half = heard([{ truck: { by, at, load: 13 } }, { truck: { by, at, load: 6 } }], filled)!
  expect(half.broughtT).toBeCloseTo(7)
  expect(half.ended).toBeUndefined()
  const done = heard([{ truck: { by, at, load: 0.9 } }], half)!
  expect(done.ended).toBe('done')
  expect(taskText({ ...task, state: done })).toBe('Done in 0:08: 12.1 t of 12 t')
  expect(heard([{ truck: { at, load: 0 }, seconds: 30 }], done)).toBe(done)
})

test('the time runs out, and says what is missing', () => {
  const late = heard([{ truck: { by: 'Bo' } }, { truck: { by: 'Bo' }, seconds: 700 }])!
  expect(late).toMatchObject({ ended: 'late', spentS: 600 })
  expect(taskText({ ...task, state: late })).toBe('Time is up: 0 t of 12 t, 12 t missing')
})

test('a tipping place is some metres wide', () => {
  expect(metresBetween(there, away)).toBeCloseTo(44.6, 0)
  expect(metresBetween(there, there)).toBe(0)
})
