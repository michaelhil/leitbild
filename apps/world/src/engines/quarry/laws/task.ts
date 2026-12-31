import type { MachineState, TaskData, TaskState, TaskWork } from './model.ts'

/** A load that changes by less than this between two answers is not counted yet, t. */
const LEAST_T = 0.1
/** Slower than this a machine stands, km/h. */
const STANDS_KMH = 0.5
const EARTH_M = 6_371_000

/** Metres between two points a short way apart. */
export const metresBetween = ([lonA, latA]: readonly [number, number], [lonB, latB]: readonly [number, number]): number => {
  const rad = Math.PI / 180
  return Math.hypot((lonB - lonA) * rad * Math.cos((latA + latB) / 2 * rad), (latB - latA) * rad) * EARTH_M
}

const reading = (machine: MachineState, id: string): number => {
  const found = machine.readings.find(one => one.id === id)
  if (found === undefined) throw new Error(`The machine ${machine.label} says nothing of its ${id}`)
  return found.value
}

const idle: TaskWork = { by: [], movedS: 0, stoodS: 0, emptyS: 0 }

/**
 * The task after the place has been heard once more. `seconds` is the time since it was heard before: 0 when it was
 * silent in between, so that nothing is counted that nobody saw. The clock starts with the first driver; once the task
 * has ended nothing changes.
 */
export const taskAfter = (
  task: TaskData, at: readonly [number, number], machines: Readonly<Record<string, MachineState>>, seconds: number,
): TaskState | undefined => {
  const was = task.state
  if (was?.ended !== undefined) return was
  if (was === undefined && Object.values(machines).every(machine => machine.by === undefined)) return undefined
  const carrier = machines[task.carrier]
  if (carrier === undefined) throw new Error(`The place has no machine ${task.carrier}`)
  const load = reading(carrier, 'load')
  const before: TaskState = was ?? { spentS: 0, load, loadedT: 0, broughtT: 0, elsewhereT: 0, work: {} }
  const change = load - before.load, counts = Math.abs(change) >= LEAST_T
  const there = metresBetween(at, carrier.at) <= task.withinM
  const spentS = Math.min(task.minutes * 60, before.spentS + seconds)
  const broughtT = before.broughtT + (counts && change < 0 && there ? -change : 0)
  const work = Object.fromEntries(Object.entries(machines).map(([id, machine]) => {
    const { by, movedS, stoodS, emptyS } = before.work[id] ?? idle
    const stands = reading(machine, 'speed') < STANDS_KMH
    return [id, {
      by: machine.by === undefined || by.includes(machine.by) ? by : [...by, machine.by],
      movedS: movedS + (machine.by !== undefined && !stands ? seconds : 0),
      stoodS: stoodS + (machine.by !== undefined && stands ? seconds : 0),
      emptyS: emptyS + (machine.by === undefined ? seconds : 0),
    }]
  }))
  const done = broughtT >= task.tonnes
  return {
    spentS, work, broughtT,
    load: counts ? load : before.load,
    loadedT: before.loadedT + (counts && change > 0 ? change : 0),
    elsewhereT: before.elsewhereT + (counts && change < 0 && !there ? -change : 0),
    ...(done || spentS >= task.minutes * 60 ? { ended: done ? 'done' as const : 'late' as const } : {}),
  }
}

/** Seconds as minutes and seconds, 7:05. */
export const clockText = (seconds: number): string => {
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}
/** Tonnes to one decimal. */
export const tonnesText = (tonnes: number): string => `${tonnes.toLocaleString('en', { maximumFractionDigits: 1 })} t`

/** How the task stands, in one line. */
export const taskText = ({ tonnes, minutes, state }: TaskData): string => {
  if (state === undefined) return `The ${minutes} minutes begin when somebody sits down in a machine`
  const brought = `${tonnesText(state.broughtT)} of ${tonnesText(tonnes)}`
  if (state.ended === 'done') return `Done in ${clockText(state.spentS)}: ${brought}`
  if (state.ended === 'late') return `Time is up: ${brought}, ${tonnesText(tonnes - state.broughtT)} missing`
  return `${brought}, ${clockText(minutes * 60 - state.spentS)} left`
}
