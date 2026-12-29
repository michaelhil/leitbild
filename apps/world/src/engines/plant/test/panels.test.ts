// The panel of the old plant: its safety functions as every unit tells them, and the procedure each asks for; and what a log of the unit keeps
// for its overview.
import { afterAll, expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import type { Data, Definition, Named, Use } from '@leitbild/scenario'
import { type Held, allIn, laidOver } from '@leitbild/view'
import { compileProcessPlant } from '../../../plugins/process-plant/plant-compiler.ts'
import { createPwrReferencePlantDefinition } from '../../../plugins/process-plant/plant-definitions.ts'
import { type Drawn, WINDOW } from '../../../views/display/readings.ts'
import { calledIn, offersOf, standing } from '../../../views/scenario/shown.ts'
import { openOn } from '../../procedure/open.ts'
import { engine as procedure } from '../../procedure/engine.ts'
import { inOneLine, judgedIn, offerOf } from '../panels/safety-functions.ts'
import { tripButtonOf } from '../panels/plant-trip.ts'
import { alone, start, store } from './definitions.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })
const { definitions, clear } = await store(alone)
afterAll(clear)

/** What a page holds of a session, and the panel as it is drawn of that. */
const pageOf = async ({ session }: Awaited<ReturnType<typeof start>>, from = '/desk') => {
  const closes = new AbortController(), answer = await session.look('person one', { from, component: '/', open: true }, () => {}, closes.signal); closes.abort()
  if (!answer.done || answer.seen === undefined) throw new Error(JSON.stringify(answer))
  const all = allIn('/', laidOver(undefined, answer.seen as Use)!), known = new Map<string, Definition>()
  for (const { of } of all.values()) if (of !== undefined && !known.has(of)) known.set(of, await definitions.read(of) as Definition)
  return { all, known }
}
const drawn = async (all: ReadonlyMap<string, Held>, known: ReadonlyMap<string, Definition>, may = true): Promise<string> => {
  const { default: Panel } = await import('../panels/safety-functions.svelte') as { default: Parameters<typeof render>[0] }, panel = standing(all, known, []).find(({ visual }) => visual.code === 'safety-functions')!
  return render(Panel, { props: { ...panel, follows: {}, all, definitions: known, lines: [], time: 0, date: undefined, broken: undefined, may: () => may, request: async () => ({ done: true }), choose: () => {} } as never }).body.replace(/<!--[\s\S]*?-->/g, '')
}
const wordsIn = (body: string): string => body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

test('every procedure that a safety function can ask for is offered by the shelf of a unit', async () => {
  const plant = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'unit' })), asked = [...new Set(JSON.stringify(plant.automation.safetyFunctions).match(/(?<="procedure":")[^"]+/g))]
  const shelf = await definitions.read('procedures/plant') as Definition, offers = offersOf({ name: '/shelf', of: 'x', contains: [] }, new Map([['x', shelf]]))
  expect(asked.length).toBeGreaterThan(12)
  expect(asked.filter(called => offerOf(called, offers) === undefined)).toEqual([])
  expect(offerOf('FR-C.1', offers)?.of).toBe('procedures/plant/fr-c-1')
})

test('what asks for most stands first, what is good in one line; two units are told apart, and one that is not seen is not judged', () => {
  const unit = (name: string, said: readonly (readonly [label: string, status: string | null, procedure?: string])[], open: readonly string[] = []): readonly Held[] => {
    const functions = said.map(([label, status, procedure], i) => ({ name: `/${name}/plant/f${i}`, of: 'plant/safety-function#3', contains: [], parameters: { label }, variables: { status, meaning: `${label} means`, procedure: procedure ?? null, 'checks-not-met': [] } }))
    return [
      { name: `/${name}`, contains: [`/${name}/plant`, `/${name}/procedures`], parameters: { label: name.toUpperCase() } }, { name: `/${name}/plant`, contains: functions.map(one => one.name) }, { name: `/${name}/plant/logic`, contains: [] },
      { name: `/${name}/procedures`, of: 'shelf', contains: open.map(one => `/${name}/procedures/${one}`) }, ...open.map(one => ({ name: `/${name}/procedures/${one}`, contains: [] })), ...functions] as unknown as readonly Held[]
  }
  const shelf: Definition = { form: 'definition/1', name: 'shelf', means: 'Procedures.', properties: { offers: { means: 'what it offers', is: { list: [{ of: 'p/fr-c-1', label: 'FR-C.1 Core' }, { of: 'p/fr-c-10', label: 'FR-C.10 Other' }, { of: 'p/fr-i-2', label: 'FR-I.2 Level' }] } } } }
  const all = new Map([
    ...unit('one', [['Level', 'yellow', 'FR-I.2'], ['Heat', 'green'], ['Core', 'red', 'FR-C.1'], ['Vessel', 'nonsense'], ['Air', 'not-monitored'], ['Rods', 'orange', 'FR-X.9']], ['fr-i-2']), ...unit('two', [['Heat', 'green'], ['Core', 'green']]), ...unit('three', [['Heat', null]]),
  ].map(held => [held.name, held]))
  const [one, two, ...others] = judgedIn(['one', 'two', 'three'].map(name => all.get(`/${name}/plant/logic`)!), all, new Map([['shelf', shelf]]))
  expect(others).toEqual([])
  expect(one!.open.map(({ label, status }) => [label, status])).toEqual([['Core', 'red'], ['Rods', 'orange'], ['Vessel', 'unknown'], ['Level', 'yellow']])
  expect(one!.open.map(({ asks }) => asks)).toEqual([
    { called: 'FR-C.1', shelf: '/one/procedures', offer: { of: 'p/fr-c-1', label: 'FR-C.1 Core' }, isOpen: false }, { called: 'FR-X.9', isOpen: false }, undefined, { called: 'FR-I.2', shelf: '/one/procedures', offer: { of: 'p/fr-i-2', label: 'FR-I.2 Level' }, isOpen: true }])
  expect([one!.green, one!.notJudged, two]).toEqual([['Heat'], ['Air'], { name: '/two', label: 'TWO', open: [], green: ['Heat', 'Core'], notJudged: [] }])
  expect([inOneLine('green', two!.green), inOneLine('not-monitored', [])]).toEqual(['GREEN: Heat, Core', undefined])
})

test('a unit at power is good in one line; after a loss of its feedwater its panel opens the procedure that the plant asks for', async () => {
  const run = await start(definitions, alone.name, 'try-1', '/desk', { procedure }), power = await pageOf(run)
  expect(wordsIn(await drawn(power.all, power.known))).toBe('Safety functions GREEN: Core cooling, Heat sink, RCS integrity, Containment, RCS inventory NOT JUDGED: Subcriticality')
  expect(await run.act('/', 'set', { session: { speed: 1 } })).toMatchObject({ done: true })
  for (const valve of ['a', 'b', 'c', 'd']) expect(await run.act(`/unit/plant/aux-feedwater-valve-${valve}`, 'isolate')).toMatchObject({ done: true })
  expect(await run.act('/unit/plant/manual-reactor-trip', 'press')).toMatchObject({ done: true }); await run.pass(60)
  const lost = await pageOf(run), body = await drawn(lost.all, lost.known), words = wordsIn(body)
  // Red stands in its word and its sign, says what it means, and opens the procedure; what is good stays in one line.
  expect(words).toStartWith('Safety functions Heat sink ■ RED No steam generator has level on span')
  expect(body).toContain('>Open FR-H.1 Response to Loss of Secondary Heat Sink</button>')
  expect(words).toEndWith('GREEN: Subcriticality, Core cooling, RCS integrity, Containment, RCS inventory')
  // Who may not take a procedure in is told which it is, and has no button for it.
  const reads = await drawn(lost.all, lost.known, false)
  expect(reads).not.toContain('>Open FR-H.1'); expect(wordsIn(reads)).toContain('It asks for FR-H.1 Response to Loss of Secondary Heat Sink.')
  // What the button does.
  const [unit] = judgedIn([lost.all.get('/unit/plant/logic')!], lost.all, lost.known), { shelf, offer } = unit!.open[0]!.asks!
  expect(await openOn(shelf!, offer!.of, lost.all, async (component, action, sent) => await run.act(component, action, sent as Named<Data>) as never)).toBe('/unit/procedures/fr-h-1')
  const opened = await pageOf(run)
  expect(opened.all.get('/unit/procedures/fr-h-1')?.of).toStartWith('procedures/plant/fr-h-1')
  expect(wordsIn(await drawn(opened.all, opened.known))).toContain('It asks for FR-H.1 Response to Loss of Secondary Heat Sink, which is open.')
}, 60_000)

test('the card of each unit has the trip of its own reactor, which says whose it is; who may not press it has no button', async () => {
  const two: Definition = { ...alone, name: 'tools/two units', contains: { desk: { of: 'people/desk' }, one: { of: 'plant/unit', parameters: { label: 'Unit 1' } }, two: { of: 'plant/unit', parameters: { label: 'Unit 2' } } } }
  const own = await store(two)
  try {
    const run = await start(own.definitions, two.name), { all, known } = await pageOf(run)
    const { default: Panel } = await import('../panels/plant-trip.svelte') as { default: Parameters<typeof render>[0] }
    const card = (unit: string, may: (name: string, action: string) => boolean): string => {
      const held = all.get(unit)!, definition = known.get(held.of!)!
      return wordsIn(render(Panel, { props: { held, definition, visual: definition.visuals!.panel, follows: {}, all, definitions: known, lines: [], time: 0, broken: undefined, may, request: async () => ({ done: true }), choose: () => {} } as never }).body)
    }
    for (const [unit, label] of [['/one', 'Unit 1'], ['/two', 'Unit 2']] as const) {
      expect(calledIn(all.get(unit)!, known.get(all.get(unit)!.of!))).toBe(label)
      expect(tripButtonOf(all.get(unit)!, all)?.name).toBe(`${unit}/plant/manual-reactor-trip`)
      // It is asked of this unit's button and of no other, and takes a second press: the three dots.
      expect(card(unit, (name, action) => name === `${unit}/plant/manual-reactor-trip` && action === 'press')).toBe(`Trip the reactor of ${label} …`)
      expect(card(unit, () => false)).toBe('')
    }
  } finally { await own.clear() }
}, 60_000)

test('a log of the unit keeps the curves of the overview, once, for as long as a display looks back', async () => {
  const unit = await definitions.read('plant/unit') as Definition, overview = await definitions.read('displays/plant/overview') as Definition, drawn = overview.properties!.drawing!.is as unknown as Drawn
  const traced = drawn.nodes.flatMap(({ bindings }) => bindings.filter(({ trace }) => trace === true)).map(({ ref }) => `plant/${ref}`)
  const { of, every, back } = unit.contains!.curves!.parameters as Named<Data>
  expect(traced).toHaveLength(8)
  expect([of, every, back] as unknown).toEqual([traced, 5, WINDOW])
  expect((unit.contains!.log!.parameters!.of as readonly string[]).filter(one => traced.includes(one))).toEqual([])
})
