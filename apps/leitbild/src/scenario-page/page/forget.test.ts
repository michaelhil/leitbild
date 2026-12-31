// "Forget me in this browser": it is asked first, and it is done only when the server says so.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { forgetsMe } from './forget.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

test('the server takes the cookie back first, then all that the browser keeps goes, also where one place may keep nothing', async () => {
  const did: string[] = [], keeps = (name: string) => () => ({ clear: () => { did.push(name) } }), denied = () => { throw new Error('denied') }
  const ask = (ok: boolean) => async (address: string, how: RequestInit) => { did.push(`${how.method} ${address}`); return { ok } }
  expect(await forgetsMe({ out: '/letting-in/out', ask: ask(true), kept: [denied, keeps('one'), keeps('two')] })).toBe(true)
  expect(did.splice(0)).toEqual(['POST /letting-in/out', 'one', 'two'])
  expect(await forgetsMe({ out: '/letting-in/out', ask: ask(false), kept: [keeps('one')] })).toBe(false)
  expect(await forgetsMe({ out: '/letting-in/out', ask: async () => { throw new Error('away') }, kept: [keeps('one')] })).toBe(false)
  expect(did).toEqual(['POST /letting-in/out'])
})
test('the button only asks: nothing is forgotten by one press', async () => {
  const { default: ForgetMe } = await import('./ForgetMe.svelte') as { default: Parameters<typeof render>[0] }
  const { body } = render(ForgetMe, { props: { out: '/letting-in/out' } as never })
  expect(body).toContain('Forget me in this browser …')
  expect(body).not.toContain('>Forget me</button>')
})
