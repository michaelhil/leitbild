// The reason under a step and of a procedure: an AI in a role is told it by a look, and the panel shows it closed.
import { afterAll, expect, test } from 'bun:test'
import { plugin } from 'bun'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import type { Data, Definition, Named, Use } from '@leitbild/scenario'
import { type Held, allIn, laidOver } from '@leitbild/view'
import { definitionsOnDisk } from '../../../scenarios/store.ts'
import { start } from '../../plant/test/definitions.ts'
import { LINES, SPARE, isLong, titled } from '../../../views/scenario/long.ts'
import { engine as procedure } from '../engine.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const OF_ALL = ['The limits are our own choice.', 'Steam holds in every step.'], OF_ONE = ['Each bus feeds half of the pumps.', 'With both dead the air cooling needs no power.'], WAY = 'One bus is enough for the next step.'
const own: Definition[] = [
  { form: 'definition/1', name: 'tools/buses', of: 'tools/procedure', means: 'Look at the buses.', parameters: { label: { means: 'What it is called.', is: 'Buses' }, because: { means: 'Where its limits come from.', is: OF_ALL } }, contains: {
    power: { of: 'tools/procedure/step', parameters: { number: 1, label: 'Check that both buses have power', does: ['Both buses: POWERED.'], because: OF_ONE, otherwise: ['1. IF a bus is dead, THEN close it.', '2. Go on.'] }, contains: { on: { of: 'tools/procedure/way', parameters: { label: 'Go on', because: WAY } } } },
    close: { of: 'tools/procedure/step', parameters: { number: 2, label: 'Close it', otherwise: ['Wait.'] } } } },
  { form: 'definition/1', name: 'tools/try', means: 'A procedure, a desk and an AI that only sees.', contains: {
    desk: { of: 'people/desk' }, reader: { of: 'people/desk', role: { for: ['ai'], sees: ['procedure'], requests: [], changes: [] } }, procedure: { of: 'tools/buses' } } },
]
const data = await mkdtemp(join(tmpdir(), 'because-')), source = join(import.meta.dir, '../../..')
afterAll(() => rm(data, { recursive: true, force: true }))
const onDisk = await definitionsOnDisk(data, [join(source, 'scenarios'), ...['guide', 'log', 'moment', 'procedure'].map(name => join(source, 'engines', name, 'definitions'))])
const more = new Map(own.map(one => [one.name, { ...one, name: `${one.name}#1` }]))
const definitions = { ...onDisk, read: async (name: string) => more.get(name.split('#')[0]!) ?? await onDisk.read(name) }
const begun = async () => start(definitions, 'tools/try', 'try-1', '/desk', { procedure })

test('an AI in a role is told the reason of a step by a look at the step, and the procedure\'s own by a look at the procedure', async () => {
  const { session } = await begun(), AI = 'ai ada'
  expect(await session.request(AI, { component: '/reader', action: 'take' })).toMatchObject({ done: true })
  const told = async (component: string, more: Named<Data> = {}): Promise<unknown> => session.look(AI, { from: '/reader', component, ...more })
  expect(await told('/procedure/power')).toMatchObject({ done: true, seen: { parameters: { because: OF_ONE } } })
  const whole = await told('/procedure')
  expect(whole).toMatchObject({ done: true, seen: { parameters: { because: OF_ALL } } })
  expect(JSON.stringify(whole)).not.toContain(OF_ONE[0]!) // It names its steps, and no more of them.
  // In words, too.
  const inWords = JSON.stringify(await told('/procedure/power', { as: 'text' }))
  for (const paragraph of OF_ONE) expect(inWords).toContain(paragraph)
})

/** The panel as it is drawn now, of what the desk sees, or of that changed. */
const drawnBy = ({ session }: Awaited<ReturnType<typeof begun>>) => async (changed: (all: ReadonlyMap<string, Held>) => ReadonlyMap<string, Held> = all => all): Promise<string> => {
  const { default: Panel } = await import('../panels/procedure.svelte') as { default: Parameters<typeof render>[0] }
  const closes = new AbortController(), answer = await session.look('person one', { from: '/desk', component: '/', open: true }, () => {}, closes.signal); closes.abort()
  if (!answer.done || answer.seen === undefined) throw new Error(JSON.stringify(answer))
  const all = changed(allIn('/', laidOver(undefined, answer.seen as Use)!)), held = all.get('/procedure')!, definition = (await definitions.read('tools/procedure'))!, { shows } = definition.visuals!.panel as unknown as { readonly shows: Named<string> }
  const follows = Object.fromEntries(Object.entries(shows).flatMap(([name, of]) => { const is = held.parameters?.[of] ?? held.variables?.[of]; return is === undefined || is === null ? [] : [[name, is]] }))
  return render(Panel, { props: { held, follows, all, definitions: new Map(), definition, visual: definition.visuals!.panel, lines: [], time: 0, date: undefined, broken: undefined, may: () => true, request: async () => ({ done: true }) } as never }).body.replace(/<!--[\s\S]*?-->/g, '')
}

test('the panel shows both reasons closed, that of the step before its ways, and that of a way open', async () => {
  const run = await begun(), { act } = run, drawn = drawnBy(run)
  const closed = (title: string, paragraphs: readonly string[]): RegExp => new RegExp(`<details><summary>${title}</summary><div[^>]*><div[^>]*>${paragraphs.map(one => `<p[^>]*>${one}</p>`).join('')}</div></div>\\s*</details>`)
  expect(await drawn()).toMatch(closed('Where its limits come from', OF_ALL)); expect(await drawn()).not.toContain('<summary>Why<')
  await act('/procedure', 'begin')
  const first = await drawn()
  expect(first).toMatch(closed('Why', OF_ONE)); expect(first).toMatch(closed('Where its limits come from', OF_ALL))
  expect(first).toMatch(new RegExp(`<p[^>]*>${WAY}</p>`))
  const places = ['Both buses: POWERED.', '<summary>Why<', WAY, 'Where its limits come from'].map(one => first.indexOf(one))
  expect(places).toEqual([...places].sort((a, b) => a - b))
  // A line with a number of its own has no bullet before it.
  expect(first).toMatch(/<ul class="[^"]*numbered[^"]*"><li>1\. IF/)
  // A step without a reason has nothing to open.
  await act('/procedure/power', 'confirm', { way: 'on', why: 'to see' })
  expect(await drawn()).toContain('Close it'); expect(await drawn()).toMatch(/<ul(?![^>]*numbered)[^>]*><li>Wait\./); expect(await drawn()).not.toContain('<summary>Why<')
})

test('a reading is pressed to see the component it is of; where the role does not see that one, or nothing reads it, it is only its words', async () => {
  const run = await begun(), bus = { name: '/unit/plant/bus', contains: [], variables: { live: true } } as Held
  await run.act('/procedure', 'begin')
  const reads = { list: [{ label: 'Bus A', variable: 'plant/bus.live' }, { label: 'Bus B', variable: 'plant/other.live' }, { label: 'The room', unit: 'K' }] }
  const checks = ['/unit/plant/bus', '/unit/plant/other'].map((of, i) => ({ name: `/procedure/power/on/${i}`, of: 'tools/procedure/check#1', contains: [], connected: [of], parameters: { number: i + 1, label: `Check ${i + 1}` }, variables: { reads: { is: true }, met: 'yes' } }) as unknown as Held)
  const body = await drawnBy(run)(all => {
    const step = all.get('/procedure/power')!, way = all.get('/procedure/power/on')!, held = all.get('/procedure')!
    return new Map([...all, [bus.name, bus], [step.name, { ...step, parameters: { ...step.parameters, reads } }], [way.name, { ...way, contains: checks.map(({ name }) => name) }], ...checks.map(check => [check.name, check] as const), [held.name, { ...held, parameters: { ...held.parameters, about: 'unit' } }]])
  })
  const row = (label: string): string => new RegExp(`<th[^>]*>((?:(?!</th>).)*${label}(?:(?!</th>).)*)</th><td[^>]*>([^<]*)`).exec(body)!.slice(1).map(one => one.replace(/ (class|title)="[^"]*"/g, '')).join(' | ')
  expect(['Bus A', 'Bus B', 'The room', 'Check 1', 'Check 2'].map(row)).toEqual(['<button type="button">Bus A</button> | yes', 'Bus B | not set', 'The room | read nowhere here', '<button type="button">Check 1</button> | yes', 'Check 2 | yes'])
})

test('a title at the beginning of a reason stands apart from its text; a text is cut by its height on the page, and not for a few lines', () => {
  expect([titled('**Too hot.** It cools.'), titled('**Why: so:** It cools.'), titled('It cools. **Not** a title.')]).toEqual([
    { title: 'Too hot', text: 'It cools.' }, { title: 'Why: so', text: 'It cools.' }, { text: 'It cools. **Not** a title.' }])
  expect([isLong(LINES * 20, 20), isLong((LINES + SPARE) * 20, 20), isLong((LINES + SPARE) * 20 + 1, 20), isLong(0, 20), isLong(900, 0)]).toEqual([false, false, true, false, false])
})
