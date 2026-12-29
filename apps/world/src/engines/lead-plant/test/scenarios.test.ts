// The five scenarios of the lead-cooled plant, each led as it is meant: a person has the instructor's role, an AI has the desk. Each starts
// with no fault; whoever is at the desk reads the unit and the two cards, and nothing of what can happen or is to come; the guide goes on
// as the plant answers; and what is to happen comes at its second. Where the plant would take hours, the guide is followed as far as
// minutes lead, and the test says where it stops.
//
// What a crew is to find out by itself lies in a file that only the engine of the moments reads: no look at the session and no look at
// the definitions tells it before it has come. What the scenario's own words say beforehand is not held here: what it is about, and the
// steps of its guide, whose last one says what happened; they stand in the scenario, where a look at definitions reads them.
import { afterAll, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { type Data, type Definition, type FileForm, type Line, type Named, type Use, namesIn } from '@leitbild/scenario'
import { lfrEvents } from '../laws/model.ts'
import { lookAtDefinitions } from '../../../session-server/look-at-definitions.ts'
import { start, store } from './definitions.ts'

const { definitions, clear } = await store()
afterAll(clear)

/** With no action it requests nothing: it only says something. */
type Moment = readonly [name: string, time: number, action?: string]
type Said = {
  readonly start: 'full-power' | 'third-day'; readonly steps: readonly string[]; readonly moments: readonly Moment[]; readonly procedure: string
  /** Where what happens is written: in a file nobody is given, or in the scenario, where its own page says beforehand what happens. */
  readonly where?: 'file' | 'scenario'
  /** Words that say what it was: the desk reads none of them before a moment says it, and the definitions never hold one. */
  readonly tells?: readonly string[]
}
/** What each holds of the scene it was moved from: where the unit begins, the steps of its guide in order, what happens when, and the
 *  procedure its guide sends the desk to. */
const FIVE: { readonly [scenario: string]: Said } = {
  'lfr-01': { start: 'full-power', steps: ['display', 'pump', 'load', 'trip', 'after', 'reset'], moments: [], procedure: 'lfr01-trip' },
  'lfr-01-start-up-again': { start: 'third-day', steps: ['display', 'reset', 'banks', 'approach', 'critical', 'automatic', 'warm', 'grid', 'look-back'], moments: [], procedure: 'lfr01-start' },
  'lfr-01-steam-in-the-gas': {
    start: 'full-power', steps: ['display', 'first-alarm', 'procedure', 'decide', 'message', 'second-alarm', 'act', 'look-back'],
    moments: [['gas-changes', 180, 'moisture-meter-off'], ['message', 2_700, 'moisture-meter-changed'], ['gas-changes-again', 3_600, 'tube-leaks'], ['what-it-was', 7_200]], procedure: 'lfr01-gas', where: 'file',
    tells: ['meter was off', 'tube leaked', 'No steam got into the gas'],
  },
  'lfr-01-third-day': {
    start: 'third-day', steps: ['display', 'between', 'power', 'batteries', 'dampers', 'hold', 'back', 'look-back'],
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
const hoursOf = (unit: Named<Data>): readonly Named<Data>[] => (unit.sheet as { readonly list?: readonly Named<Data>[] } | null | undefined)?.list ?? []
const PERSON = 'person one', AI = 'ai one', ENGINES = join(import.meta.dir, '../..')
/** At a speed that is a power of two every second of the session is reached exactly, so a moment comes at its second and not a little after. */
const SPEED = 256
const inside = (around: Pick<Use, 'contains'> | undefined, name: string): Use => {
  const one = around?.contains?.[name]
  if (!one) throw new Error(`${name} is not written there`)
  return one
}
const saidOf = (use: Use): Named<Data> => use.parameters ?? {}
/** The steps of a scenario's guide as they are written, in the order of their numbers. */
const stepsOf = (written: Definition): readonly (readonly [string, Named<Data>])[] =>
  Object.keys(inside(written, 'guide').contains ?? {}).map(name => [name, saidOf(inside(inside(written, 'guide'), name))] as const).sort(([, a], [, b]) => Number(a.number) - Number(b.number))
/** What a desk lets the time pass from: it stands in every scenario's moments, also where the moments themselves lie in a file. */
const SETS_SPEED = 'tools/moments/speed'
/** The file a scenario's moments lie in, as the definition of its moments names it. Undefined: they stand in the scenario. */
const fileOf = async (written: Definition): Promise<FileForm | undefined> => (await definitions.read(String(inside(written, 'moments').of)))?.engine?.files?.[0]
/** The moments of a scenario by name, wherever they are written. What sets the speed stands beside them and is none. */
const momentsOf = async (written: Definition): Promise<readonly (readonly [string, Named<Data>])[]> => {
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
    const answer = await lookAtDefinitions(definitions, AI, { do: 'look at definitions', name }, 100)
    if (!answer.done || typeof answer.seen !== 'object' || !('form' in answer.seen)) throw new Error(`${name} is not given: ${JSON.stringify(answer).slice(0, 200)}`)
    read.set(name, answer.seen)
    next.push(...namesIn(answer.seen).map(plain))
  }
  expect([...read.keys()]).toEqual(expect.arrayContaining(['lead-plant/unit', 'lead-plant/part/core', 'lead-plant/procedures', 'tools/moments', 'tools/guide/step']))
  given.set(scenario, JSON.stringify([...read.values()]))
  return given.get(scenario)!
}

let tries = 0
/** A session of a scenario: a person leads it, an AI operates the plant. */
const begin = async (scenario: string, from: typeof definitions = definitions, step = 1) => {
  const written = await from.read(scenario)
  if (written === undefined) throw new Error(`${scenario} is not written`)
  const { session, answer, at } = await start(from, scenario, `try-${++tries}`, '/instructor', {}, step)
  expect(await session.request(AI, { component: '/desk', action: 'take' })).toMatchObject({ done: true })
  const desk = at('/desk', AI), instructor = at('/instructor'), moments = FIVE[scenario]!.moments, said = await momentsOf(written)
  expect(await instructor.act('/', 'set', { session: { speed: SPEED } })).toMatchObject({ done: true })
  let time = 0
  /** Time passes up to a second of the session, with the desk looking on so that the session does not rest. The last three seconds pass one
   *  by one whatever the step is: what a moment does shows in the plant a round later, and the guide follows it a round after that. */
  const to = async (second: number): Promise<void> => {
    for (let left = (second - 3 - time) / SPEED; left > 0; left -= 16) { await session.pass(Math.min(16, left)); await desk.look('/unit') }
    for (let left = Math.min(3, second - time); left > 0; left--) await session.pass(1 / SPEED)
    time = second
    expect((await session.look(AI, { from: '/desk', component: '/unit' })).time).toBe(second)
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
    const look = (component?: string) => session.look(AI, { from: '/desk', ...(component === undefined ? {} : { component }), since: 0 })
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
  return { session, answer, written, said, desk, instructor, to, came, card, goOn, nothingOfEvents, whatItWas }
}
/** The lines of what happened to the unit, as the instructor reads them: the second and the event. */
const happened = async ({ session }: Awaited<ReturnType<typeof begin>>): Promise<unknown[]> =>
  (((await session.look(PERSON, { from: '/instructor', component: '/', since: 0 })) as { written?: readonly Line[] }).written ?? [])
    .filter(line => line.component === '/events').map(line => [line.time, line.action, line.answer?.done])
/** The same definitions, with what a scenario lets happen after its first minute happening at this second: the hours between are not computed. */
const sooner = (scenario: string, second: number): typeof definitions => ({ ...definitions, read: async name => {
  const one = await definitions.read(name), moments = one?.contains?.moments
  if (one?.name.split('#')[0] !== scenario || !moments) return one
  const contains = Object.fromEntries(Object.entries(moments.contains ?? {}).map(([name, moment]) => [name, moment && Number(saidOf(moment).time) > 60 ? { ...moment, parameters: { ...moment.parameters, time: second } } : moment]))
  return { ...one, contains: { ...one.contains, moments: { ...moments, contains } } }
} })

test.each(Object.keys(FIVE))('%s starts with no fault; the desk sees the unit and two cards and may open a procedure and a display, is refused all that can happen and all that changes the unit, and the instructor is not', async scenario => {
  const said = FIVE[scenario]!, { session, answer, written, said: moments, desk, instructor, nothingOfEvents } = await begin(scenario)
  expect(answer).toMatchObject({ done: true, seen: { of: `${scenario}#1`, session: { speed: 0 } } })
  expect([answer.faults, (await instructor.look('/')).faults]).toEqual([undefined, undefined])

  // The unit begins where the scene began, and what can happen to it is beside it, not in it.
  expect(written.contains).toMatchObject({ unit: { of: 'lead-plant/unit', parameters: { start: said.start } }, events: { of: 'lead-plant/events' }, instructor: { role: { for: ['person'] } } })
  expect(stepsOf(written).map(([name]) => name)).toEqual([...said.steps])
  expect(moments.map(([name, { time, component, action }]) => [name, time, component, action])).toEqual(said.moments.map(([name, time, action]) => [name, time, action && '../events', action]))
  // What a crew is to find out lies in a file, named with the checksum of exactly these bytes, and the scenario holds none of it.
  const file = await fileOf(written)
  expect(file === undefined ? 'scenario' : 'file').toBe(said.where ?? 'scenario')
  if (file !== undefined) {
    // No moment there is called by what it lets happen or by what it was: neither by the event's name, nor by what the plant's own list
    // calls it, nor by a word that tells. The card shows what one with a text is called when it has come.
    for (const [name, { action, label }] of moments) {
      const event = lfrEvents.find(({ id }) => id === action), tells = [...(event ? [event.id, event.label] : []), ...said.tells!].map(word => word.toLowerCase())
      expect({ name, event: event !== undefined || action === undefined, tells: tells.filter(word => name.includes(word) || String(label).toLowerCase().includes(word)) }).toEqual({ name, event: true, tells: [] })
    }
    expect(file).toEqual({ file: `lead-plant/exercises/${scenario}/moments.json`, checksum: `sha256:${createHash('sha256').update(await Bun.file(join(ENGINES, file.file)).bytes()).digest('hex')}` })
    expect(inside(written, 'moments')).toEqual({ of: `${scenario}/moments`, parameters: { role: 'engine-desk' }, contains: { speed: { of: SETS_SPEED } } })
    // Before one has come, whoever leads is told how many there are, and no more: the card and the speed are no moments.
    expect((await instructor.look('/moments')).seen).toMatchObject({ variables: { moments: said.moments.length, came: 0 }, contains: { card: {} } })
    expect(Object.keys((await instructor.look('/moments')).seen.contains ?? {})).toEqual(['card', 'speed'])
  }
  // Every step that waits for the plant waits for a reading that a part of the unit tells: a number where it compares, yes or no where it asks.
  for (const [step, { until, 'is true': yes }] of stepsOf(written)) {
    if (typeof until !== 'string') continue
    const dot = until.lastIndexOf('.'), reads = (await desk.variables(`/${until.slice('../'.length, dot)}`))[until.slice(dot + 1)]
    expect({ step, reads: reads === null ? 'not set' : typeof reads }).toEqual({ step, reads: yes === undefined ? expect.stringMatching(/^(number|not set)$/) : 'boolean' })
  }

  // What the desk sees, and what it does not: neither what can happen, nor who lets it happen, nor a step or a moment before its time.
  expect(((await session.look(AI, { from: '/desk' })) as unknown as { seen: { name: string }[] }).seen.map(({ name }) => name)).toEqual(['/unit', '/guide/card', '/moments/card', '/moments/speed'])
  const hidden = ['/events', '/instructor', '/engine-desk', '/moments', '/guide', ...said.steps.map(name => `/guide/${name}`), ...(file === undefined ? said.moments.map(([name]) => `/moments/${name}`) : [])]
  for (const name of hidden) expect({ name, ...await desk.look(name) }).toMatchObject({ name, done: false, because: 'role' })
  // One that lies in a file is not there before it comes, and the desk is not told so.
  if (file !== undefined) for (const [name] of said.moments) expect({ name, ...await desk.look(`/moments/${name}`) }).toMatchObject({ name, done: false, because: 'role' })
  for (const event of new Set(['turbine-trip', ...said.moments.flatMap(([, , action]) => action ?? [])])) {
    expect({ event, ...await desk.act('/events', event) }).toMatchObject({ event, done: false, because: 'role' })
    expect({ event, ...await desk.act('/events', event, undefined, true) }).toMatchObject({ event, done: false, because: 'role' })
    expect({ event, ...await instructor.act('/events', event, undefined, true) }).toMatchObject({ event, done: true })
  }
  // What is hidden from a look is not hidden from what is kept or taken out: the desk changes nothing but the two shelves of the unit, where
  // it opens the procedure its guide names and a display, and an AI does not lead.
  expect(await desk.act('/unit/procedures', 'take in', { name: said.procedure, of: `lead-plant/procedures/${said.procedure}` })).toMatchObject({ done: true })
  expect(await desk.act('/unit/displays', 'take in', { name: 'core', of: 'lead-plant/displays/core' })).toMatchObject({ done: true })
  expect(Object.keys((await desk.look('/unit/procedures')).seen.contains ?? {})).toEqual([said.procedure])
  // The overview is open from the start: it follows how the unit stands.
  expect(Object.keys((await desk.look('/unit/displays')).seen.contains ?? {}).sort()).toEqual(['core', 'overview'])
  expect(await instructor.look('/')).toMatchObject({ done: true })
  expect((await instructor.look('/')).faults).toBeUndefined()
  expect(await desk.act('/', 'set', { session: { speed: 1 } })).toMatchObject({ done: false, because: 'role' })
  // Time stands at the start, and the desk lets it pass from the speed that stands with the moments: it needs no leader for that.
  for (const speed of [10, 0]) {
    expect(await desk.act('/moments/speed', 'set speed', { speed })).toMatchObject({ done: true })
    expect(await desk.look('/')).toMatchObject({ seen: { session: { speed } } })
  }
  expect(await desk.act('/unit', 'keep', { as: `session/${session.name}/before`, means: 'Before.' })).toMatchObject({ done: false, because: 'role' })
  expect(await desk.act('/unit', 'set', { of: 'lead-plant/unit' })).toMatchObject({ done: false, because: 'role' })
  expect(await desk.act('/unit/plant/core', 'take out')).toMatchObject({ done: false, because: 'role' })
  expect(await session.request(AI, { component: '/instructor', action: 'take' })).toMatchObject({ done: false, because: 'role' })
  await nothingOfEvents()
}, 60_000)

test('lfr-01: a lead pump stopped, less load asked for and a trip by hand lead the guide from its first step to its end', async () => {
  const { desk, to, card, goOn, nothingOfEvents } = await begin('lfr-01')
  await card('display'); await goOn(); await card('pump')
  expect(await desk.act('/unit/plant/lp1', 'set run', { to: 'Stop' })).toMatchObject({ done: true })
  await to(2); await card('load')
  expect(await desk.act('/unit/plant/tg', 'set load demand', { to: 40 })).toMatchObject({ done: true })
  await to(4); await card('trip')
  expect(await desk.act('/unit/plant/prot', 'press manual trip')).toMatchObject({ done: true })
  await to(6); await card('after')
  expect(await desk.variables('/unit')).toMatchObject({ tripped: true, 'tripped by': 'Manual reactor trip' })
  await goOn(); await card('reset'); await goOn()
  expect(await desk.variables('/guide/card')).toMatchObject({ step: '', ended: true })
  await nothingOfEvents()
}, 60_000)

// Worked as its nine steps say and with the numbers they name: about seven hours of the plant. That a start goes well by the procedure's own
// rules, and what is refused on the way, the plant's own tests hold (apps/world/tests/lfr-1.long.ts and lfr-1-start-up.test.ts).
test('lfr-01-start-up-again begins as the scene did, tripped by hand three days ago; worked as its guide says it comes to 30 MW on the grid and to its end, and nothing trips', async () => {
  const { desk, to, card, goOn, nothingOfEvents } = await begin('lfr-01-start-up-again', definitions, 8), core = () => desk.variables('/unit/plant/core')
  expect(await desk.variables('/unit')).toMatchObject({ tripped: true, 'tripped by': 'Manual reactor trip', 'shut down': true, procedure: 'LFR01-TRIP After a reactor trip' })
  await card('display'); await goOn(); await card('reset')
  const early = await desk.act('/unit/plant/rods', 'set draw', { to: 'Draw out' })
  expect(early).toMatchObject({ done: false, because: 'engine' }); expect((early as { why: string }).why).toContain('The trip still stands. Reset it first')
  expect(await desk.act('/unit/protection', 'reset')).toMatchObject({ done: true })
  await to(2); await card('banks')
  expect(await desk.variables('/unit')).toMatchObject({ tripped: false, procedure: 'LFR01-START Start up again' })
  expect(await desk.act('/unit/plant/core', 'set rods automatic', { to: 'By hand' })).toMatchObject({ done: true })
  expect(await desk.act('/unit/plant/rods', 'set draw', { to: 'Draw out' })).toMatchObject({ done: true })
  await to(1_400); await card('banks')
  const { 'bank-a-insertion': gravity, 'bank-b-insertion': spring } = await desk.variables('/unit/plant/rods')
  expect(gravity).toBe(0); expect(spring).toBeGreaterThan(0)
  await to(1_406); await card('approach')
  expect(await desk.variables('/unit')).toMatchObject({ tripped: false, 'starting up': true })
  expect(await desk.variables('/unit/plant/rods')).toMatchObject({ 'bank-b-insertion': 0 })
  expect((await core())['source-range']).toBeGreaterThan(40)

  let time = 1_406
  const more = async (seconds: number): Promise<void> => { time += seconds; await to(time) }
  const ask = async (rods: number): Promise<void> => { expect(await desk.act('/unit/plant/core', 'set rod demand', { to: rods })).toMatchObject({ done: true }) }
  /** Lets so many seconds go by at a time until a reading is there, and tells how many went by. */
  const until = async (step: number, atMost: number, there: (now: Named<Data>) => boolean, of = core): Promise<number> => {
    const from = time
    while (!there(await of())) { if (time - from >= atMost) throw new Error(`it is not there after ${atMost} s: ${JSON.stringify(await of())}`); await more(step) }
    return time - from
  }
  // Nearer in four steps: the first takes the rods six and a half minutes. The guide names the count after each.
  const counts: number[] = []
  for (const [i, rods] of [30, 40, 45, 48].entries()) {
    await card('approach'); await ask(rods)
    const took = await until(10, 420, now => Math.abs((now['rod-position'] as number) - rods) < 0.1)
    if (i === 0) expect(Math.abs(took - 390)).toBeLessThanOrEqual(20)
    await until(10, 150, now => (now['rods-still-for'] as number) >= 120)
    counts.push((await core())['source-range'] as number)
  }
  for (const [i, count] of [71, 127, 240, 480].entries()) expect({ said: count, near: Math.abs(counts[i]! / count - 1) < 0.1, read: counts[i] }).toEqual({ said: count, near: true, read: counts[i] })
  // Critical at 51 %, and with 53 % the neutrons come to 0.3 % in about 20 minutes.
  await card('critical'); await ask(51); await until(10, 300, now => (now['rods-still-for'] as number) >= 180)
  expect((await core())['startup-rate'] as number).toBeGreaterThan(0); await card('critical'); await ask(53)
  const rise = await until(60, 2_400, now => (now['wide-range'] as number) >= 0.3)
  expect(rise).toBeGreaterThan(600); expect(rise).toBeLessThan(1_800)
  await more(2); await card('automatic'); await ask(51); await until(30, 1_800, now => (now['wide-range'] as number) >= 1)
  expect(await desk.act('/unit/plant/core', 'set rods automatic', { to: 'Automatic' })).toMatchObject({ done: true })
  // The lead gets warm by about 30 °C an hour: about four and a half hours.
  await more(2); await card('warm')
  const warmed = await until(600, 6 * 3_600, now => (now['outlet-temperature'] as number) >= 813.15)
  expect(warmed / 3_600).toBeGreaterThan(3.75); expect(warmed / 3_600).toBeLessThan(5.25)
  await more(2); await card('grid')
  // The turbine runs up by itself and gives about 15 MW. The hours since the trip stand until a load is asked for.
  const turbine = () => desk.variables('/unit/plant/tg')
  await until(300, 1_800, now => (now['electric-power'] as number) > 12, turbine); expect((await turbine())['electric-power']).toBeLessThan(18)
  expect(hoursOf(await desk.variables('/unit')).length).toBeGreaterThan(5)
  expect(await desk.act('/unit/plant/tg', 'set load demand', { to: 30 })).toMatchObject({ done: true })
  await more(900); await card('look-back')
  expect((await turbine())['electric-power']).toBeGreaterThanOrEqual(28); expect(hoursOf(await desk.variables('/unit'))).toEqual([])
  expect(await desk.variables('/unit')).toMatchObject({ tripped: false, 'shut down': false })
  await goOn(); expect(await desk.variables('/guide/card')).toMatchObject({ step: '', ended: true })
  await nothingOfEvents()
}, 120_000)

test('lfr-01-steam-in-the-gas: the meter drifts from 180 s, the message comes at 2,700 s and a tube leaks from 3,600 s; the guide follows the moisture to its end, and what it was is said at 7,200 s and not before', async () => {
  const { desk, to, came, card, goOn, nothingOfEvents, whatItWas, said } = await begin('lfr-01-steam-in-the-gas'), gas = () => desk.variables('/unit/plant/vessel')
  await card('display'); await goOn(); await card('first-alarm')
  await to(179); expect(await came()).toEqual([]); expect(await gas()).toMatchObject({ moisture: 20, hydrogen: 5 })
  await to(182); expect(await came()).toEqual([['gas-changes', 180, true]]); expect((await gas()).moisture).toBeGreaterThan(20)
  // The alarm, and by the hydrogen that it is not steam: all the desk has to go by.
  await to(360); await card('procedure')
  expect(await desk.variables('/unit/alarms/alarm-moisture')).toMatchObject({ standing: true }); expect(await gas()).toMatchObject({ hydrogen: 5 })
  expect(await desk.variables('/unit')).toMatchObject({ procedure: 'LFR01-GAS Steam in the gas?' })
  await goOn(); await card('decide'); await goOn(); await card('message')
  await to(2_699); expect(await came()).toHaveLength(1); expect(await desk.variables('/moments/card')).toMatchObject({ label: '', say: '' })
  await to(2_702); expect((await came())[1]).toEqual(['message', 2_700, true])
  expect(await desk.variables('/moments/card')).toMatchObject({ label: 'A message from the plant', say: said.find(([name]) => name === 'message')![1].say!, 'told at': 2_700 })
  expect(await gas()).toMatchObject({ moisture: 20 }); await card('second-alarm')
  await to(3_599); expect(await came()).toHaveLength(2)
  await to(3_602); expect((await came())[2]).toEqual(['gas-changes-again', 3_600, true])
  await to(4_080); await card('act')
  expect((await gas()).moisture).toBeGreaterThan(100); expect((await gas()).hydrogen).toBeGreaterThan(5.5)
  await goOn(); await card('look-back'); await goOn()
  expect(await desk.variables('/guide/card')).toMatchObject({ step: '', ended: true })
  await nothingOfEvents()
  await whatItWas()
}, 120_000)

test('lfr-01-which-reading-is-right: thermometer B drifts from 180 s, the message comes at 2,700 s and A drifts from 3,600 s; the guide follows the two to its end, and what it was is said at 7,200 s and not before', async () => {
  const { desk, to, came, card, goOn, nothingOfEvents, whatItWas, said } = await begin('lfr-01-which-reading-is-right'), core = () => desk.variables('/unit/plant/core')
  await card('display'); await goOn(); await card('first-alarm')
  await to(179); expect(await came()).toEqual([]); expect(await core()).toMatchObject({ 'outlets-differ': 0 })
  await to(182); expect(await came()).toEqual([['outlet-changes', 180, true]])
  // B is the one that is off: A reads what the fuel assemblies read.
  await to(540); await card('procedure')
  expect(await desk.variables('/unit/alarms/alarm-outlets-differ')).toMatchObject({ standing: true })
  const first = await core()
  expect(first['outlet-a']).toBe(first['outlet-by-assemblies']!); expect(first['outlet-b']).toBeGreaterThan(first['outlet-a'] as number)
  await goOn(); await card('decide'); await goOn(); await card('message')
  await to(2_699); expect(await came()).toHaveLength(1); expect(await desk.variables('/moments/card')).toMatchObject({ label: '', say: '' })
  await to(2_702); expect((await came())[1]).toEqual(['message', 2_700, true])
  expect(await desk.variables('/moments/card')).toMatchObject({ label: 'A message from the plant', say: said.find(([name]) => name === 'message')![1].say!, 'told at': 2_700 })
  expect(await core()).toMatchObject({ 'outlets-differ': 0 }); await card('second-alarm')
  await to(3_599); expect(await came()).toHaveLength(2)
  await to(3_602); expect((await came())[2]).toEqual(['outlet-changes-again', 3_600, true])
  // Now A is off, and the rods that follow it have made the lead hotter: B reads what the assemblies read.
  await to(3_960); await card('act')
  const second = await core()
  expect(second['outlet-b']).toBe(second['outlet-by-assemblies']!); expect(second['outlet-a']).toBeLessThan(second['outlet-b'] as number)
  expect(second['outlet-b']).toBeGreaterThan(first['outlet-a'] as number)
  await goOn(); await card('look-back'); await goOn()
  expect(await desk.variables('/guide/card')).toMatchObject({ step: '', ended: true })
  await nothingOfEvents()
  await whatItWas()
}, 120_000)

test('lfr-01-third-day: all power goes at 60 s, and the guide leads on to the four hours of the batteries', async () => {
  const { desk, to, came, card, goOn, nothingOfEvents } = await begin('lfr-01-third-day'), has = async (part: string) => (await desk.variables(`/unit/plant/${part}`)).energized
  expect(await desk.variables('/unit')).toMatchObject({ tripped: true, 'tripped by': 'Manual reactor trip', 'shut down': true })
  await card('display'); await goOn(); await card('between'); await goOn(); await card('power')
  await to(59); expect(await came()).toEqual([]); expect([await has('grid'), await has('busa'), await has('busb')]).toEqual([true, true, true])
  await to(62); expect(await came()).toEqual([['power-goes', 60, true]]); expect([await has('grid'), await has('busa'), await has('busb')]).toEqual([false, false, false])
  await card('batteries')
  expect(await desk.variables('/unit/plant/dmp')).toMatchObject({ 'by-hand': false, 'hours-to-springs': 4, position: 100 })
  expect(await desk.variables('/unit')).toMatchObject({ procedure: 'LFR01-NOPOWER No power, hold the lead with the dampers' })
  await nothingOfEvents()
}, 60_000)

// 48 hours of the plant are about eight minutes of computing. So the two that end them are asked for at 180 s in a copy of the scenario: that
// they are written for 172,860 s is read above.
test('lfr-01-third-day: when the power comes back, the grid is first and the diesels second, in the same second', async () => {
  const later = await begin('lfr-01-third-day', sooner('lfr-01-third-day', 180)), { desk, to, came } = later, has = async (part: string) => (await desk.variables(`/unit/plant/${part}`)).energized
  await to(179); expect(await came()).toEqual([['power-goes', 60, true]]); expect([await has('grid'), await has('busa')]).toEqual([false, false])
  await to(182); expect(await came()).toEqual([['power-goes', 60, true], ['power-comes-1-grid', 180, true], ['power-comes-2-diesels', 180, true]])
  expect(await happened(later)).toEqual([[60, 'all-power-lost', true], [180, 'grid-back', true], [180, 'diesels-back', true]])
  expect([await has('grid'), await has('busa'), await has('busb')]).toEqual([true, true, true])
  await later.nothingOfEvents()
}, 60_000)

// The same guide to its end. The power comes back after five hours in a copy of the scenario, an hour after the batteries are empty: that one
// change of the dampers at most every eight hours holds the lead for all 48 is held by the plant's own test (apps/world/tests/lfr-1.long.ts).
test('lfr-01-third-day: the springs open the dampers when the batteries are empty, a person winds them to 74 %, and with the power back the guide comes to its end', async () => {
  const back = 18_060, { desk, to, card, goOn, nothingOfEvents } = await begin('lfr-01-third-day', sooner('lfr-01-third-day', back), 8), dampers = () => desk.variables('/unit/plant/dmp')
  await card('display'); await goOn(); await card('between'); await goOn(); await to(62); await card('batteries')
  // Four hours from the minute the power went.
  await to(14_400); await card('batteries'); expect(await dampers()).toMatchObject({ 'by-hand': false })
  await to(14_520); await card('dampers'); expect(await dampers()).toMatchObject({ 'by-hand': true, position: 100, 'hours-to-springs': 0 })
  expect(await desk.act('/unit/plant/dmp', 'set position demand', { to: 74 })).toMatchObject({ done: true })
  await to(14_522); await card('hold')
  // Wound on the spot, in up to ten minutes.
  expect((await dampers()).position as number).toBeGreaterThan(80)
  await to(15_122); expect((await dampers()).position as number).toBeCloseTo(74, 0)
  // Then as much heat goes out as the lead gets: the line of the next hour says so.
  await to(18_002)
  const line = hoursOf(await desk.variables('/unit')).at(-1)!
  expect(line.damperPercent as number).toBeCloseTo(74, 0); expect(Math.abs((line.airKw as number) / (line.decayKw as number) - 1)).toBeLessThan(0.05)
  expect((await desk.variables('/unit')).lead).toContain('The lead now gets about as much heat as it loses.')
  await to(back - 1); await card('hold'); await to(back + 2); await card('back')
  expect([(await desk.variables('/unit/plant/busa')).energized, (await desk.variables('/unit/plant/busb')).energized]).toEqual([true, true])
  // The dampers stay where they were left until somebody asks for another position.
  await to(back + 120); expect((await dampers()).position as number).toBeCloseTo(74, 0); expect(await desk.variables('/unit/plant/lp1')).toMatchObject({ driven: true })
  expect(await desk.act('/unit/plant/dmp', 'set position demand', { to: 0 })).toMatchObject({ done: true })
  await to(back + 1_000); expect((await dampers()).position as number).toBeCloseTo(0, 0)
  await goOn(); await card('look-back'); await goOn()
  expect(await desk.variables('/guide/card')).toMatchObject({ step: '', ended: true })
  await nothingOfEvents()
}, 120_000)
