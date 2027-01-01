// Leaving a session: what the page says of it, and the list that says by itself when it has come to rest. And the rule of a name, at its field.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { type Answer, isPart } from '@leitbild/scenario'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { NAME_IS } from '../scenario/words.ts'
import { pageOf } from './mounted.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

test('the button that leaves a session to rest says what it does, that the roles stay, and who else is there', async () => {
  const { default: OwnSession } = await import('../scenario/OwnSession.svelte') as { default: Parameters<typeof render>[0] }
  const said = (it: 'rests' | 'runs on', alsoHere: readonly string[]): string => render(OwnSession, { props: { client: {}, session: {}, about: { 'when left': { it, after: 60 } }, change: undefined, alsoHere, goes: () => undefined, renewed: () => undefined, over: () => undefined } as never })
    .body.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  expect(said('rests', [])).toContain('When nobody has looked for 60 seconds, it rests. “Let it rest” takes you to your sessions: it still runs for those seconds, and then rests. You keep your roles, and it goes on from there when you come back.')
  expect(said('rests', [])).not.toContain('here too')
  expect(said('rests', ['person two'])).toContain('person two is here too: it does not rest while any of them looks.')
  expect(said('rests', ['person two', 'ai ada'])).toContain('person two, ai ada are here too')
  expect(said('runs on', [])).toContain('Stop looking')
  expect(said('runs on', [])).not.toContain('Let it rest')
})

test('only whoever is in charge is offered to end the session', async () => {
  const page = await pageOf(join(import.meta.dir, '../scenario/OwnSession.svelte'))
  const said = async (may: string): Promise<string> => {
    const mine = async (): Promise<Answer> => ({ done: true, seen: [{ name: 'one-two', scenario: 'try/room', is: 'running', roles: ['/desk'], may }], 'keeps under': 'agent/one' } as Answer)
    const shown = page.mounted({ client: { mine }, session: { name: 'one-two' }, about: { 'when left': { it: 'rests', after: 60 } }, change: undefined, alsoHere: [], goes: () => undefined, renewed: () => undefined, over: () => undefined })
    await Bun.sleep(5)
    try { return shown.text() } finally { shown.close() }
  }
  try {
    expect(await said('in charge')).toContain('End this session')
    const other = await said('change')
    expect(other).toContain('Let it rest'); expect(other).not.toContain('End this session')
  } finally { await page.end() }
}, 60_000)

test('while one of the sessions runs their list is asked for again, says when it rests, and then asks no more', async () => {
  const page = await pageOf(join(import.meta.dir, '../scenario/SessionList.svelte')), every: (() => void)[] = [], real = globalThis.setInterval
  let is = 'running', asked = 0
  const mine = async (): Promise<Answer> => { asked += 1; return { done: true, seen: [{ name: 'one-two', scenario: 'try/room', is, roles: ['/desk'] }], 'keeps under': 'agent/one' } as Answer }, turn = async (): Promise<void> => { for (const does of every) does(); await Bun.sleep(5) }
  try {
    globalThis.setInterval = ((does: () => void) => { every.push(does); return 0 }) as never
    const list = page.mounted({ client: { mine }, scenario: '', goes: () => undefined })
    await Bun.sleep(5)
    expect(list.text()).toContain('try/room, running'); expect(list.text()).toContain('This list then says so.')
    await turn()
    expect(asked).toBe(2)
    is = 'resting'
    await turn()
    expect(list.text()).toContain('try/room, resting'); expect(list.text()).not.toContain('This list then says so.')
    await turn()
    expect(asked).toBe(3)
    list.close()
  } finally { globalThis.setInterval = real; await page.end() }
}, 60_000)

test('the name that the rule gives as an example is one', () => {
  expect(isPart(NAME_IS.split(': ').at(-1)!)).toBe(true)
  expect(['Before the trip', 'before  the trip', 'trip_2'].filter(isPart)).toEqual([])
})
