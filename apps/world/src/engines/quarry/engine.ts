// The quarry: the engine that moves its machines and its stone, and counts its tasks. The machines and the stone go on by the laws of
// the design site's wheel loader and tipper truck (@leitbild/workplace), unchanged: this file runs them, six steps of the place for
// one of the session's, gives them what the drivers request, and says what they read. A task is counted by the law it has today
// (counting.ts). What the laws hold lives in the code while the session runs, and goes into the variable "work" when it is kept.
import type { CarriedOut, Data, EngineCode, Named, Read, Refusal, Requested } from '@leitbild/scenario'
import type { Earth } from '@shared/components'
import { STEPS } from '@leitbild/workplace'
import type { MachineState } from './laws/model.ts'
import { taskAfter } from './laws/task.ts'
import { taskOf, toldOf } from './counting.ts'
import { groundTold, TILE_IS } from './ground.ts'
import { atTruck, begins, cameTo, type Doing, EMPTY, hands, type Kind, LOADED } from './hands.ts'
import { inPlace, openQuarry, type PlaceFile } from './place.ts'

const KINDS = ['loader', 'truck'] as const, DEFINITION: Readonly<Record<Kind, string>> = { loader: 'quarry/wheel-loader', truck: 'quarry/tipper-truck' }
const CALLED: Readonly<Record<Kind, string>> = { loader: 'wheel loader', truck: 'tipper truck' }
/** Seconds a step of the session takes; steps of the place in it; and steps of the session after which a task is counted: once a
 *  second, as its law was made for. */
const TICK = 0.1, PER = Math.round(STEPS * TICK), COUNTED = Math.round(1 / TICK)
const stepsAt = (time: number): number => Math.floor(time / TICK + 1e-6)
/** Slower than this it stands, km/h. */
const STANDS = 0.5, /** Faster than this it goes one way or the other, m/s. */ ROLLS = 0.05, RAD = Math.PI / 180
/** A reading that the machine's definition calls otherwise, because one of its properties has the name. */
const SAID_AS: Readonly<Record<string, string>> = { push: 'push now', height: 'height now' }
/** Readings that are told for the ear alone, with two digits: with more each would be another at every step. */
const HEARD: readonly string[] = ['beat', 'effort', 'slip', 'stirs']
/** A switch that the machine's definition calls otherwise, because one of its variables has the name. */
const SET_AS: Readonly<Record<string, string>> = { engine: 'engine as set' }
/** Metres ahead of a loader within which `dig` looks for the heap, and how deep the stone has to lie there. */
const AHEAD = [3, 18] as const, DEEP = 0.3
/** The levers that brake, and those that make it drive. */
const BRAKES: readonly string[] = ['brake', 'brake-left'], DRIVES: readonly string[] = ['go', 'throttle']

const leftOut = (file: PlaceFile): { readonly 'left out': string[]; readonly assumed: string[] } => {
  const { repose, more, density } = file.values['wheel-loader'] as unknown as Readonly<Record<string, number>>, side = file.ground.dig.side
  return {
    'left out': [
      'One wheel loader and one tipper truck work here, in one ground with one heap. More machines, and a second heap, are not worked out.',
      `Loose stone lies only in a square of ${side} by ${side} metres. Beyond it the floor is hard, and stone that is tipped there is laid at the square's edge.`,
      'Machines, walls and the truck\'s body touch as upright boxes: a step that would go into one is not taken, and nothing breaks.',
      'The crushers and the belts of the quarry, people on foot, weather and light do nothing here.',
    ],
    assumed: [
      'The machines and the stone go by the laws of the design site\'s wheel loader and tipper truck, unchanged: engine, gears, tyres, oil, arms and body, and stone that slides to its own slope.',
      `The stone is run with the values the place's file gives for the wheel loader: it rests at ${repose} degrees, stands ${more} degrees steeper before it lets go, and weighs ${density} kg a cubic metre, loose.`,
      'A machine is in the stone\'s way: stone piles up against it and does not slide in under it, and what comes down on it falls beside it. Stone it has driven onto lies still until it has gone.',
      'dig and empty are done by hands with no skill, on the levers and switches a driver has: a bucket comes out as full as they fill it, and what falls beside the truck lies on the ground.',
      'With no driver a machine is held by its brake.',
    ],
  }
}

type Sat = { readonly kind: Kind; readonly name: string; readonly label: string; readonly driver: string; readonly stoneWork: string }
type Parts = { readonly loader: Sat; readonly truck: Sat; readonly heap: string | undefined; readonly ground: string | undefined; readonly tasks: readonly string[] }
/** What is kept beside the variables a look tells: the place as the laws hold it, and what the engine itself is in the middle of. */
/** Why its brake holds a machine, and no hand: it has no driver; or whoever pressed the brake is gone, and did not let go of it. */
type HeldBy = false | 'no driver' | 'who is gone'
type Work = { readonly of: string; readonly place: Data; readonly doing: Partial<Record<Kind, Doing>>; readonly held: Record<Kind, HeldBy>; readonly came: Partial<Record<Kind, string>>; readonly falls: Record<Kind, number>; readonly pushes?: Record<Kind, number> }

/** Seconds a machine is driven and does not move before it says so, and what it says. */
const HOLDS = 3, HELD = 'It does not move: something holds it, as stone on the ground, the heap or the other machine. Back off a little and go round it.'

const no = (why: string, instead?: string): Refusal => ({ done: false, why, ...(instead === undefined ? {} : { instead }) })
const EARLIER = 'This session was kept by an earlier version of the quarry engine and cannot go on: start the scenario anew'
const orRefuse = <T extends object>(does: () => T): T | Refusal => {
  try { return does() }
  catch (fault) { return no((fault as Error).message, 'Send what is missing, or take that component out.') }
}

/** What the engine moves, by what it is. A quarry of the laws has one loader, one truck, at most one heap and one ground: anything else
 *  is refused. The tiles of its ground are its own (./ground.ts). */
const partsOf = (read: Read): Parts => {
  const sat: Partial<Record<Kind, Sat>> = {}, heaps: string[] = [], grounds: string[] = [], tasks: string[] = []
  for (const name of read.moves) {
    const here = read.component(name)!
    if (here.ofs.includes('quarry/stone-work') || here.ofs.includes(TILE_IS)) continue
    if (here.ofs.includes('quarry/heap')) heaps.push(name)
    else if (here.ofs.includes('quarry/ground')) grounds.push(name)
    else if (here.ofs.includes('quarry/task')) {
      if (here.where === undefined || !('lon' in here.where)) throw new Error(`${name} is not put on the earth: say its lon and lat, or those of the scenario around it`)
      tasks.push(name)
    } else {
      const kind = KINDS.find(one => here.ofs.includes(DEFINITION[one]))
      if (kind === undefined) throw new Error(`${name} is no machine this quarry runs`)
      if (sat[kind] !== undefined) throw new Error(`This quarry runs one ${CALLED[kind]}: ${sat[kind].name} and ${name} are two`)
      const inner = (of: string): string => {
        const found = here.contains.find(one => read.component(one)!.ofs.includes(of))
        if (found === undefined) throw new Error(`${name} contains no ${of}`)
        return found
      }
      sat[kind] = { kind, name, label: String(here.parameters.label ?? name), driver: inner('quarry/driver'), stoneWork: inner('quarry/stone-work') }
    }
  }
  const { loader, truck } = sat
  if (loader === undefined || truck === undefined) throw new Error(`This quarry runs one wheel loader and one tipper truck in one ground: it has no ${CALLED[loader === undefined ? 'loader' : 'truck']}`)
  if (heaps.length > 1) throw new Error(`This quarry has one heap, the one its place's file lays out: ${heaps.join(' and ')} are ${heaps.length}`)
  if (grounds.length > 1) throw new Error(`This quarry has one ground, the one its place's file lays out: ${grounds.join(' and ')} are ${grounds.length}`)
  for (const name of tasks) {
    const { carrier } = taskOf(read.component(name)!.parameters, {})
    // One that was taken out is told by the session as a name that leads nowhere, and the task waits for it.
    if (carrier !== loader.name && carrier !== truck.name && read.component(carrier) !== undefined) throw new Error(`${name}: its carrier ${carrier} is no machine of this quarry`)
  }
  return { loader, truck, heap: heaps[0], ground: grounds[0], tasks }
}

const tonnes = (x: number): number => +x.toFixed(3), told = (x: number): number => +x.toFixed(4)

export const engine: EngineCode = async started => {
  const named = started.files[0]
  if (named === undefined) return no('Its definition names no file of a place.', 'Name the place\'s file under "engine", "files".')
  const file = JSON.parse(new TextDecoder().decode(await started.file(named))) as PlaceFile, earth = file.scene.place as Earth
  const parts = orRefuse(() => partsOf(started))
  if ('done' in parts) return parts
  const kept = started.component(started.engine)!.variables.work as Work | null | undefined
  if (kept && kept.of !== named) return no('What was kept of its work is of another place than it has.', 'Set "work" to null: the quarry then begins anew.')
  const stand = ({ name }: Sat): ReturnType<typeof inPlace> => {
    const here = started.component(name)!, at = (here.variables.at ?? here.where) as { readonly lon?: number; readonly lat?: number; readonly turn?: number } | undefined
    if (at?.lon === undefined || at.lat === undefined) throw new Error(`${name} is not put on the earth: say its lon and lat, or those of the scenario around it`)
    return inPlace(earth, { lon: at.lon, lat: at.lat, ...(at.turn !== undefined && { turn: at.turn }) })
  }
  const opened = orRefuse(() => ({ quarry: openQuarry(file, { loader: stand(parts.loader), truck: stand(parts.truck) }, kept?.place) }))
  if ('done' in opened) return opened
  const { quarry } = opened
  /** The ground as a session tells it (./ground.ts), where the scenario has one. Its tiles are taken into the engine itself. */
  const ground = parts.ground === undefined ? undefined : orRefuse(() => ({ told: groundTold(quarry, started.engine) }))
  if (ground !== undefined && 'done' in ground) return ground
  if (ground !== undefined) ground.told.adopt(started, parts.ground!)
  if (!kept) {
    // A scenario may begin with stone in the truck. The bucket begins empty: the laws begin a loader before the heap.
    const begins = (sat: Sat): number => { const load = started.component(sat.name)!.variables.load; return typeof load === 'number' ? load : 0 }
    if (begins(parts.loader) > 0) return no('A wheel loader begins with an empty bucket here.', `Leave "load" of ${parts.loader.name} out, and let it dig.`)
    if (begins(parts.truck) > 0) quarry.fills(begins(parts.truck))
  }
  /** What each machine is in the middle of; whether its brake holds it with no hand on it, and why; and what its last digging or
   *  emptying came to. */
  const doing: Partial<Record<Kind, Doing>> = { ...kept?.doing }, held: Record<Kind, HeldBy> = { loader: false, truck: false, ...kept?.held }, came: Partial<Record<Kind, string>> = { ...kept?.came }
  /** Stone that left each machine over an edge in the last step of the session, kg a second: out of the bucket over its lip, out of the
   *  truck's body over its tail or its sides. The engine's own count: what the laws call `stirs` also has stone that is cut free in the heap. */
  const falls: Record<Kind, number> = { loader: 0, truck: 0, ...kept?.falls }
  /** For how many steps of the session each has been driven against something that holds it; after HOLDS seconds of that it says so. */
  const pushes: Record<Kind, number> = { loader: 0, truck: 0, ...kept?.pushes }
  /** How full each is, 0 to 1: what it holds by what its bucket, or its body up to the sides, holds of this stone. */
  const full = (kind: Kind): number => { const stone = quarry.stone(); return told(Math.min(1, kind === 'loader' ? stone.bucket / quarry.holds.bucket : stone.body / quarry.holds.body)) }
  /** The parameters of each machine as the engine last read them: a switch is thrown when its parameter is set to something else. */
  const seen: Partial<Record<Kind, Named<Data>>> = kept ? { loader: started.component(parts.loader.name)!.parameters, truck: started.component(parts.truck.name)!.parameters } : {}

  /** Who has a driver now. It is read at each computing, and is not kept: who drove is not either. */
  const driven: Record<Kind, boolean> = { loader: false, truck: false }
  /** Where the stone is to go: told of both machines, and in the same words until the first task ends or is another. A driver sees it as a mark. */
  let goes: Data = null
  const goesBy = (task: { readonly where?: unknown; readonly parameters: Named<Data>; readonly variables: Named<Data> } | undefined): Data => {
    if (task === undefined || task.variables.does === 'done' || task.variables.does === 'late') return null
    const { lon, lat } = task.where as { readonly lon: number; readonly lat: number }
    return { lon, lat, to: task.parameters.label ?? null, within: task.parameters.within ?? null, there: 'Tip here' }
  }
  if (parts.tasks[0] !== undefined) goes = goesBy(started.component(parts.tasks[0]))
  const readings = (kind: Kind): Readonly<Record<string, number>> => quarry[kind].run.read() as Readonly<Record<string, number>>
  const leversOf = (kind: Kind): Record<string, number> => Object.fromEntries(quarry[kind].controls.map(({ signal }, i) => [signal, quarry[kind].state.levers[i] ?? 0]))
  /** The tonnes in the truck's body. */
  const body = (): number => readings('truck').load!
  /** The lamps that are lit: only a driver lights any. The brake lamps are for a lever that brakes: its brake, or `go` against the way it
   *  goes, and not for a machine that rolls out. */
  const lampsOf = (kind: Kind): string[] => {
    const { v } = quarry[kind].state, { brake = 0, go = 0 } = leversOf(kind)
    if (!driven[kind]) return []
    return ['head', ...(brake > 0 || go * v < 0 && Math.abs(v) > ROLLS ? ['brake'] : []), ...(v < -ROLLS ? ['reverse'] : [])]
  }
  const ends = (kind: Kind, why = ''): void => {
    const d = doing[kind]
    if (d === undefined) return
    came[kind] = `${cameTo(kind, d, readings(kind), body())}${why}`; delete doing[kind]
  }
  /** What a look tells of a machine, and of what it does with stone. */
  const toldOf1 = (kind: Kind): Named<Named<Data>> => {
    const sat = parts[kind], { run } = quarry[kind], q = readings(kind), place = run.place!(), d = doing[kind]
    return {
      [sat.name]: {
        at: quarry.onEarth(place), pitch: told(place.pitch / RAD), roll: told(place.roll / RAD), ahead: told(quarry[kind].state.v),
        ...Object.fromEntries(Object.entries(q).flatMap(([id, value]) => (typeof value === 'number' ? [[SAID_AS[id] ?? id, HEARD.includes(id) ? +value.toFixed(2) : told(value)]] : []))),
        ...leversOf(kind), full: full(kind), falls: falls[kind], lamps: lampsOf(kind), 'goes to': goes,
      },
      [sat.stoneWork]: { does: d?.what ?? (q.speed! < STANDS ? 'stands' : 'drives'), 'does for': d === undefined ? 0 : +((quarry.steps - d.began) / STEPS).toFixed(1), 'came to': came[kind] ?? null },
    }
  }
  // What a kept session is of stays as it was: where the definitions of its machines have not got what this engine tells, an earlier one kept it.
  // Where a machine stands is told of every component.
  if (kept && KINDS.some(kind => Object.entries(toldOf1(kind)).some(([name, variables]) => Object.keys(variables).some(variable => variable !== 'at' && started.component(name)?.sorts[variable] === undefined)))) return no(EARLIER)
  /** The machines as the law of a task reads them. */
  const heard = (taken: Record<Kind, boolean>): Named<MachineState> => Object.fromEntries(KINDS.map(kind => {
    const sat = parts[kind], q = readings(kind), at = quarry.onEarth(quarry[kind].run.place!())
    return [sat.name, { label: sat.label, at: [at.lon, at.lat], heading: 0, ...(taken[kind] ? { by: sat.driver } : {}), readings: [{ id: 'speed', label: 'Speed', unit: 'km/h', value: q.speed! }, { id: 'load', label: 'Load', unit: 't', value: q.load! }] }]
  }))
  /** Before the laws go on: who has a driver, and which switches were set. A machine is braked for
   *  want of a driver only where time passes: what was kept does not say who drove, and they take their machines again first. */
  const heeds = (read: Read, passes: boolean): Record<Kind, boolean> => {
    const taken = { loader: false, truck: false }
    for (const kind of KINDS) {
      const sat = parts[kind], { run, settings } = quarry[kind], here = read.component(sat.name)!
      driven[kind] = taken[kind] = read.component(sat.driver)?.taken === true
      if (passes && !taken[kind] && held[kind] !== 'no driver') { ends(kind, ' Its driver left.'); run.steer!({ brake: 1 }); held[kind] = 'no driver' }
      else if (passes && taken[kind] && held[kind] === 'no driver') { run.steer!({}); held[kind] = false }
      const before = seen[kind]
      if (before !== here.parameters) {
        for (const { id, options } of settings) {
          const to = here.parameters[SET_AS[id] ?? id]
          if (typeof to === 'string' && to !== before?.[SET_AS[id] ?? id] && options.some(option => option.id === to)) run.set({ [id]: to })
        }
        seen[kind] = here.parameters
      }
    }
    return taken
  }
  /** On by one step of the session. Where a machine digs or empties, the hands do at each step of the place what its readings ask for. */
  const step = (): void => {
    const before = quarry.left()
    for (let i = 0; i < PER; i++) {
      for (const kind of KINDS) {
        const d = doing[kind]
        if (d === undefined) continue
        const { run } = quarry[kind], next = hands(kind, d, quarry.steps, STEPS, readings(kind), run.settings)
        if (next.doing === undefined) ends(kind); else doing[kind] = next.doing
        run.steer!(next.levers)
        if (next.set) run.set(next.set)
      }
      quarry.step()
    }
    for (const kind of KINDS) {
      const { v } = quarry[kind].state, { go = 0, brake = 0 } = leversOf(kind)
      pushes[kind] = doing[kind] === undefined && Math.abs(go) >= 0.5 && brake === 0 && Math.abs(v) < ROLLS ? pushes[kind] + 1 : 0
      if (pushes[kind] * TICK >= HOLDS) came[kind] = HELD
      else if (came[kind] === HELD && Math.abs(v) >= ROLLS) delete came[kind]
    }
    const after = quarry.left()
    falls.loader = Math.round((after.bucket - before.bucket) * 1000 / TICK); falls.truck = Math.round((after.body - before.body) * 1000 / TICK)
  }
  /** What the engine told last of what the laws work out. Nobody else sets that: a machine cannot be put elsewhere or given stone by a
   *  word, since its place, its load and the ground are one. */
  let last: Named<Named<Data>> | undefined
  const variables = (tasks: Named<Named<Data>>, step: number): Named<Named<Data>> => {
    const stone = quarry.stone()
    last = {
      [started.engine]: { 'on the ground': tonnes(stone.ground), 'in the air': tonnes(stone.air) },
      ...toldOf1('loader'), ...toldOf1('truck'), ...(parts.heap !== undefined && { [parts.heap]: { stone: tonnes(stone.heap) } }),
      ...(parts.ground !== undefined && { [parts.ground]: { loose: tonnes(stone.heap + stone.ground), 'stone lies': { list: ground!.told.lies(step, quarry.tonne) as unknown as Data } } }),
    }
    return { ...last, ...tasks }
  }
  const setByOther = (read: Read): string | undefined => {
    for (const [name, said] of Object.entries(last ?? {})) {
      const now = read.component(name)?.variables ?? {}
      const other = Object.keys(said).find(variable => JSON.stringify(now[variable] ?? null) !== JSON.stringify(said[variable] ?? null))
      if (other !== undefined) return `"${other}" of ${name}`
    }
    return undefined
  }
  /** Whether stone lies before the loader's bucket. */
  const heapAhead = (): boolean => {
    const { x, y, yaw } = quarry.loader.run.place!()
    for (let ahead: number = AHEAD[0]; ahead <= AHEAD[1]; ahead += 0.5) if (quarry.loose(x + ahead * Math.cos(yaw), y + ahead * Math.sin(yaw)) > DEEP) return true
    return false
  }

  const carriedOut = ({ component, action, from, with: sent, tried, 'let go': lets, gone }: Requested): CarriedOut | Refusal => {
    const kind = KINDS.find(one => parts[one].name === component || parts[one].stoneWork === component)
    if (kind === undefined) return no('It is in no machine of this quarry.', 'Request it of the one in a wheel loader or a truck.')
    const sat = parts[kind], { run, controls } = quarry[kind], q = readings(kind), d = doing[kind]
    // It digs or empties by itself by now, or stands braked with no driver: nobody's hand is on its levers any more.
    if (lets !== undefined && (d !== undefined || held[kind] === 'no driver')) return { done: true }
    if (from !== sat.driver) return no('Only its driver moves it.', `Take the role ${sat.driver} and request it from there.`)
    const now = (said: string): CarriedOut => {
      if (tried) return { done: true, told: said }
      driven[kind] = true
      const is = toldOf1(kind)
      last = { ...last, ...is }
      return { done: true, told: said, variables: is }
    }
    if (action === 'move the levers') {
      const signals = controls.map(({ signal }) => signal), other = Object.keys(sent).find(lever => !signals.includes(lever) && typeof sent[lever] === 'number')
      if (other !== undefined) return no(`It has no lever ${other}.`, `Send ${signals.join(', ')}.`)
      const were = leversOf(kind), isSent = (lever: string): boolean => typeof sent[lever] === 'number'
      // A brake that somebody pressed stays on when they are gone: on a slope the machine would roll. It is let go by whoever moves it next, or drives.
      const stays = gone === true ? BRAKES.filter(brake => lets!.includes(brake) && were[brake]! > 0) : [], isMoved = BRAKES.some(isSent) || DRIVES.some(lever => isSent(lever) && sent[lever] !== 0)
      const isHeld = stays.length > 0 || (held[kind] === 'who is gone' && !(lets === undefined && isMoved)), off = held[kind] === 'who is gone' && !isHeld ? BRAKES.filter(brake => signals.includes(brake)) : []
      const levers = { ...were, ...Object.fromEntries(off.map(brake => [brake, 0])), ...Object.fromEntries(signals.flatMap(lever => (isSent(lever) && !stays.includes(lever) ? [[lever, sent[lever] as number]] : []))) }
      if (!tried) { ends(kind, ' A lever was moved, and that ended it.'); run.steer!(levers); held[kind] = isHeld ? 'who is gone' : false }
      return now(`Its levers: ${signals.filter(lever => levers[lever] !== 0).map(lever => `${lever} ${levers[lever]}`).join(', ') || 'all at rest'}.${d === undefined ? '' : ` It was ${d.what === 'digs' ? 'digging' : 'emptying'}: the lever ended that.`}`)
    }
    if (d !== undefined) return no(`It ${d.what} now.`, 'Request it again when that has ended; or move a lever, which ends it.')
    if (q.speed! >= STANDS) return no('It drives.', 'Let go of its levers, and request it again when it stands.')
    const starts = (what: Doing['what'], said: string): CarriedOut => {
      if (!tried) { doing[kind] = begins(what, quarry.steps, q, body()); delete came[kind]; if (held[kind]) { run.steer!({}); held[kind] = false } }
      return now(said)
    }
    if (action === 'dig') {
      if (kind !== 'loader') return no('A truck does not dig.', 'Let a wheel loader fill it.')
      if (q.load! > LOADED) return no('Its bucket holds stone.', 'Empty it first.')
      if (!heapAhead()) return no('It stands at no heap.', `Drive up to the heap and face it: it digs straight ahead, where stone lies within ${AHEAD[1]} metres.`)
      return starts('digs', 'It puts its bucket down, drives into the heap ahead and fills it.')
    }
    if (q.load! < EMPTY) return no('It is empty.', kind === 'loader' ? 'Dig first.' : 'Let a wheel loader fill it first.')
    return starts('empties', kind === 'truck' ? 'It raises its body, and the stone runs out behind it.' : atTruck(q) ? 'It raises its bucket, drives in over the truck\'s side and empties it there.' : 'It raises its bucket and empties it where it stands.')
  }

  return {
    compute: (until, read) => orRefuse(() => {
      const fits = partsOf(read)
      if (fits.loader.name !== parts.loader.name || fits.truck.name !== parts.truck.name) throw new Error('Its machines are read when it starts')
      if (until === read.computedTo) { const other = setByOther(read) ?? ground?.told.setByOther(read); if (other !== undefined) throw new Error(`${other} is worked out by the laws of the quarry and cannot be set`) }
      const taken = heeds(read, stepsAt(until) > stepsAt(read.computedTo)), tasks = new Map(fits.tasks.map(name => [name, read.component(name)!]).map(([name, here]) => [name as string, { at: (here as { where: { lon: number; lat: number } }).where, parameters: (here as { parameters: Named<Data> }).parameters, variables: (here as { variables: Named<Data> }).variables }]))
      for (let n = stepsAt(read.computedTo) + 1; n <= stepsAt(until); n++) {
        step()
        if (n % COUNTED !== 0) continue
        const now = heard(taken)
        for (const [name, task] of tasks) {
          const was = taskOf(task.parameters, task.variables)
          if (now[was.carrier] === undefined) continue
          // The list of who drove is not kept: taskOf leaves it empty.
          const next = taskAfter(was, [task.at.lon, task.at.lat], now, 1)
          // One that has ended is given back as it was.
          if (next !== undefined && next !== was.state) tasks.set(name, { ...task, variables: toldOf({ ...was, state: next }, n / COUNTED) })
        }
      }
      const first = fits.tasks[0] === undefined ? undefined : tasks.get(fits.tasks[0])
      goes = goesBy(first && { where: first.at, parameters: first.parameters, variables: first.variables })
      // The ground last: its tiles as they lie after the last step, all of them where no time passes, since the session then keeps or rests.
      const tiles = ground?.told.tell(read, stepsAt(until), until === read.computedTo)
      return {
        variables: { ...variables(Object.fromEntries([...tasks].map(([name, task]) => [name, task.variables])), stepsAt(until)), ...tiles?.variables },
        ...(tiles !== undefined && Object.keys(tiles.takesIn).length > 0 && { takesIn: tiles.takesIn }),
      }
    }),
    carryOut: (request, read) => orRefuse(() => (request.component === read.engine
      ? { done: true, told: 'What is not worked out in this quarry, and what is assumed.', tells: leftOut(file) }
      : carriedOut(request))),
    carries: read => ({ ...ground?.told.exact(), [read.engine]: { work: { of: named, place: quarry.keep(), doing, held, came, falls, pushes } satisfies Work as unknown as Data } }),
  }
}
