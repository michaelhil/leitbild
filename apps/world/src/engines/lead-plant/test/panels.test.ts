// The panels of the lead-cooled plant: what their logic offers, reads and says, held against the plant's own lists and words, in
// sessions in memory with the real plant; and the panels themselves, drawn to HTML from what a page would hold of such a session.
import { afterAll, expect, test } from 'bun:test'
import { plugin } from 'bun'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { type Answer, type AnswerFault, type Data, type Definition, definitionOver, type Line, type Named, type Seen, timeInWords } from '@leitbild/scenario'
import { betweenPaths, howGoodWords, lookBackWords, nearerLimit, springsWords, type Between } from '../laws/between.ts'
import { compileLfr } from '../laws/definition.ts'
import { lfrControls, lfrEventGroups, lfrEvents, type NumberControl, type SwitchControl } from '../laws/model.ts'
import { leadStates } from '../laws/plant/after-trip.ts'
import { safetyFunctionStatusWords } from '../../../plugins/process-plant/safety-functions.ts'
import type { Held } from '@leitbild/view'
import type { PanelGiven } from '../../../views/panel.ts'
import { standing } from '../../../views/scenario/shown.ts'
import { betweenIn, betweenWords, DASH, hoursIn, limitsWords as betweenLimits, whole } from '../panels/lead-between.ts'
import { askedOf, GROUPS, hoursKept, limitsWords, numbered, offered, orderedIn, protectionIn, setWords, switched, unitNow, wordOf, workWords } from '../panels/lead-controls.ts'
import { EVENT_GROUPS, happenedIn } from '../panels/lead-events.ts'
import { becameOf, NO_READING, partsIn, standsWords, unitOf } from '../panels/lead-read.ts'
import { NOTHING_FIRST, safetyIn, STATUSES } from '../panels/lead-safety.ts'
import { actionOf, ordersOf } from '../words.ts'
import { alone, start, store, thirdDay } from './definitions.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const { definitions, clear } = await store(alone, thirdDay)
afterAll(clear)
const UNIT = '/unit', PLANT = `${UNIT}/plant`, PROT = `${PLANT}/prot`, EVENTS = '/events', PROTECTION = `${UNIT}/protection`
type Running = Awaited<ReturnType<typeof start>>
const running = async (...given: Parameters<typeof start> extends [unknown, ...infer Rest] ? Rest : never): Promise<Running> => {
  const one = await start(definitions, ...given)
  expect(await one.act('/', 'set', { session: { speed: 1 } })).toMatchObject({ done: true })
  return one
}
/** A definition over those it is of, as the client gives it to a view. */
const over = async (name: string): Promise<Definition> => { const own = await definitions.read(name) as Definition; return own.of === undefined ? own : definitionOver(await over(own.of), own) }
/** What a page holds of a session: every component the desk sees, their definitions, what was written down, and what is wrong. */
type Page = { readonly all: Map<string, Held>; readonly definitions: Map<string, Definition>; readonly lines: readonly Line[]; readonly time: number; readonly faults: readonly AnswerFault[] }
/** `sees`: what the desk's role names, where it does not see everything: then a look at "/" does not tell it. */
const pageOf = async ({ look, session }: Running, sees: readonly string[] = []): Promise<Page> => {
  const all = new Map<string, Held>(), known = new Map<string, Definition>()
  const collect = async (name: string): Promise<void> => {
    const { contains = {}, ...own } = (await look(name)).seen as unknown as Seen, inner = Object.keys(contains).map(one => (name === '/' ? `/${one}` : `${name}/${one}`))
    all.set(name, { ...own, name, contains: inner })
    if (own.of !== undefined && !known.has(own.of)) known.set(own.of, await over(own.of))
    for (const one of inner) await collect(one)
  }
  for (const name of ['/', ...sees]) await collect(name)
  const told = await session.look('person one', { from: '/desk', since: 0 }) as unknown as { readonly written?: readonly Line[]; readonly time?: number }
  // What is wrong in the session, a look at "/" tells.
  return { all, definitions: known, lines: [...told.written ?? []].reverse(), time: told.time ?? 0, faults: (await look('/')).faults ?? [] }
}
/** The same page with some variables of one component otherwise, or with something else of it otherwise. */
const withOther = (page: Page, name: string, other: Partial<Held> & { readonly variables?: Named<Data> }): Page => {
  const held = page.all.get(name)!
  return { ...page, all: new Map(page.all).set(name, { ...held, ...other, variables: { ...held.variables, ...other.variables } }) }
}
/** A panel as the page draws it for one component, as HTML and as the words in it. */
const drawn = async (code: string, page: Page, name: string, visual: Named<Data> = {}): Promise<{ readonly body: string; readonly words: string }> => {
  const { default: Panel } = await import(`../panels/${code}.svelte`) as { default: Parameters<typeof render>[0] }, held = page.all.get(name)!
  const given: PanelGiven = {
    all: page.all, definitions: page.definitions, lines: page.lines, time: page.time, date: undefined, broken: undefined,
    may: (component, action) => page.all.get(component)?.['may be requested']?.includes(action) === true, request: async () => ({ done: true }), ask: async () => ({ done: true }),
    hold: () => ({ change: () => undefined, close: () => undefined }) as never, choose: () => undefined, isOpened: () => false, opens: () => undefined,
    held, definition: page.definitions.get(held.of!)!, visual: { code, ...visual }, follows: {},
  }
  const { body } = render(Panel, { props: given as never })
  return { body, words: body.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ ([.,:])/g, '$1').trim() }
}
const control = <Form extends 'switch' | 'number'>(path: string, _form: Form) => offered.find(one => one.control.path === path)! as { readonly control: Form extends 'switch' ? SwitchControl : NumberControl; readonly part: string; readonly action: string }

test('the names of the panels are theirs alone among all engines and the page', () => {
  const names = [...new Bun.Glob('*/panels/*.svelte').scanSync(join(import.meta.dir, '../..')), ...new Bun.Glob('*.svelte').scanSync(join(import.meta.dir, '../../../views/scenario/panels'))].map(file => file.replace(/^.*[\\/]|\.svelte$/g, ''))
  expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([])
  expect(names.filter(name => name.startsWith('lead-')).sort()).toEqual(['lead-between', 'lead-controls', 'lead-events', 'lead-safety'])
})

test('the controls panel offers every control of the plant once, in its groups, by the action of its part, in its own words', async () => {
  expect(offered.map(one => one.control.path).sort()).toEqual(lfrControls.map(one => one.path).sort())
  expect([GROUPS.trips, GROUPS.pumps, GROUPS.generators, GROUPS.people, GROUPS.others].map(group => group.length)).toEqual([3, 8, 8, 13, 32])
  expect(GROUPS.trips.map(one => one.control.label)).toEqual(['Reactor trip', 'Turbine trip', 'Open the generator breaker'])
  for (const one of offered) {
    expect(one.action, one.control.path).toBe(actionOf(one.control))
    expect(ordersOf({ id: one.part as never }).get(one.action), one.control.path).toBe(one.control)
  }

  const one = await running(), page = await pageOf(one), unit = page.all.get(UNIT)!, parts = partsIn(unit, page.all), orders = orderedIn(parts)
  expect(page.faults).toEqual([])
  expect([parts.size, unitOf(unit, page.all)?.name, protectionIn(unit, page.all)?.name]).toEqual([63, UNIT, PROTECTION])
  for (const { control: each, part, action } of offered) {
    expect(parts.get(part)?.['may be requested'], each.path).toContain(action)
    if (each.form !== 'press') expect(typeof orders[each.path], each.path).toBe(each.form === 'switch' ? 'boolean' : 'number')
  }
  const pump = control('LP1.run', 'switch'), load = control('TG.loadDemand', 'number'), dampers = control('DMP.positionDemand', 'number'), rods = control('CORE.rodDemand', 'number')
  expect([wordOf(pump.control, orders), askedOf(load.control, orders), limitsWords(load.control), limitsWords(rods.control)]).toEqual(['Run', 57.8, '5 to 57.8 MW', '0 to 100 %'])
  // Who set a number is said where not only a person sets it, in the plant's own words.
  expect([setWords(dampers.control, orders), setWords(rods.control, orders)]).toEqual([`Set to ${askedOf(dampers.control, orders)} % when the scene began`, undefined])
  expect(unitNow(unit.variables!, protectionIn(unit, page.all)?.variables)).toMatchObject({ heading: 'The unit now', facts: [], after: [{ text: 'No alarm asks for anything.' }] })
  expect(hoursKept(unit.variables!)).toBe(false)

  const { body, words } = await drawn('lead-controls', page, UNIT)
  // People who can be sent out stand in a group of their own, each with how its work stands; what is not seen says no reading.
  expect(GROUPS.people.map(one => workWords(one.control, parts))).toEqual(GROUPS.people.map(() => 'Nobody is at it'))
  expect(workWords(GROUPS.people[0]!.control, new Map())).toBe(NO_READING)
  for (const said of ['Send people', 'Have the argon supply mended Nobody is at it', 'Have the sea water intake cleared Nobody is at it']) expect(words).toContain(said)
  for (const said of ['Reactor trip', 'Turbine trip', 'Reset the trip', 'The unit now', 'Lead pumps', 'All controls', 'Steam generators', 'Load asked for', '5 to 57.8 MW. Full load is 57.8 MW at the generator. The least is 5 MW.', 'Regulating rods follow', 'Thermometer A', 'Thermometer B', 'Start diesel A', '1 Run', '8 In service']) expect(words).toContain(said)
  expect(body).toMatch(/<input id="lead-controls \/unit TG\.loadDemand"[^>]* value="57\.8"/)
  // A number that its controller sets is not offered to a hand.
  expect(words).toContain('Rods withdrawn, asked for set by its controller')
  expect(words).not.toContain('Hot or frozen')

  // A switch is sent in its word and a number as a number; what the unit refuses is never said to be sent or done.
  const stop = switched(pump.control, false), least = numbered(load.control, 3)
  expect([stop, least]).toEqual([{ sent: { to: 'Stop' }, words: 'Lead pump 1: Stop' }, { sent: { to: 3 }, words: 'Load asked for 3 MW' }])
  expect(becameOf(stop.words, await one.act(parts.get(pump.part)!.name, pump.action, stop.sent), 'ordered.')).toEqual({ text: 'Lead pump 1: Stop: ordered.', refused: false })
  const refused = await one.act(parts.get(load.part)!.name, load.action, least.sent)
  expect(refused).toMatchObject({ done: false, why: expect.stringContaining('The least load is 5 MW') })
  expect(becameOf(least.words, refused, 'ordered.')).toEqual({ text: 'Load asked for 3 MW: not done. Why stands under this panel.', refused: true })
  const noTrip = await one.act(PROTECTION, 'reset')
  expect(becameOf('Trip reset', noTrip).text).not.toMatch(/sent|ordered|Done/)
  expect(wordOf(pump.control, orderedIn(partsIn(unit, (await pageOf(one)).all)))).toBe('Stop')

  // After a trip the unit's own facts, what is not as it should be first, its first cause, and the hours to look back on.
  expect(await one.act(parts.get('PROT')!.name, 'press manual trip')).toMatchObject({ done: true })
  await one.pass(5)
  const after = await pageOf(one), tripped = after.all.get(UNIT)!, now = unitNow(tripped.variables!, protectionIn(tripped, after.all)?.variables)
  expect(now.heading).toMatch(/^The unit now: \d+ to look at$/)
  expect(now.before[0]).toMatchObject({ before: 'First cause: ', strong: 'Manual reactor trip', bad: true })
  expect(now.before.some(({ strong }) => strong?.startsWith('LFR01-TRIP') === true)).toBe(true)
  expect(now.facts.length).toBeGreaterThan(3)
  expect(now.facts.map(({ good }) => good)).toEqual(now.facts.map(({ good }) => good).sort((a, b) => Number(a) - Number(b)))
  expect(hoursKept(tripped.variables!)).toBe(true)
  const shown = await drawn('lead-controls', after, UNIT)
  expect(shown.words).toContain('First cause: Manual reactor trip.')
  expect(shown.words).toContain('Look')
  // The way to the hours stands where the plant's definition names their panel, and nowhere else.
  const plant = after.all.get(PLANT)!, { visuals: _, ...bare } = after.definitions.get(plant.of!)!
  expect(after.definitions.get(plant.of!)!.visuals).toMatchObject({ panel: { code: 'lead-between' } })
  expect(shown.words).toContain('Hot or frozen')
  expect((await drawn('lead-controls', { ...after, definitions: new Map(after.definitions).set(plant.of!, bare) }, UNIT)).words).not.toContain('Hot or frozen')
}, 60_000)

test('the instructor\'s window lists all 58 events in their six groups, requests the action of each, and says what the unit answered', async () => {
  expect(EVENT_GROUPS.map(({ title }) => title)).toEqual(Object.values(lfrEventGroups))
  expect(EVENT_GROUPS.map(({ rows }) => rows.length)).toEqual([9, 13, 2, 2, 6, 2])
  const faults = EVENT_GROUPS.flatMap(({ rows }) => rows.map(({ event }) => event.id)), backs = EVENT_GROUPS.flatMap(({ rows }) => rows.flatMap(({ back }) => back?.id ?? []))
  expect(faults).toEqual(lfrEvents.filter(event => 'group' in event).map(({ id }) => id))
  expect([...new Set([...faults, ...backs])].sort()).toEqual(lfrEvents.map(({ id }) => id).sort())
  expect([lfrEvents.length, faults.length, new Set(backs).size]).toEqual([58, 34, 24])

  const one = await running(), page = await pageOf(one), events = page.all.get(EVENTS)!
  expect([...events['may be requested'] ?? []].sort()).toEqual(lfrEvents.map(({ id }) => id).sort())
  expect(unitOf(events, page.all)?.name).toBe(UNIT)
  expect(happenedIn(page.lines, EVENTS)).toEqual([])
  expect(becameOf('Grid lost', await one.act(EVENTS, 'grid-lost'))).toEqual({ text: 'Grid lost: It happens when time next passes.', refused: false })
  await one.pass(2)
  expect(await one.act(EVENTS, 'tube-breaks', undefined, true)).toMatchObject({ done: true })
  expect(await one.act(EVENTS, 'grid-back')).toMatchObject({ done: true })
  // What a request that is refused comes to: never "sent", and the sentence is the page's to say.
  const refusal: Answer = await one.act(PROTECTION, 'reset')
  expect(refusal.done).toBe(false)
  expect(becameOf('Grid lost', refusal)).toEqual({ text: 'Grid lost: not done. Why stands under this panel.', refused: true })
  // What was let happen, the latest first; what was only tried was not.
  const after = await pageOf(one)
  expect(happenedIn(after.lines, EVENTS).map(({ label, time }) => [label, time])).toEqual([['Grid back', 2], ['Grid lost', 0]])

  const { body, words } = await drawn('lead-events', after, EVENTS)
  // A fault with what it does; what takes it back beside it, with what that does for whoever points at it.
  for (const { rows } of EVENT_GROUPS) for (const { event, back } of rows) {
    expect(words).toContain(`${event.label} ${event.what} Let it happen${back === undefined ? '' : ` ${back.label}`}`)
    if (back !== undefined) expect(body).toContain(`title="${back.what}"`)
  }
  for (const title of Object.values(lfrEventGroups)) expect(words).toContain(title)
  expect(words).toContain(`${timeInWords(2)} Grid back ${timeInWords(0)} Grid lost`)
  // A button for each fault, and beside it one for what takes it back.
  const buttons = EVENT_GROUPS.flatMap(({ rows }) => rows).reduce((sum, { back }) => sum + (back === undefined ? 1 : 2), 0)
  expect([body.match(/<button/g)?.length, body.match(/<button[^>]* disabled/g)?.length ?? 0]).toEqual([buttons, 0])
}, 60_000)

test('between hot and frozen says the hours to a limit and the hours looked back on in the plant\'s own words', async () => {
  const one = await running(thirdDay.name, 'third-day'), page = await pageOf(one), plant = page.all.get(PLANT)!, read = betweenIn(partsIn(plant, page.all), page.definitions)
  if (!('now' in read)) throw new Error(`not read: ${read.missing.join(', ')}`)
  // The same readings, taken by hand from what the parts tell: three of them in kelvin.
  const told = async (part: string): Promise<Named<Data>> => one.variables(`${PLANT}/${part}`), cold = await told('cold'), core = await told('core'), dampers = await told('dmp')
  const expected: Between = {
    'COLD.coldestLead': +(Number(cold['coldest-lead']) - 273.15).toFixed(2), 'COLD.hottestLead': +(Number(cold['hottest-lead']) - 273.15).toFixed(2), 'HOT.temperature': +(Number((await told('hot')).temperature) - 273.15).toFixed(2),
    'COLD.hoursToCold': Number(cold['hours-to-cold']), 'COLD.hoursToHot': Number(cold['hours-to-hot']), 'COLD.hoursToColdHeld': Number(cold['hours-to-cold-held']), 'COLD.hoursToHotHeld': Number(cold['hours-to-hot-held']),
    'CORE.thermalPower': Number(core['thermal-power']), 'CORE.decayHeat': Number(core['decay-heat']), 'VESSEL.heaterPower': Number((await told('vessel'))['heater-power']), 'COLD.heatToWater': Number(cold['heat-to-water']),
    'RVAC.heat': Number((await told('rvac')).heat), 'COLD.heatSum': Number(cold['heat-sum']), 'DMP.position': Number(dampers.position), 'DMP.positionDemand': Number(dampers['position-demand']), 'DMP.hoursToSprings': Number(dampers['hours-to-springs']),
    'DMP.stuck': Number(dampers.stuck), 'COLD.hoursReckoned': Number(cold['hours-reckoned']), 'BUSA.energized': Number((await told('busa')).energized), 'BUSB.energized': Number((await told('busb')).energized),
  }
  expect(Object.keys(read.now).sort()).toEqual([...betweenPaths].sort())
  expect(read.now).toEqual(expected)
  expect([read.now['COLD.coldestLead'], read.now['COLD.hottestLead'], read.now['COLD.hoursReckoned'], read.now['BUSA.energized']]).toEqual([397.5, 399.6, 1, 1])

  const hours = hoursIn(page.all.get(UNIT)!.variables!.sheet, page.time), words = betweenWords(read.now, hours)
  expect([hours.length, hours[0]!.hoursAgo!.toFixed(1), hours.at(-1)!.hoursAgo!.toFixed(1)]).toEqual([72, '1.0', '72.0'])
  const back = hours.map(({ hoursAgo, coldestC, hottestC }) => ({ hoursAgo: hoursAgo!, coldestC: coldestC!, hottestC: hottestC! }))
  expect(words).toMatchObject({
    says: nearerLimit(expected, 380, 480, back.at(-1)!.hoursAgo), howGood: howGoodWords(expected), springs: springsWords(expected), lookBack: lookBackWords(expected, back, 380, 480),
  })
  expect(words.says).toBe('There is power. With everything left as it is, feedwater and heaters keep the lead away from both limits for the next four days.')
  expect(words.lookBack).toStartWith('In the last two days the coldest lead was ')
  expect(words.stands).toBe('Coldest lead 398 °C, hottest outside the hot pool 400 °C, where it has mixed. The hot pool over the core stands at 400 °C. Air dampers 100 % open.')
  // What heats and cools the lead adds up to the sum the plant tells.
  expect(words.rows.slice(0, -1).reduce((sum, [, kw]) => sum + kw, 0)).toBe(words.rows.at(-1)![1])
  expect(words.rows.map(([name]) => name)).toEqual(['Decay heat', 'Lead heaters', 'Water', 'Outside air', 'Lead pumps, and heat from the fuel and the heater rods as they cool', 'Together'])

  const shown = await drawn('lead-between', page, PLANT)
  for (const said of [betweenLimits, words.says, words.stands, words.lookBack!, 'What heats and cools the lead now', 'Hour by hour, the latest first, for five days at most']) expect(shown.words).toContain(said)
  expect(shown.body.match(/<tr>/g)?.length).toBe(words.rows.length + 2 + 72)

  // At power the page says what it is for, and looks back on nothing.
  const atPower = await pageOf(await running(alone.name, 'at-power')), reads = betweenIn(partsIn(atPower.all.get(PLANT)!, atPower.all), atPower.definitions)
  if (!('now' in reads)) throw new Error(`not read: ${reads.missing.join(', ')}`)
  expect(betweenWords(reads.now, hoursIn(atPower.all.get(UNIT)!.variables!.sheet, atPower.time))).toMatchObject({ says: 'The reactor makes heat. This page is for the time after a trip, while it makes none.', lookBack: undefined })
}, 60_000)

test('the mode and the five safety functions read as the plant judges them, at power, after a trip by hand and on the third day', async () => {
  const { safetyFunctions, operatingModes } = compileLfr('unit').automation
  type Tree = (typeof safetyFunctions)[number]['tree']
  const ends = (tree: Tree): readonly { readonly status: string; readonly meaning: string }[] => ('question' in tree ? [...ends(tree.yes), ...ends(tree.no)] : [tree])
  /** The first sentence the plant has for a status of a function; where it has several, the one that holds a word. */
  const says = (id: string, status: string, holds = ''): string => ends(safetyFunctions.find(one => one.id === id)!.tree).find(end => end.status === status && end.meaning.includes(holds))!.meaning
  const modeOf = (id: string): string => operatingModes.find(one => one.id === id)!.label
  const labels = safetyFunctions.map(({ label }) => label)
  expect(labels).toEqual(['Reactor shut down', 'Fuel cooled', 'Heat removed from the lead', 'Lead stays liquid', 'Electrical supply'])
  for (const [status, { word }] of Object.entries(STATUSES)) expect(word).toBe(safetyFunctionStatusWords(status as keyof typeof STATUSES) as typeof word)
  const nowOf = (page: Page) => safetyIn(page.all.get(UNIT)!.variables)!, judged = (page: Page) => nowOf(page).functions.map(({ status, meaning }) => [status, meaning])
  const others = [['green', says('fuel-cooling', 'green')], ['green', says('heat-removal', 'green', 'Feedwater flows')], ['green', says('lead-liquid', 'green')], ['green', says('supply', 'green')]]

  // At power four are good, and the plant does not judge whether the reactor is shut down: it makes heat by design.
  const one = await running(), power = await pageOf(one), otherwise = safetyFunctions[0]!.monitored!.otherwise
  expect(nowOf(power)).toMatchObject({ mode: modeOf('power'), first: NOTHING_FIRST })
  expect(nowOf(power).functions.map(({ label }) => label)).toEqual(labels)
  expect(judged(power)).toEqual([['not-monitored', otherwise], ...others])
  const atPower = await drawn('lead-safety', power, PROT)
  expect(atPower.words).toBe(['Mode and safety functions', 'At power', ...nowOf(power).functions.map(({ label, sign, word, meaning }) => `${label} ${sign} ${word} ${meaning}`), 'First', NOTHING_FIRST].join(' '))
  expect([atPower.body.match(/class="status green/g)?.length, atPower.body.match(/class="status not-monitored/g)?.length]).toEqual([4, 1])

  // A trip by hand: until the rods are in, that one is lost and is what to look at first; then it is good, and the others stay so.
  expect(await one.act(PROT, 'press manual trip')).toMatchObject({ done: true })
  await one.pass(0.5)
  const falls = await pageOf(one)
  expect(judged(falls)).toEqual([['red', says('shutdown', 'red')], ...others])
  expect(nowOf(falls).first).toBe('A bank of shutdown rods is not in.')
  expect((await drawn('lead-safety', falls, PROT)).words).toContain(`Reactor shut down ■ RED ${says('shutdown', 'red')}`)
  await one.pass(4.5)
  const tripped = await pageOf(one)
  expect(judged(tripped)).toEqual([['green', says('shutdown', 'green')], ...others])
  expect(nowOf(tripped)).toMatchObject({ mode: modeOf('settles'), first: 'The trip stands.' })
  expect((await drawn('lead-safety', tripped, PROT)).words).toStartWith(`Mode and safety functions ${leadStates.settles.label} Reactor shut down ● GREEN`)

  // The scenario of the third day.
  const third = await pageOf(await start(definitions, 'lfr-01-third-day', 'safety-third'), [UNIT])
  expect(judged(third)).toEqual([['green', says('shutdown', 'green')], others[0]!, ['green', `No feedwater flows. ${leadStates.steady.meaning}`], ...others.slice(2)])
  expect(nowOf(third)).toMatchObject({ mode: modeOf('between'), first: 'The trip stands.' })
  expect((await drawn('lead-safety', third, PROT)).words).toContain(leadStates.between.label)

  // What is not told is not good, and what may be old is said to be.
  expect(safetyIn({})).toBeUndefined()
  expect(safetyIn({ mode: 'At power', 'safety functions': { list: [{ label: 'Fuel cooled', status: 'fine', meaning: '' }] } })?.functions[0]).toMatchObject({ status: 'unknown', word: 'UNKNOWN' })
  const untold = withOther(power, UNIT, { variables: { mode: null, 'safety functions': null } })
  expect((await drawn('lead-safety', untold, PROT)).words).toBe('Mode and safety functions The unit tells nothing of itself now.')
  const noMode = withOther(power, UNIT, { variables: { mode: null } })
  expect((await drawn('lead-safety', noMode, PROT)).words).toStartWith(`Mode and safety functions ${NO_READING} Reactor shut down`)
}, 60_000)

test('the panel of the mode and the safety functions stands by itself at the desk in every scenario of the unit', async () => {
  const names = [...new Bun.Glob('lfr-01*.json').scanSync(join(import.meta.dir, '../../../scenarios'))].map(file => file.replace(/\.json$/, '')).sort()
  expect(names).toHaveLength(5)
  for (const name of names) {
    const page = await pageOf(await start(definitions, name, `stands-${name}`), [UNIT])
    expect(standing(page.all, page.definitions, []).filter(({ visual }) => visual.code === 'lead-safety').map(({ held }) => held.name), name).toEqual([PROT])
    expect(safetyIn(page.all.get(UNIT)!.variables)?.functions, name).toHaveLength(5)
  }
}, 60_000)

test('while the unit\'s engine stands every panel says so at its top and shows nothing of the unit as if it lived', async () => {
  // A unit that stands from its beginning: what it kept is of another edition of the plant.
  const first = await running()
  await first.pass(10)
  expect(await first.act('/', 'keep', { as: 'session/try-1/kept', means: 'Ten seconds on.' })).toMatchObject({ done: true })
  const kept = JSON.parse(JSON.stringify(await definitions.read('session/try-1/kept')))
  kept.name = 'session/stands/kept', kept.contains.unit.variables.carried.plantVersion = '0'.repeat(64)
  await definitions.write(kept)
  const stood = await pageOf(await start(definitions, kept.name, 'stands')), unit = stood.all.get(UNIT)!, stands = unit.engine?.stands
  // The fault that a look at the session tells of the unit, and the sentence of the panels: the same time and the same reason.
  expect(stood.faults).toEqual([{ component: UNIT, why: `this engine stands since ${timeInWords(stands!.time)}: ${stands?.why}` }])
  expect(stands?.why).toContain('another edition of the lead-cooled plant')
  const sentence = `The unit stands since ${timeInWords(stands!.time)}: ${stands!.why}`
  for (const name of [UNIT, PLANT, EVENTS, PROT]) expect(standsWords(unitOf(stood.all.get(name)!, stood.all))).toBe(sentence)

  // And one that ran and then stands holds numbers that are old: none of them is shown.
  const ran = await pageOf(first), old = withOther(ran, UNIT, { engine: { ...ran.all.get(UNIT)!.engine, stands: { time: 600, why: 'Its code failed: a number is no number any more.' } } })
  const later = 'The unit stands since 00:10:00: Its code failed: a number is no number any more.'
  expect(standsWords(ran.all.get(UNIT))).toBeUndefined()
  for (const [page, says] of [[stood, sentence], [old, later]] as const) {
    expect((await drawn('lead-controls', page, UNIT)).words).toBe(`${says} Its readings and its controls are not shown while it stands: they would be old.`)
    const between = await drawn('lead-between', page, PLANT)
    expect(between.words).toBe(`${says} Hot or frozen ${betweenLimits} The hours to a limit are not shown while the unit stands: they would be old.`)
    expect(between.body).not.toContain('<table')
    expect((await drawn('lead-safety', page, PROT)).words).toBe(`${says} Mode and safety functions They are not shown while the unit stands: they would be old.`)
    const events = await drawn('lead-events', page, EVENTS)
    expect(events.words).toStartWith(`${says} Instructor: faults`)
    expect(events.body.match(/<button[^>]* disabled/g)?.length).toBe(events.body.match(/<button/g)!.length)
  }
  // The same panels of the unit while it ran show its numbers.
  expect((await drawn('lead-controls', ran, UNIT)).body).toContain('value="57.8"')
  expect((await drawn('lead-between', ran, PLANT)).body).toContain('<table')
}, 60_000)

test('a reading that is not set is said as no reading or a dash, never as 0, and nothing is reckoned from it', async () => {
  const one = await running(thirdDay.name, 'not-set'), page = await pageOf(one), sheet = page.all.get(UNIT)!.variables!.sheet as { readonly list: readonly Named<Data>[] }
  const lp1 = `${PLANT}/lp1`, tg = `${PLANT}/tg`, core = `${PLANT}/core`, cold = `${PLANT}/cold`
  const gaps = withOther(withOther(withOther(page, lp1, { variables: { run: null } }), tg, { variables: { 'load-demand': null } }), core, { variables: { 'rods-follow-b': null } })
  const orders = orderedIn(partsIn(gaps.all.get(UNIT)!, gaps.all)), pump = control('LP1.run', 'switch'), load = control('TG.loadDemand', 'number')
  expect(['LP1.run' in orders, 'TG.loadDemand' in orders, 'CORE.rodsFollowB' in orders]).toEqual([false, false, false])
  expect([wordOf(pump.control, orders), askedOf(load.control, orders), setWords(load.control, orders)]).toEqual([NO_READING, undefined, undefined])
  const controls = await drawn('lead-controls', gaps, UNIT), field = /<input id="lead-controls \/unit TG\.loadDemand"[^>]*>/.exec(controls.body)?.[0]
  expect(field).toContain('placeholder="–"')
  expect(field).not.toContain('value=')
  for (const said of ['1 no reading', 'Now: no reading. 5 to 57.8 MW.', 'Regulating rods follow no reading']) expect(controls.words).toContain(said)
  expect(controls.body).toContain('aria-label="Lead pump 1: no reading"')
  // A unit that tells nothing of itself is not said to be without alarms.
  expect(unitNow({}).after).toEqual([{ text: 'The unit tells nothing of itself now.' }])

  // One reading short, and no hour is said: no 0 stands in for it.
  const short = withOther(page, cold, { variables: { 'coldest-lead': null } }), plant = short.all.get(PLANT)!
  expect(betweenIn(partsIn(plant, short.all), short.definitions)).toEqual({ missing: ['COLD.coldestLead'] })
  expect(betweenIn(partsIn(plant, short.all), new Map())).toEqual({ missing: [...betweenPaths] })
  const between = await drawn('lead-between', short, PLANT)
  expect(between.words).toBe(`Hot or frozen ${betweenLimits} The hours to a limit cannot be said: 1 of the readings they go by are not set, or are not seen from here.`)
  expect(between.body).not.toContain('<table')

  // An hour of the sheet that does not say how cold the lead was: a dash in its line, and the looking back goes by the others.
  const holed = withOther(page, UNIT, { variables: { sheet: { list: sheet.list.map((line, i) => (i === sheet.list.length - 1 ? { ...line, coldestC: null, airKw: null } : line)) } } })
  const hours = hoursIn(holed.all.get(UNIT)!.variables!.sheet, holed.time), read = betweenIn(partsIn(page.all.get(PLANT)!, page.all), page.definitions)
  if (!('now' in read)) throw new Error(`not read: ${read.missing.join(', ')}`)
  expect([hours[0]!.coldestC, hours[0]!.airKw, whole(hours[0]!.coldestC), whole(0.2)]).toEqual([undefined, undefined, DASH, '0'])
  expect(betweenWords(read.now, hours).lookBack).toBe(lookBackWords(read.now, hours.slice(1) as never, 380, 480))
  expect((await drawn('lead-between', holed, PLANT)).body.match(/<td[^>]*title="no reading"[^>]*>–<\/td>/g)?.length).toBe(2)
  expect((await drawn('lead-between', page, PLANT)).body).not.toContain('no reading')
  expect(hoursIn(null, 0)).toEqual([])
}, 60_000)
