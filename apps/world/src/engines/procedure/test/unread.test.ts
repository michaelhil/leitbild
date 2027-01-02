// A check whose variable is not set: it says which one, and why where a second variable of the same component tells it.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Data, Definition, EngineCode, Named, Use } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { definitionsOnDisk } from '../../../scenarios/store.ts'
import { start } from '../../plant/test/definitions.ts'
import { engine as procedure } from '../engine.ts'
import { unreadOf } from '../panels/unread.ts'

/** An instrument that has failed by the 11th second, and shows 7 from the 21st on. */
const gauge: EngineCode = () => ({ compute: (to, read) => ({ variables: { [read.engine]: to > 20 ? { shows: 7, 'not shown because': null } : { shows: null, held: 3, 'not shown because': to > 10 ? 'failed' : 'not computed yet' } } }) })
const instrument: Definition = { form: 'definition/1', name: 'tools/gauge', means: 'An instrument.', engine: { code: 'gauge' }, variables: {
  shows: { sort: 'number', means: 'the level; not set while it shows nothing, and then "not shown because" says why' },
  held: { sort: 'number', means: 'what it showed last' },
  more: { sort: 'data', means: 'what else it sends, each by its name' },
  last: { sort: ['number'], means: 'what it showed before' },
  on: { sort: 'true or false', means: 'whether it is on' },
  of: { sort: 'name', means: 'what it is a gauge of' },
  'not shown because': { sort: 'text', 'one of': ['failed', 'out of range', 'not computed yet'], means: 'why it shows nothing; not set while it shows' } } }
/** One check of the gauge, this deep in the procedure. */
const check = (label: string, deep: number, parameters: Named<Data> = {}): Use =>
  ({ of: 'tools/procedure/check', parameters: { label, variable: 'shows', 'at least': 5, ...parameters }, connected: [`${'../'.repeat(deep)}gauge`] })
const WHY = { why: 'not shown because' }, both = (): Named<Use> => ({ plain: check('Level A', 4), told: check('Level B', 4, WHY) })
const own: Definition[] = [instrument,
  { form: 'definition/1', name: 'tools/reading', of: 'tools/procedure', means: 'Read the gauge.', contains: { look: { of: 'tools/procedure/step', parameters: { number: 1, label: 'Look' }, contains: {
    plain: { of: 'tools/procedure/way', parameters: { number: 1, label: 'Without a reason' }, contains: { one: check('Level', 3) } },
    told: { of: 'tools/procedure/way', parameters: { number: 2, label: 'With a reason' }, contains: { one: check('Level', 3, WHY) } },
    all: { of: 'tools/procedure/way', parameters: { number: 3, label: 'All of these' }, contains: { these: { of: 'tools/procedure/checks', parameters: { label: 'All of these' }, contains: both() } } },
    any: { of: 'tools/procedure/way', parameters: { number: 4, label: 'One of these' }, contains: { these: { of: 'tools/procedure/checks', parameters: { label: 'One of these', 'one is enough': true }, contains: both() } } },
  } } } },
  { form: 'definition/1', name: 'tools/try', means: 'A gauge and what reads it.', contains: { desk: { of: 'people/desk' }, gauge: { of: 'tools/gauge' }, procedure: { of: 'tools/reading' } } },
]
const data = await mkdtemp(join(tmpdir(), 'unread-')), source = join(import.meta.dir, '../../..')
afterAll(() => rm(data, { recursive: true, force: true }))
const onDisk = await definitionsOnDisk(data, [join(source, 'scenarios'), ...['guide', 'log', 'moment', 'procedure'].map(name => join(source, 'engines', name, 'definitions'))])
const more = new Map(own.map(one => [one.name, { ...one, name: `${one.name}#1` }]))
const definitions = { ...onDisk, read: async (name: string) => more.get(name.split('#')[0]!) ?? await onDisk.read(name) }

test('a check says which variable is not set, and why where it names the variable that tells it; so do several that count as one', async () => {
  const { act, at, pass, look } = await start(definitions, 'tools/try', 'try-1', '/desk', { procedure, gauge }), look1 = '/procedure/look'
  const why = async (way: string) => (await act(look1, 'confirm', { way }, true) as { readonly why?: string }).why?.replace('The engine /procedure refuses: ', '')
  await pass(5); await act('/procedure', 'begin'); await pass(2)
  expect(await at(`${look1}/plain/one`)).toEqual({ reads: null, 'so since': null, met: 'unknown', 'cannot read': 'shows', because: null })
  expect(await at(`${look1}/told/one`)).toEqual({ reads: null, 'so since': null, met: 'unknown', 'cannot read': 'shows', because: 'not computed yet' })
  expect(await why('told')).toBe('something is open: unknown: Level (shows is not set: not computed yet)')
  await pass(8) // The reason changes, and what is said with it.
  expect(await why('plain')).toBe('something is open: unknown: Level (shows is not set)')
  expect(await why('told')).toBe('something is open: unknown: Level (shows is not set: failed)')
  expect(await why('all')).toBe('something is open: unknown: Level A (shows is not set); unknown: Level B (shows is not set: failed)')
  expect(await why('any')).toBe('something is open: unknown: One of these (Level A, shows is not set; Level B, shows is not set: failed)')
  await pass(10)
  for (const name of ['plain/one', 'told/one', 'any/these/told']) expect(await at(`${look1}/${name}`)).toMatchObject({ reads: { is: 7 }, met: 'yes', 'cannot read': null, because: null })
  expect(await act(look1, 'confirm', { way: 'all' })).toMatchObject({ done: true })
  expect(await look('/')).not.toHaveProperty('faults')
})

test('a check that names a variable that is not there, or as the reason one that is no text, is refused and says which', async () => {
  const { act, at } = await start(definitions, 'tools/try', 'try-1', '/desk', { procedure, gauge }), check = '/procedure/look/told/one'
  const set = (parameters: Named<Data>) => act(check, 'set', { parameters }), before = await at(check)
  expect(await set({ variable: 'show' })).toMatchObject({ done: false, why: expect.stringContaining('the check one of told: it reads "show", and /gauge has no variable of that name') })
  expect(await set({ why: 'nothing' })).toMatchObject({ done: false, why: expect.stringContaining('the check one of told: its "why" names "nothing", and /gauge has no variable of that name') })
  expect(await set({ why: 'held' })).toMatchObject({ done: false, why: expect.stringContaining('its "why" names "held", and /gauge has that variable not as a text') })
  expect(await at(check)).toEqual(before)
  // One that is there and is not set is right as it is written.
  expect(await set({ why: null, variable: 'held' })).toMatchObject({ done: true })
  const wrong = { ...definitions, read: async (name: string) => { const one = await definitions.read(name); return one?.name === 'tools/reading#1' ? JSON.parse(JSON.stringify(one).replaceAll('"why":"not shown because"', '"why":"not shown becaus"')) as Definition : one } }
  const told = await start(wrong, 'tools/try', 'try-1', '/desk', { procedure, gauge }).then(({ answer }) => JSON.stringify(answer), (failed: Error) => failed.message)
  expect(told).toContain('has no variable of that name')
})

test('a check that compares a variable of another sort than its word asks for is refused, and both sorts are said', async () => {
  const { act, at } = await start(definitions, 'tools/try', 'try-1', '/desk', { procedure, gauge }), check = '/procedure/look/plain/one', before = await at(check)
  const why = async (parameters: Named<Data>): Promise<unknown> => { const answer = await act(check, 'set', { parameters: { 'at least': null, ...parameters } }) as { readonly done: boolean; readonly why?: string }; return answer.done || answer.why?.split('the check one of plain: ')[1]?.replace(/\.$/, '') }
  expect(await why({ variable: 'held', 'is text': '3' })).toBe('"is text" asks for a text, and "held" of /gauge is a number')
  expect(await why({ variable: 'not shown because', 'at most': 3 })).toBe('"at most" asks for a number, and "not shown because" of /gauge is a text')
  expect(await why({ variable: 'shows', 'at least': 5, 'is true': true })).toBe('"is true" asks for true or false, and "shows" of /gauge is a number')
  expect([await why({ variable: 'more', 'is true': true }), await why({ variable: 'last', above: 1 })]).toEqual(['"is true" asks for true or false, and "more" of /gauge is data with names', '"above" asks for a number, and "last" of /gauge is a list'])
  expect(await at(check)).toEqual(before)
  expect([await why({ variable: 'not shown because', 'is text': 'failed' }), await why({ variable: 'on', 'is text': null, 'is true': false }), await why({ variable: 'of', 'is true': null, 'is text': '/gauge' })]).toEqual([true, true, true])
})

test('the page says the variable, the reason and what the variable means, and of one that was read nothing', () => {
  const held = (name: string, of: string, variables: Named<Data>, connected: readonly string[] = []): Held => ({ name, of, contains: [], connected, variables }) as unknown as Held
  const from = held('/gauge', 'tools/gauge#1', {}), all = new Map([[from.name, from]]), known = new Map([['tools/gauge#1', instrument]])
  const one = (variables: Named<Data>): Held => held('/procedure/look/told/one', 'tools/procedure/check#1', variables, ['/gauge'])
  const means = 'What it means: the level; not set while it shows nothing, and then "not shown because" says why.'
  expect(unreadOf(one({ 'cannot read': 'shows', because: 'failed' }), all, known)).toBe(`shows is not set: failed. ${means}`)
  expect(unreadOf(one({ 'cannot read': 'shows', because: null }), all, known)).toBe(`shows is not set. ${means}`)
  expect(unreadOf(one({ 'cannot read': 'shows', because: 'failed' }), new Map(), known)).toBe('shows is not set: failed.')
  expect(unreadOf(one({ reads: { is: 7 }, 'cannot read': null }), all, known)).toBeUndefined()
})
