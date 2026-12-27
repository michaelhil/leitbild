// The quarry: the engine that moves machines and stone, and counts tasks. Machines go on by machines.ts, a task by the law it has
// today (counting.ts). Nothing is held between two computings: what each needs to go on is in its variables.
import type { CarriedOut, Data, EngineCode, Named, Read, Refusal, Requested } from '@leitbild/scenario'
import type { MachineState } from '../../plugins/shared-place/model.ts'
import { metresBetween, taskAfter } from '../../plugins/shared-place/task.ts'
import { taskOf, toldOf } from './counting.ts'
import { ASSUMED, LEFT_OUT, type Levers, type Machine, machineOf, onward, STEP, stands, tonnes, variablesOf, works } from './machines.ts'

type Heap = { readonly name: string; readonly lon: number; readonly lat: number; readonly reaches: number; readonly stone: number }
type Task = { readonly name: string; readonly at: readonly [number, number]; readonly parameters: Named<Data>; readonly variables: Named<Data> }
/** Everything the engine moves, as it is now. */
type Quarry = { readonly machines: ReadonlyMap<string, Machine>; readonly heaps: ReadonlyMap<string, Heap>; readonly tasks: readonly Task[]; readonly ground: number }

const no = (why: string, instead: string): Refusal => ({ done: false, why, instead })
const orRefuse = <T extends object>(does: () => T): T | Refusal => {
  try { return does() }
  catch (fault) { return no((fault as Error).message, 'Send what is missing, or take that component out.') }
}
/** How many steps lie before a time, and how many steps a task is counted after: once a second, as the law was made for. */
const stepsAt = (time: number): number => Math.floor(time / STEP + 1e-6), COUNTED = Math.round(1 / STEP)
/** The levers it has. Any other is refused, and what moves the bucket and the body is an action. */
const LEVERS = ['go', 'turn', 'brake', 'horn'] as const

const quarryOf = (read: Read): Quarry => {
  const machines = new Map<string, Machine>(), heaps = new Map<string, Heap>(), tasks: Task[] = []
  for (const name of read.moves) {
    const here = read.component(name)!
    if (here.ofs.includes('quarry/stone-work')) continue
    const { where } = here, on = where !== undefined && 'lon' in where ? where : undefined
    if (here.ofs.includes('quarry/heap') || here.ofs.includes('quarry/task')) {
      if (on === undefined) throw new Error(`${name} is not put on the earth: say its lon and lat, or those of the scenario around it`)
      if (here.ofs.includes('quarry/heap')) heaps.set(name, { name, lon: on.lon, lat: on.lat, reaches: here.parameters.reaches as number, stone: here.variables.stone as number })
      else tasks.push({ name, at: [on.lon, on.lat], parameters: here.parameters, variables: here.variables })
    } else {
      const inner = (of: string) => {
        const found = here.contains.map(one => [one, read.component(one)!] as const).find(([, one]) => one.ofs.includes(of))
        if (found === undefined) throw new Error(`${name} contains no ${of}`)
        return found
      }
      machines.set(name, machineOf(name, here, inner('quarry/driver'), inner('quarry/stone-work')))
    }
  }
  for (const { name, parameters } of tasks) {
    const { carrier } = taskOf(parameters, {})
    // One that was taken out is told by the session as a name that leads nowhere, and the task waits for it.
    if (!machines.has(carrier) && read.component(carrier) !== undefined) throw new Error(`${name}: its carrier ${carrier} is no machine of this quarry`)
  }
  return { machines, heaps, tasks, ground: read.component(read.engine)!.variables['on the ground'] as number }
}

type Place = { readonly lon: number; readonly lat: number }
const between = (a: Place, b: Place): number => metresBetween([a.lon, a.lat], [b.lon, b.lat])
const nearest = <T extends Place>(all: Iterable<T>, to: Place, near: (one: T) => number): T | undefined =>
  [...all].filter(one => between(one, to) <= near(one)).sort((a, b) => between(a, to) - between(b, to))[0]
const heapAt = ({ heaps }: Quarry, m: Machine): Heap | undefined => nearest(heaps.values(), m, heap => heap.reaches + m.length / 2)
/** The truck that a loader can empty its bucket into now. */
const truckAt = ({ machines }: Quarry, m: Machine): Machine | undefined =>
  nearest([...machines.values()].filter(other => !other.digs && stands(other) && !works(other) && other.load < other.takes), m, truck => (truck.length + m.length) / 2)

/** The stone goes where it goes, and none is lost. */
const stoneMoves = (q: Quarry, m: Machine, fills: boolean): Quarry => {
  const machines = new Map(q.machines), heaps = new Map(q.heaps), heap = m.digs ? heapAt(q, m) : undefined
  if (fills) {
    if (heap === undefined) return q
    const takes = Math.min(tonnes(m.takes - m.load), heap.stone)
    machines.set(m.name, { ...m, load: tonnes(m.load + takes) })
    heaps.set(heap.name, { ...heap, stone: tonnes(heap.stone - takes) })
    return { ...q, machines, heaps }
  }
  const truck = m.digs ? truckAt(q, m) : undefined, goes = truck === undefined ? m.load : Math.min(m.load, tonnes(truck.takes - truck.load))
  machines.set(m.name, { ...m, load: tonnes(m.load - goes) })
  if (truck !== undefined) machines.set(truck.name, { ...truck, load: tonnes(truck.load + goes) })
  else if (heap !== undefined) heaps.set(heap.name, { ...heap, stone: tonnes(heap.stone + goes) })
  else return { ...q, machines, ground: tonnes(q.ground + goes) }
  return { ...q, machines, heaps }
}

/** The machines as the law of a task reads them. */
const heardOf = ({ machines }: Quarry): Named<MachineState> => Object.fromEntries([...machines.values()].map(m => [m.name, {
  label: m.label, at: [m.lon, m.lat], heading: 0, ...(m.taken ? { by: m.driver } : {}),
  readings: [{ id: 'speed', label: 'Speed', unit: 'km/h', value: Math.abs(m.speed) }, { id: 'load', label: 'Load', unit: 't', value: m.load }],
}]))
const counted = (q: Quarry): Quarry => {
  const heard = heardOf(q)
  return { ...q, tasks: q.tasks.map(task => {
    const now = taskOf(task.parameters, task.variables)
    if (heard[now.carrier] === undefined) return task
    // The list of who drove is not kept: taskOf leaves it empty.
    const next = taskAfter(now, task.at, heard, 1)
    return next === undefined ? task : { ...task, variables: toldOf({ ...now, state: next }) }
  }) }
}

/** A request that held the levers and has ended is told here (105), and no other: its hand is gone, or the way to it was lost. The levers
 *  go to rest, if they still stand as it held them. */
const letGo = (q: Quarry, read: Read): Quarry => read.requested.filter(({ action, done }) => action === 'move the levers' && done).reduce((now, { component, with: sent }) => {
  const m = now.machines.get(component)
  if (m === undefined || !LEVERS.every(lever => sent[lever] === undefined || m.levers[lever] === sent[lever])) return now
  return { ...now, machines: new Map(now.machines).set(component, { ...m, levers: { ...m.levers, go: 0, turn: 0, brake: 0, horn: 0 } }) }
}, q)

const step = (before: Quarry, n: number): Quarry => {
  let q = before
  for (const name of before.machines.keys()) {
    const was = q.machines.get(name)!, { machine, 'lets go': letsGo } = onward(was)
    q = { ...q, machines: new Map(q.machines).set(name, machine) }
    if (letsGo) q = stoneMoves(q, machine, was.does === 'digs')
  }
  return n % COUNTED === 0 ? counted(q) : q
}

export const engine: EngineCode = started => {
  const unfit = orRefuse(() => quarryOf(started))
  if ('done' in unfit) return unfit
  return {
    compute: (until, read) => orRefuse(() => {
      let q = letGo(quarryOf(read), read)
      for (let n = stepsAt(read.computedTo) + 1; n <= stepsAt(until); n++) q = step(q, n)
      return { variables: {
        [read.engine]: { 'on the ground': q.ground },
        ...Object.assign({}, ...[...q.machines.values()].map(variablesOf)) as Named<Named<Data>>,
        ...Object.fromEntries([...q.heaps.values()].map(heap => [heap.name, { stone: heap.stone }])),
        ...Object.fromEntries(q.tasks.map(task => [task.name, task.variables])),
      } }
    }),
    carryOut: (request, read) => orRefuse(() => (request.component === read.engine
      ? { done: true, told: 'What is not worked out in this quarry, and what is assumed.', tells: { 'left out': LEFT_OUT, assumed: ASSUMED } }
      : carriedOut(request, quarryOf(read)))),
  }
}

const carriedOut = ({ component, action, from, with: sent }: Requested, q: Quarry): CarriedOut | Refusal => {
  const m = [...q.machines.values()].find(one => one.name === component || one.stoneWork === component)
  if (m === undefined) return no('It is in no machine of this quarry.', 'Request it of the one in a wheel loader or a truck.')
  if (from !== m.driver) return no('Only its driver moves it.', `Take the role ${m.driver} and request it from there.`)
  const now = (next: Machine, told: string): CarriedOut => ({ done: true, told, variables: variablesOf(next) })
  if (action === 'move the levers') {
    const other = Object.keys(sent).find(lever => !(LEVERS as readonly string[]).includes(lever) && sent[lever] !== 0)
    if (other !== undefined) return no(`The lever ${other} moves nothing in this quarry: what it does to the machine is not worked out here.`, `Send ${LEVERS.join(', ')}; and request ${m.digs ? 'dig or empty' : 'empty'} for the stone.`)
    const levers: Levers = { ...m.levers, ...Object.fromEntries(LEVERS.flatMap(lever => (typeof sent[lever] === 'number' ? [[lever, sent[lever]]] : []))) }
    return now({ ...m, levers }, `Its levers: ${LEVERS.map(lever => `${lever} ${levers[lever]}`).join(', ')}.`)
  }
  if (works(m)) return no(`It ${m.does} now.`, 'Request it again when it stands.')
  if (!stands(m)) return no('It drives.', 'Let go of its levers, and request it again when it stands.')
  if (action === 'dig') {
    if (!m.digs) return no('A truck does not dig.', 'Let a wheel loader fill it.')
    const heap = heapAt(q, m)
    if (heap === undefined) return no('It stands at no heap.', 'Drive up to a heap: the bucket reaches it from the foot of the heap.')
    if (heap.stone <= 0) return no('No stone is left in the heap.', 'Drive to another heap.')
    if (m.load >= m.takes) return no('Its bucket is full.', 'Empty it first.')
    return now({ ...m, does: 'digs', doesFor: 0 }, `It digs in ${heap.name}.`)
  }
  if (m.load <= 0) return no('It is empty.', m.digs ? 'Dig first.' : 'Let a wheel loader fill it first.')
  const into = m.digs ? truckAt(q, m)?.name ?? heapAt(q, m)?.name : undefined
  return now({ ...m, does: 'empties', doesFor: 0 }, into === undefined ? 'It empties onto the ground where it stands.' : `It empties into ${into}.`)
}
