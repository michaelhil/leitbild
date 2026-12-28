// Buttons of the page of a session, drawn as the page draws them.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })
type Drawable = { readonly default: Parameters<typeof render>[0] }
const drawn = ({ default: it }: Drawable, props: object): string => render(it, { props: props as never }).body.replace(/<!--[\s\S]*?-->/g, '')

test('a button that asks before it does says so with dots, and has not asked yet', async () => {
  const text = drawn(await import('../scenario/Confirm.svelte') as Drawable, { label: 'End this session', loses: 'Its lines are gone.', does: () => undefined })
  expect(text).toMatch(/^<button type="button"[^>]*>End this session …<\/button>$/)
})
