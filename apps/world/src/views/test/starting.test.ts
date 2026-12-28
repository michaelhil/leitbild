// A start from the page of a session, from its list and from what was kept: never two at once, and nothing of it is said beforehand.
import { expect, test } from 'bun:test'
import type { Answer } from '@leitbild/scenario'
import { type Client, STARTING, oneStartAtOnce } from '@leitbild/view'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

test('two presses in a row start one session, and after a refusal the next press starts again', async () => {
  const sent: string[] = [], told: boolean[] = []
  let answers: (answer: Answer) => void = () => undefined
  const client: Pick<Client, 'start'> = { start: scenario => { sent.push(scenario); return new Promise(done => { answers = done }) } }
  const starts = oneStartAtOnce(underWay => { told.push(underWay) }), press = (of: string) => starts.start(() => client.start(of))
  const first = press('supply-run')
  // Also what was kept starts nothing beside it.
  expect([await press('supply-run'), await press('agent/one/half way')]).toEqual([undefined, undefined])
  answers({ done: false, why: 'There is no such scenario.', instead: 'Look at the scenarios.', because: 'name' })
  expect(await first).toMatchObject({ done: false, because: 'name' })
  void press('horten-moss-ferry')
  expect([sent, told]).toEqual([['supply-run', 'horten-moss-ferry'], [true, false, true]])
})

test('before a start the list has its button, and does not say that it starts', async () => {
  const { default: SessionList } = await import('../scenario/SessionList.svelte') as { default: Parameters<typeof render>[0] }
  const drawn = (scenario: string): string => render(SessionList, { props: { client: {}, scenario, goes: () => undefined } as never }).body.replace(/<!--[\s\S]*?-->/g, '')
  expect(drawn('supply-run')).toMatch(/<button>Start<\/button>/)
  expect(drawn('')).toMatch(/<button disabled[^>]*>Start<\/button>/)
  expect(drawn('supply-run')).not.toContain(STARTING)
})
