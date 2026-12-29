// All steps of a procedure at once: the one it is in is marked, those over say when, and each way says where it leads, as the engine goes on.
import { afterAll, expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import type { Answer, Definition, Use } from '@leitbild/scenario'
import { type Held, allIn, laidOver } from '@leitbild/view'
import { start, store } from '../../plant/test/definitions.ts'
import { engine as procedure } from '../engine.ts'
import { isForOpen, leftOpen, stepsSeen } from '../steps.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const step = (number: number, label: string, more: object = {}, ways: Record<string, object> = {}): Use => ({ of: 'tools/procedure/step', parameters: { number, label, ...more },
  contains: Object.fromEntries(Object.entries(ways).map(([name, parameters], i) => [name, { of: 'tools/procedure/way', parameters: { number: i + 1, ...parameters } }])) }) as Use
const own: Definition[] = [
  { form: 'definition/1', name: 'tools/four', of: 'tools/procedure', means: 'Four steps.', parameters: { label: { means: 'What it is called.', is: 'Four' } }, contains: {
    look: step(1, 'Look', { does: ['Look at it.'] }),
    judge: step(2, 'Judge', { cautions: ['It is hot.'] }, { good: { label: 'It is good', to: '../rest' }, bad: { label: 'It is bad' }, away: { label: 'It is gone', 'goes on in': 'Another' }, done: { label: 'Nothing to do', ends: true } }),
    mend: step(3, 'Mend', {}, { again: { label: 'Look once more', to: '../look' } }),
    rest: step(4, 'Rest'),
  } },
  { form: 'definition/1', name: 'tools/try four', means: 'A procedure and a desk.', contains: { desk: { of: 'people/desk' }, procedure: { of: 'tools/four' } } },
]
const { definitions, clear } = await store(...own)
afterAll(clear)

test('the step it is in is marked, also when it comes back to one, and each way says where it leads', async () => {
  const { session, act, pass } = await start(definitions, 'tools/try four', 'try-1', '/desk', { procedure })
  const seen = async (): Promise<ReturnType<typeof stepsSeen>> => {
    const closes = new AbortController(), answer = await session.look('person one', { from: '/desk', component: '/', open: true }, () => {}, closes.signal); closes.abort()
    if (!answer.done || answer.seen === undefined) throw new Error(JSON.stringify(answer))
    const all: ReadonlyMap<string, Held> = allIn('/', laidOver(undefined, answer.seen as Use)), its = all.get('/procedure')!
    return stepsSeen(its, its.variables?.step, all)
  }
  const is = async (): Promise<readonly string[]> => (await seen()).map(one => one.is)
  const steps = await seen()
  expect(steps.map(({ n, label }) => `${n} ${label}`)).toEqual(['1 Look', '2 Judge', '3 Mend', '4 Rest'])
  expect(steps.map(one => one.is)).toEqual(['ahead', 'ahead', 'ahead', 'ahead'])
  expect(steps.map(({ ways }) => ways.map(({ leads }) => leads))).toEqual([['step 2: Judge'], ['step 4: Rest', 'step 3: Mend', 'go on in Another', 'the procedure is at its end'], ['step 1: Look'], ['the procedure is at its end']])
  await act('/procedure', 'begin'); expect(await is()).toEqual(['now', 'ahead', 'ahead', 'ahead'])
  await act('/procedure/look', 'mark', { line: 1, done: true }); await act('/procedure/look', 'confirm'); await pass(5)
  expect(await is()).toEqual(['over', 'now', 'ahead', 'ahead'])
  // It goes where the list said it would.
  await act('/procedure/judge', 'confirm', { way: 'bad' }); expect(await is()).toEqual(['over', 'over', 'now', 'ahead'])
  await act('/procedure/mend', 'confirm', { way: 'again' })
  expect((await seen()).map(({ is: now, at }) => [now, at !== undefined])).toEqual([['now', false], ['over', true], ['over', true], ['ahead', false]])
}, 30_000)

test('what is still open in a step is what the engine refuses it for, and it is told apart from another refusal', async () => {
  const { session, act } = await start(definitions, 'tools/try four', 'try-2', '/desk', { procedure })
  const open = async (): Promise<ReturnType<typeof leftOpen>> => {
    const answer = await session.look('person one', { from: '/desk', component: '/procedure/look' })
    if (!answer.done || answer.seen === undefined) throw new Error(JSON.stringify(answer))
    return leftOpen(allIn('/procedure/look', laidOver(undefined, answer.seen as Use)).get('/procedure/look')!, undefined)
  }
  expect(isForOpen(await act('/procedure/look', 'confirm') as Answer)).toBe(false)
  await act('/procedure', 'begin')
  expect(await open()).toEqual({ lines: [{ at: 0, says: 'Look at it.' }], unmet: false })
  const refused = await act('/procedure/look', 'confirm') as Answer
  expect(refused).toMatchObject({ done: false }); expect(isForOpen(refused)).toBe(true)
  await act('/procedure/look', 'mark', { line: 1, done: true })
  expect((await open()).lines).toEqual([])
  expect(await act('/procedure/look', 'confirm')).toMatchObject({ done: true })
  // Of a way, by the same words as the engine: what nothing reads is for a person to judge.
  const step = { name: '/p/a', contains: [] } as unknown as Held, way = (met: string) => ({ name: '/p/a/on', contains: [], variables: { met } }) as unknown as Held
  expect(['yes', 'not checked', 'no', 'not yet', 'unknown'].map(met => leftOpen(step, way(met)).unmet)).toEqual([false, false, true, true, true])
}, 30_000)

test('the list is read and offers nothing to request: the step it is in is marked, for eyes and for a reader', async () => {
  const { default: Steps } = await import('../Steps.svelte') as { default: Parameters<typeof render>[0] }, more = { cautions: [], does: [], otherwise: [], ways: [] }
  const { body } = render(Steps, { props: { steps: [{ name: '/p/a', n: 1, label: 'Look', is: 'over', at: 60, ...more }, { name: '/p/b', n: 2, label: 'Judge', is: 'now', ...more }, { name: '/p/c', n: 3, label: 'Rest', is: 'ahead', ...more }], time: 90, date: undefined } as never })
  const text = body.replace(/<!--[\s\S]*?-->/g, '')
  expect(text.match(/aria-current="step"/g)).toHaveLength(1)
  expect(text).toMatch(/aria-current="step"[^>]*><details[^>]*><summary[^>]*>2\. Judge <b>now<\/b>/)
  expect(text).toContain('over at 00:01:00')
  for (const no of ['<button', '<input']) expect(text).not.toContain(no)
})
