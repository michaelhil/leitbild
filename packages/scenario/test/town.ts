// More for the tests: vehicles and the street that moves them, a room with instruments, a log, and an engine that watches.
// And what every test of a session begins with.
import { expect } from 'bun:test'
import {
  type Answer, type Data, type Definitions, type Done, type EngineCode, type Given, type Named, type Refused, type Seen, type Session,
    checkAnswer, definitionsInMemory, startSession,
} from '../src/index.ts'
import { definitions, pwr } from './plant.ts'

export const ONE = 'person one', TWO = 'person two', ADA = 'ai ada', from = '/instructor', PUMP = '/plant/unit/rcp-a',
  BUS = '/plant/unit/bus', UNIT = '/plant/unit'
export const definition = (name: string, means: string, more: object = {}): object => ({ form: 'definition/1', name, means, ...more })
export const scenario = (name: string, contains: object, more: object = {}): object =>
  definition(name, 'A scenario for one test.', { contains: { instructor: { of: 'site/instructor' }, ...contains }, ...more })

/** It drives what it moves, and stops at the end of the road: 100 m. It takes vehicles in and out when that is requested of it. */
const street: EngineCode = () => ({
  compute: (to, read) => {
    const variables: { [name: string]: Named<Data> } = {}, refuses: { component: string; action: string; with: Named<Data>; from?: string;
    done: false; why: string }[] = []
    for (const name of read.moves) {
      const { variables: now, parameters } = read.component(name)!, going = now.going === true || (typeof now.starts === 'number' && to >= now.starts)
      if (parameters.speed === 7) return { done: false, why: 'nothing drives at 7 here', instead: 'Send another speed.' }
      if (typeof now.starts === 'number' && to >= now.starts && now.along === 100)
        { refuses.push({ component: name, action: 'start later', with: {}, from: '/instructor', done: false, why: 'the road ends here' });
        variables[name] = { starts: null }; continue }
      const along = going ? Math.min(100, (now.along as number) + (parameters.speed as number) * (to - read.computedTo)) : now.along as number
      if (going) variables[name] = { going: along < 100, along, starts: null, at: { pos: [along, 0, 0], turn: 0 } }
    }
    return { variables, refuses }
  },
  carryOut: (request, read) => {
    if (request.action === 'bring') return { done: true,
      takesIn: { [request.with.as as string]: { of: 'road/ambulance', parameters: { speed: 3 } } } }
    if (request.action === 'send out') return { done: true, takesOut: [`${read.engine}/${request.with.as as string}`] }
    if (request.action === 'start later')
      return { done: true, told: 'It will start at 3 s.', time: 3, variables: { [request.component]: { starts: 3 } } }
    if (request.action === 'look at') return { done: true, told: 'That far.',
      tells: { from: request.from ?? null, where: (request.where?.where ?? null) as Data } }
    return { done: true, variables: { [request.component]: { going: request.action === 'start' } } }
  },
})
/** A log, as plainly as one can be: every computing it writes each variable it names, where it differs from the last line. */
const log: EngineCode = () => ({
  compute: (to, read) => {
    const own = read.component(read.engine)!, last: { [name: string]: Data } = {}, writes: { [name: string]: { [name: string]: Data } } = {}
    for (const line of read.written) for (const [variable, x] of Object.entries(line.variables ?? {})) last[`${line.component}.${variable}`] = x
    for (const name of own.parameters.of as string[]) {
      const [component, variable] = name.split('.') as [string, string], now = read.component(component)?.variables[variable]
      if (now !== undefined && now !== last[name]) writes[component] = { ...writes[component], [variable]: now }
    }
    return { writes, cuts: to - (own.parameters.back as number), variables: { [read.engine]: { 'whole from': read.written[0]?.n ?? 0 } } }
  },
})
export const code: { readonly [name: string]: EngineCode } = { pwr, street, log }
export const town: readonly object[] = [
  ...definitions,
  definition('road/ambulance', 'An ambulance.', {
    parameters: { speed: { is: 2, unit: 'm/s', limits: [0, 50], means: 'how fast it drives' },
      home: { sort: 'name', means: 'the component it belongs to' } },
    variables: { going: { is: false, means: 'whether it drives' }, along: { is: 0, unit: 'm', means: 'how far it has driven' },
      starts: { sort: 'number', means: 'when it will start' } },
    actions: {
      start: { means: 'drive' }, stop: { means: 'stand' }, 'start later': { means: 'drive in a while' },
      'look at': { means: 'tell where a point is', with: { where: { sort: 'data', means: 'the point' } },
        tells: { sort: 'data', means: 'the point, counted from "/"' } },
    },
  }),
  definition('road/crew ambulance', 'An ambulance with a cab.', { of: 'road/ambulance', contains: { cab: { of: 'road/cab' } } }),
  definition('road/cab', 'The cab of a vehicle.', { role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'], 'at most': 1 } }),
  definition('road/street', 'A street. It moves the vehicles in it and beside it.', {
    engine: { code: 'street', moves: ['road/ambulance'] },
    actions: { bring: { means: 'take a vehicle in', with: { as: { sort: 'text', means: 'its name' } } },
      'send out': { means: 'take one out', with: { as: { sort: 'text', means: 'its name' } } } },
  }),
  definition('road/town', 'What is put into it is in it.', { contains: {} }),
  definition('room/indicator', 'A round gauge. It shows one number.', { parameters: { label: { is: '', means: 'what is written on it' } },
    variables: { shows: { sort: 'number', means: 'the number it shows' } } }),
  definition('room/switch', 'A switch with two positions.', { variables: { 'is on': { is: false, means: 'its position' } },
    actions: { on: { means: 'switch it on' }, off: { means: 'switch it off' } } }),
  definition('room/operator', 'A chair in a room.', { role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'] } }),
  definition('room/designer', 'Whoever builds the room.', { role: { for: ['person', 'ai'], sees: ['.'], requests: ['.'], changes: ['.'] } }),
  definition('room/room', 'A room with a chair and a gauge.',
    { contains: { operator: { of: 'room/operator' }, gauge: { of: 'room/indicator' }, 'pump switch': { of: 'room/switch' } } }),
  definition('tools/log', 'A log. It writes down how variables ran.', {
    engine: { code: 'log', moves: [] },
    parameters: { of: { sort: ['name'], is: [], means: 'what it writes' }, back: { is: 600, unit: 's', means: 'how far back' } },
    variables: { 'whole from': { is: 0, means: 'from which line on it is whole' } },
  }),
  scenario('site/town', { street: { of: 'road/street' }, amb: { of: 'road/ambulance', at: { pos: [5, 5, 0], turn: 90 } },
    plant: { of: 'site/plant' }, room: { of: 'room/room' } }),
]

export type Begun = { readonly answer: Answer; readonly session: Session; readonly port: Definitions }
export const begin = async (name = 'site/town', more: readonly object[] = [], given: Partial<Given> = {}): Promise<Begun> => {
  const port = given.definitions ?? definitionsInMemory([...town, ...more]),
    { answer, session } = await startSession({ code, name: 'try-1', by: ONE, scenario: name, ...given, definitions: port })
  return { answer, session: session!, port }
}
export const done = (answer: Answer): Done => {
  expect(answer).toMatchObject({ done: true })
  expect(checkAnswer(answer).faults).toBeUndefined()
  return answer as Done
}
export const refused = (answer: Answer, because: string, words: string): Refused => {
  expect(answer).toMatchObject({ done: false, because })
  expect((answer as Refused).why).toContain(words)
  expect(checkAnswer(answer).faults).toBeUndefined()
  return answer as Refused
}
/** An agent at a role: what it looks at and requests, in few words. */
export type Hand = {
  look(component: string, more?: object): Promise<Done>
  seen(component: string): Promise<Seen>
  variables(component: string): Promise<Named<Data>>
  tryTo(action: string, component: string, sent?: object, more?: object): Promise<Answer>
  to(action: string, component: string, sent?: object, more?: object): Promise<Done>
}
export const handOf = (session: Session, agent: Parameters<Session['send']>[0] = ONE, role = from): Hand => {
  const look: Hand['look'] = async (component, more = {}) => done(await session.look(agent, { from: role, component, ...more }))
  const tryTo: Hand['tryTo'] = (action, component, sent, more = {}) => session.request(agent,
    { from: role, component, action, ...(sent ? { with: sent as Named<Data> } : {}), ...more })
  const seen: Hand['seen'] = async component => (await look(component)).seen as Seen
  return { look, seen, tryTo, variables: async component => (await seen(component)).variables ?? {}, to: async (...sent) =>
    done(await tryTo(...sent)) }
}
/** A session in which the one who started it has taken the instructor's desk. */
export const atDesk = async (name?: string, more?: readonly object[], given?: Partial<Given>): Promise<Hand & Begun> => {
  const begun = await begin(name, more, given)
  done(begun.answer)
  done(await begun.session.request(ONE, { component: from, action: 'take' }))
  return { ...begun, ...handOf(begun.session) }
}
