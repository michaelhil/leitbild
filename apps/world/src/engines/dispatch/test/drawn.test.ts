// What the panels of the dispatch write on the page, drawn as a server draws them: nothing is pressed here.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { type Definition, definitionOver, type Seen } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { people, start } from './tried.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const whole = (name: string): Definition => { const own = people.get(name.replace(/#.*/, '')) as Definition; return own.of === undefined ? own : definitionOver(whole(own.of), own) }
const DISPATCH = '/exercise/dispatch', CALL = '/exercise/calls/tistedal-fall', AMB = '/exercise/ambulance/amb-4'

test('the card of a call and of a unit show what was done by what is so now, and in no sentence that names variables', async () => {
  const { act, look } = await start('halden-emergency', '/instructor')
  const drawn = async (panel: 'call' | 'unit' | 'desk', name: string): Promise<string> => {
    const { default: Panel } = await import(`../panels/${panel}.svelte`) as { default: Parameters<typeof render>[0] }, all = new Map<string, Held>(), definitions = new Map<string, Definition>()
    for (const one of [DISPATCH, CALL, AMB]) { const { contains: _, ...own } = (await look(one)).seen as unknown as Seen; all.set(one, { ...own, name: one, contains: [] }); definitions.set(own.of!, whole(own.of!)) }
    const nothing = (): void => undefined
    return render(Panel, { props: { held: all.get(name), all, definitions, definition: undefined, visual: {}, follows: {}, lines: [], time: 0, date: undefined, broken: undefined, may: () => true, request: async () => ({ done: true }), hold: nothing, choose: nothing, isOpened: () => false, opens: nothing } as never }).body
  }
  expect(await drawn('call', CALL)).not.toContain('On the way: ')
  expect(await act(CALL, 'send', { units: [AMB] })).toMatchObject({ done: true })
  const sent = await drawn('call', CALL)
  expect(sent).toContain('On the way: A4')
  expect(await drawn('unit', AMB)).toContain('Last order: send')
  expect(await act(CALL, 'close', {})).toMatchObject({ done: true })
  const closed = await drawn('call', CALL)
  expect(closed).not.toContain('On the way: ')
  for (const page of [sent, closed, await drawn('desk', DISPATCH)]) expect(page).not.toMatch(/would send|Changed too|Now: /)
})
test('no panel of the dispatch writes the answer of a request on its card, where it would stand after it is no longer so', async () => {
  const at = join(import.meta.dir, '..'), files = [...new Bun.Glob('**/*.svelte').scanSync({ cwd: at })]
  expect(files.length).toBeGreaterThan(4)
  for (const file of files) expect([file, /\.told\b/.test(await Bun.file(join(at, file)).text())]).toEqual([file, false])
})
