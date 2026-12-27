// What the tests of the engine's face and of a session share: a region with a plant of two components and one engine,
// and the code of that engine. It is the whole of what an author of an engine writes: definitions as data, and one function.
import type { Data, EngineCode, Named, Variables } from '../src/index.ts'

const definition = (name: string, means: string, more: object): object => ({ form: 'definition/1', name, means, ...more })
export const definitions: readonly object[] = [
  definition('pwr/pump', 'A pump of the plant. It moves water while it runs.', {
    parameters: { capacity: { is: 40, unit: 'kg/s', limits: [0, 100], means: 'what it moves while it runs' } },
    variables: { running: { is: true, means: 'whether it runs' }, flow: { is: 0, unit: 'kg/s', means: 'what it moves now' } },
    actions: {
      start: { means: 'start it' }, stop: { means: 'stop it' },
      drive: { means: 'set how fast it turns', with: { turns: { sort: 'number', unit: 'rpm', limits: [0, 1500], means: 'turns in a minute' } } },
    },
  }),
  definition('pwr/bus', 'A bus of the plant.', { variables: { powered: { is: true, means: 'whether it has power' } } }),
  definition('pwr/unit', 'One unit of a plant, with the code that moves its pumps and its bus.', {
    engine: { code: 'pwr', moves: ['pwr/pump', 'pwr/bus'] }, takes: ['pwr/pump', 'pwr/bus'],
    parameters: { loops: { is: 2, limits: [1, 4], means: 'how many loops it has' } },
    variables: { 'left over': { is: 0, unit: 's', means: 'time its inner step has not computed yet' } },
    actions: { sum: { means: 'tell what all its pumps move together', tells: { sort: 'data', means: 'the sum, and how many pumps' } } },
    contains: { 'rcp-a': { of: 'pwr/pump' }, bus: { of: 'pwr/bus' } },
  }),
  definition('site/plant', 'A plant with one unit.', { contains: { unit: { of: 'pwr/unit' } } }),
  definition('site/instructor', 'The desk of whoever leads the exercise.',
    { role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'], changes: ['.'] } }),
  definition('site/guest', 'A chair for an AI that watches one pump.', { role: { for: ['ai'], sees: ['plant/unit/rcp-a'] } }),
  definition('site/owner', 'The desk of whoever started the session.', { role: { sees: ['.'], changes: ['.'] } }),
  definition('site/region', 'A region with one plant.', {
    session: { time: 0, speed: 1, 'when left': { it: 'rests', after: 30 } },
    contains: { instructor: { of: 'site/instructor' }, guest: { of: 'site/guest' }, owner: { of: 'site/owner' }, plant: { of: 'site/plant' } },
  }),
]

/** The inner step of the engine, in seconds. It does not divide every step of a session, so the engine carries what is left over. */
export const STEP = 0.4
/** How fast a pump's flow follows what it should move, in kg/s each second. */
const RAMP = 10
const towards = (flow: number, aim: number, seconds: number): number => flow + Math.sign(aim - flow) * Math.min(Math.abs(aim - flow), RAMP * seconds)

/** The code "pwr": it moves pumps. Everything it carries from one computing to the next is a variable. */
export const pwr: EngineCode = started => {
  if ((started.component(started.engine)?.variables['left over'] as number) < 0)
    return { done: false, why: 'it was kept with less than no time left over' }
  return {
    compute: (to, read) => {
      const own = read.component(read.engine)!, left = (own.variables['left over'] as number) + (to - read.computedTo),
        steps = Math.floor(left / STEP + 1e-9)
      if ((own.parameters.loops as number) > 3) return { done: false, why: 'it has pipes for three loops', instead: 'Send 1, 2 or 3.' }
      const variables: { [name: string]: Named<Data> } = { [read.engine]: { 'left over': Math.max(0, left - steps * STEP) } }
      for (const name of read.moves) {
        const pump = read.component(name)!, before = pump.variables.flow
        if (typeof before !== 'number') continue
        const flow = towards(before, pump.variables.running === true ? (pump.parameters.capacity as number) : 0, steps * STEP)
        if (flow !== before) variables[name] = { flow }
      }
      return { variables }
    },
    carryOut: (request, read) => {
      if (request.action === 'sum') {
        const flows = read.moves.map(name => read.component(name)!.variables.flow).filter(flow => typeof flow === 'number')
        return { done: true, told: 'What its pumps move together.', tells: { sum: flows.reduce((a, b) => a + b, 0), pumps: flows.length } }
      }
      if (request.action === 'drive') return (request.with.turns as number) > 1200
        ? { done: false, why: 'its motor turns at most 1200 times a minute', instead: 'Send 1200 or less.' } : { done: true }
      const variables: Variables = { [request.component]: { running: request.action === 'start' } }
      return { done: true, variables }
    },
  }
}
