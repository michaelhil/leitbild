import { expect, test } from 'bun:test'
import type { IsoTimestamp, SimulationClockState } from '../core/model/index.ts'
import { createSceneStepper } from './scene-stepper.ts'

const BEGIN = '2026-06-15T08:00:00.000Z' as IsoTimestamp, at = (ms: number): SimulationClockState => ({ currentTime: new Date(Date.parse(BEGIN) + ms).toISOString() as IsoTimestamp, updatedAt: BEGIN, paused: true })
const made = (config: { save?: () => Promise<void>; step?: () => void } = {}) => {
  let reached = 0, told = 0
  const stepper = createSceneStepper({ runtimeId: 'x', label: 'The things', clock: { read: () => at(0) }, startsAt: BEGIN, stepMs: 100, reachedMs: () => reached, step: () => { config.step?.(); reached += 100 }, tell: () => { told++ }, readState: () => reached, store: { load: async () => null, save: config.save ?? (async () => {}) } })
  return { stepper, reached: () => reached, told: () => told }
}

test('set to a moment, it steps there and tells, also when there is nothing left to step', async () => {
  const { stepper, reached, told } = made()
  await stepper.setClock(at(1_050)); expect([reached(), told()]).toEqual([1_000, 1])
  await stepper.setClock(at(1_050)); expect([reached(), told()]).toEqual([1_000, 2])
  await stepper.advanceTo(at(2_000)); expect([reached(), told()]).toEqual([2_000, 3]); await stepper.close()
})

test('after a failed step or save a run ahead fails too and never says that it got there; the scene can still be paused and closed', async () => {
  const quiet = console.error; console.error = () => {}
  try {
    const step = made({ step: () => { throw new Error('no law') } })
    await expect(step.stepper.advanceTo(at(500))).rejects.toThrow('no law'); await step.stepper.setClock(at(500)); expect(step.stepper.health()[0]!.state).toBe('failed'); await step.stepper.close()
    let full = true; const save = made({ save: async () => { if (full) throw new Error('disk full') } })
    await expect(save.stepper.save()).rejects.toThrow('disk full'); await expect(save.stepper.advanceTo(at(500))).rejects.toThrow('disk full'); expect(save.reached()).toBe(0)
    full = false; await save.stepper.setClock(at(500)); await save.stepper.close()
  } finally { console.error = quiet }
})
