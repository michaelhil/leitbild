// What the tests of the lead-cooled plant's five scenarios share: what each of them holds, and a session of one, led as it is meant: a person
// has the instructor's role, and an AI has the desk where the scenario lets one run the plant; where it does not, another person has it. Each
// scenario has a test file of its own, so that they run side by side; `scenarios.test.ts` holds what is so of all five, and the first of them.
import { expect } from 'bun:test'
import { join } from 'node:path'
import { type Data, type Definition, type FileForm, type Line, type Named, type Use, namesIn } from '@leitbild/scenario'
import { lookAtDefinitions } from '../../../session-server/look-at-definitions.ts'
import { start, store } from './definitions.ts'

export const { definitions, clear } = await store()

/** With no action it requests nothing: it only says something. */
type Moment = readonly [name: string, time: number, action?: string]
type Said = {
  /** An AI may run the plant by itself, from the desk. It is said here and not read from the scenario, so that a line that is missing there, or one too many, is noticed. */
  readonly ai?: true
  readonly start: 'full-power' | 'third-day'; readonly steps: readonly string[]; readonly moments: readonly Moment[]; readonly procedure: string
  /** Where what happens is written: in a file nobody is given, or in the scenario, where its own page says beforehand what happens. */
  readonly where?: 'file' | 'scenario'
  /** Words that say what it was: the desk reads none of them before a moment says it, and the definitions never hold one. */
  readonly tells?: readonly string[]
}
/** What each holds of the scene it was moved from: where the unit begins, the steps of its guide in order, what happens when, and the
 *  procedure its guide sends the desk to. */
export const FIVE: { readonly [scenario: string]: Said } = {
  'lfr-01': { ai: true, start: 'full-power', steps: ['display', 'pump', 'load', 'trip', 'after', 'reset'], moments: [], procedure: 'lfr01-trip' },
  'lfr-01-start-up-again': { start: 'third-day', steps: ['display', 'reset', 'banks', 'approach', 'critical', 'automatic', 'warm', 'grid', 'look-back'], moments: [], procedure: 'lfr01-start' },
  'lfr-01-steam-in-the-gas': {
    ai: true, start: 'full-power', steps: ['display', 'first-alarm', 'procedure', 'decide', 'message', 'second-alarm', 'act', 'look-back'],
    moments: [['gas-changes', 180, 'moisture-meter-off'], ['message', 2_700, 'moisture-meter-changed'], ['gas-changes-again', 3_600, 'tube-leaks'], ['what-it-was', 7_200]], procedure: 'lfr01-gas', where: 'file',
    tells: ['meter was off', 'tube leaked', 'No steam got into the gas'],
  },
  'lfr-01-third-day': {
    ai: true, start: 'third-day', steps: ['display', 'between', 'power', 'batteries', 'dampers', 'hold', 'back', 'look-back'],
    // 48 hours after the power went. Of two at one second the one whose name comes first is first: the grid, then the diesels.
    // What it is about says that the power goes after a minute and stays away for 48 hours: so its moments stand in the scenario.
    moments: [['power-goes', 60, 'all-power-lost'], ['power-comes-1-grid', 172_860, 'grid-back'], ['power-comes-2-diesels', 172_860, 'diesels-back']], procedure: 'lfr01-nopower', where: 'scenario',
  },
  'lfr-01-which-reading-is-right': {
    start: 'full-power', steps: ['display', 'first-alarm', 'procedure', 'decide', 'message', 'second-alarm', 'act', 'look-back'],
    moments: [['outlet-changes', 180, 'outlet-b-high'], ['message', 2_700, 'outlet-thermometer-changed'], ['outlet-changes-again', 3_600, 'outlet-a-low'], ['what-it-was', 7_200]], procedure: 'lfr01-outlet', where: 'file',
    tells: ['read too high', 'read too low', 'rods followed A'],
  },
}

/** The hours since the trip, as the unit's log sheet has them. */
export const hoursOf = (unit: Named<Data>): readonly Named<Data>[] => (unit.sheet as { readonly list?: readonly Named<Data>[] } | null | undefined)?.list ?? []
export const PERSON = 'person one', AI = 'ai one', ENGINES = join(import.meta.dir, '../..')
/** At a speed that is a power of two every second of the session is reached exactly, so a moment comes at its second and not a little after. */
const SPEED = 256
export const inside = (around: Pick<Use, 'contains'> | undefined, name: string): Use => {
  const one = around?.contains?.[name]
  if (!one) throw new Error(`${name} is not written there`)
  return one
}
const saidOf = (use: Use): Named<Data> => use.parameters ?? {}
/** The steps of a scenario's guide as they are written, in the order of their numbers. */
export const stepsOf = (written: Definition): readonly (readonly [string, Named<Data>])[] =>
  Object.keys(inside(written, 'guide').contains ?? {}).map(name => [name, saidOf(inside(inside(written, 'guide'), name))] as const).sort(([, a], [, b]) => Number(a.number) - Number(b.number))
/** What a desk lets the time pass from: it stands in every scenario's moments, also where the moments themselves lie in a file. */
export const SETS_SPEED = 'tools/moments/speed'
/** The file a scenario's moments lie in, as the definition of its moments names it. Undefined: they stand in the scenario. */
export const fileOf = async (written: Definition): Promise<FileForm | undefined> => (await definitions.read(String(inside(written, 'moments').of)))?.engine?.files?.[0]
/** The moments of a scenario by name, wherever they are written. What sets the speed stands beside them and is none. */
export const momentsOf = async (written: Definition): Promise<readonly (readonly [string, Named<Data>])[]> => {
  const file = await fileOf(written), all = file === undefined ? inside(written, 'moments').contains ?? {} : await Bun.file(join(ENGINES, file.file)).json() as Named<Use | null>
  return Object.entries(all).flatMap(([name, moment]) => (moment && moment.of !== SETS_SPEED ? [[name, saidOf(moment)] as const] : []))
}
/** Every definition an agent is given when it looks at the definitions of what it may start and request: the scenario, what is filed under its
 *  name, and every definition that one of them names, down to the last part. The list of what can happen to any lead-cooled unit is left
 *  out: it is open to all, and says what can happen, not what will. */
const given = new Map<string, string>()
const givenTo = async (scenario: string): Promise<string> => {
  if (given.has(scenario)) return given.get(scenario)!
  const read = new Map<string, Definition>(), plain = (name: string): string => name.split('#')[0]!
  for (const next = [scenario, ...definitions.names(scenario).map(plain)]; next.length > 0;) {
    const name = next.pop()!
    if (read.has(name) || name === 'lead-plant/events') continue
    const answer = await lookAtDefinitions(definitions, name => !name.startsWith('agent/'), { do: 'look at definitions', name }, 100)
    if (!answer.done || typeof answer.seen !== 'object' || !('form' in answer.seen)) throw new Error(`${name} is not given: ${JSON.stringify(answer).slice(0, 200)}`)
    read.set(name, answer.seen)
    next.push(...namesIn(answer.seen).map(plain))
  }
  expect([...read.keys()]).toEqual(expect.arrayContaining(['lead-plant/unit', 'lead-plant/part/core', 'lead-plant/procedures', 'tools/moments', 'tools/guide/step']))
  given.set(scenario, JSON.stringify([...read.values()]))
  return given.get(scenario)!
}

let tries = 0
/** A session of a scenario: a person leads it, and whoever the desk is for operates the plant: an AI where the scenario says so. */
export const begin = async (scenario: string, from: typeof definitions = definitions, step = 1) => {
  const written = await from.read(scenario)
  if (written === undefined) throw new Error(`${scenario} is not written`)
  const { session, answer, at } = await start(from, scenario, `try-${++tries}`, '/instructor', {}, step), forAI = FIVE[scenario]!.ai === true, operator = forAI ? AI : 'person two'
  expect(await session.request(AI, { component: '/desk', action: 'take' })).toMatchObject(forAI ? { done: true } : { done: false, because: 'role' })
  if (!forAI) expect(await session.request(operator, { component: '/desk', action: 'take' })).toMatchObject({ done: true })
  const desk = at('/desk', operator), instructor = at('/instructor'), moments = FIVE[scenario]!.moments, said = await momentsOf(written)
  expect(await instructor.act('/', 'set', { session: { speed: SPEED } })).toMatchObject({ done: true })
  let time = 0
  /** Time passes up to a second of the session, with the desk looking on so that the session does not rest. The last three seconds pass one
   *  by one whatever the step is: what a moment does shows in the plant a round later, and the guide follows it a round after that. */
  const to = async (second: number): Promise<void> => {
    for (let left = (second - 3 - time) / SPEED; left > 0; left -= 16) { await session.pass(Math.min(16, left)); await desk.look('/unit') }
    for (let left = Math.min(3, second - time); left > 0; left--) await session.pass(1 / SPEED)
    time = second
    expect((await session.look(operator, { from: '/desk', component: '/unit' })).time).toBe(second)
  }
  /** The moments that have come, as the instructor reads them: each with its second, and whether what it requested was done. */
  const came = async (): Promise<unknown[]> => {
    const there = (await instructor.look('/moments')).seen.contains as Named<{ readonly variables?: Named<Data> } | undefined>
    return moments.flatMap(([name]) => { const { 'came at': at, done } = there[name]?.variables ?? {}; return at === undefined ? [] : [[name, at, done]] })
  }
  /** The card of the guide says the step as it is written. */
  const card = async (step: string): Promise<void> => {
    const { label, say } = saidOf(inside(inside(written, 'guide'), step))
    expect(await desk.variables('/guide/card')).toMatchObject({ step, label: label!, say: say!, ended: false })
  }
  const goOn = async (): Promise<void> => { expect(await desk.act('/guide/card', 'go on')).toMatchObject({ done: true }) }
  /** Everything the desk may read: what it sees, the unit with all that is in it however deep, what it took in from the shelves included,
   *  the two cards, and every line written down for it. */
  const everything = async (): Promise<string> => {
    const look = (component?: string) => session.look(operator, { from: '/desk', ...(component === undefined ? {} : { component }), since: 0 })
    const under = async (component: string): Promise<unknown[]> => {
      const read = await look(component), inIt = Object.keys((read as { seen?: { contains?: Named<unknown> } }).seen?.contains ?? {})
      return [read, ...(await Promise.all(inIt.map(name => under(`${component}/${name}`)))).flat()]
    }
    return JSON.stringify([await look(), await look('/'), ...await under('/unit'), await look('/guide/card'), await look('/moments/card')])
  }
  /** Of what can happen, of what did and of what is to come the desk reads no word: not the component, not an event by its name, not
   *  what a moment is called that tells nothing or has not come, and not what it was before a moment that has come says so. And where the
   *  moments lie in a file, the definitions tell no more, and never what it was. */
  const nothingOfEvents = async (): Promise<void> => {
    const read = await everything(), events = moments.flatMap(([, , action]) => action ?? []), tells = FIVE[scenario]!.tells ?? []
    const untold = said.flatMap(([, { say, time: at, label }]) => (say === undefined || (at as number) > time ? [String(label)] : []))
    const unsaid = tells.filter(word => !said.some(([, { say, time: at }]) => (at as number) <= time && String(say ?? '').includes(word)))
    expect(read.length).toBeGreaterThan(30_000)
    for (const word of ['events', '/engine-desk', ...untold, ...unsaid]) expect({ word, read: read.includes(word) }).toEqual({ word, read: false })
    // An event by its name, and not as a part of another: the procedure "Steam in the gas?" has a way that is called a-tube-leaks, as it
    // has one for every answer.
    for (const word of events) expect({ word, read: new RegExp(`(?<![\\w-])${word}(?![\\w-])`).test(read) }).toEqual({ word, read: false })
    if (FIVE[scenario]!.where === 'scenario') return
    const told = await givenTo(scenario)
    for (const word of [...events, ...said.map(([, { label }]) => String(label)), ...tells]) expect({ word, given: told.includes(word) }).toEqual({ word, given: false })
  }
  /** What it was is said two hours after the start, on a card of its own, and by nothing before. */
  const whatItWas = async (): Promise<void> => {
    const [, { say, label }] = said.find(([name]) => name === 'what-it-was')!, tells = FIVE[scenario]!.tells!, before = (await came()).length
    await to(7_199); expect(await came()).toHaveLength(before); await nothingOfEvents()
    await to(7_202); expect((await came()).at(-1)).toEqual(['what-it-was', 7_200, undefined])
    expect(await desk.variables('/moments/card')).toMatchObject({ label: label!, say: say!, 'told at': 7_200 })
    // Every one of the words is said by now: by this card, or by the message before it.
    expect(tells.filter(word => !said.some(([, { say }]) => String(say ?? '').includes(word)))).toEqual([])
    expect(tells.filter(word => String(say).includes(word)).length).toBeGreaterThan(1)
    await nothingOfEvents()
  }
  return { session, answer, written, said, operator, desk, instructor, to, came, card, goOn, nothingOfEvents, whatItWas }
}
/** The lines of what happened to the unit, as the instructor reads them: the second and the event. */
export const happened = async ({ session }: Awaited<ReturnType<typeof begin>>): Promise<unknown[]> =>
  (((await session.look(PERSON, { from: '/instructor', component: '/', since: 0 })) as { written?: readonly Line[] }).written ?? [])
    .filter(line => line.component === '/events').map(line => [line.time, line.action, line.answer?.done])
/** The same definitions, with what a scenario lets happen after its first minute happening at this second: the hours between are not computed. */
export const sooner = (scenario: string, second: number): typeof definitions => ({ ...definitions, read: async name => {
  const one = await definitions.read(name), moments = one?.contains?.moments
  if (one?.name.split('#')[0] !== scenario || !moments) return one
  const contains = Object.fromEntries(Object.entries(moments.contains ?? {}).map(([name, moment]) => [name, moment && Number(saidOf(moment).time) > 60 ? { ...moment, parameters: { ...moment.parameters, time: second } } : moment]))
  return { ...one, contains: { ...one.contains, moments: { ...moments, contains } } }
} })
