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

test('an action that says what is lost by it asks before it is requested, with or without a field, and another does not', async () => {
  const Form = await import('../scenario/ActionForm.svelte') as Drawable, form = (spec: object): string => drawn(Form, { action: 'open', spec: { means: 'Open it.', ...spec }, request: async () => undefined })
  const field = { with: { to: { means: 'How far.', sort: 'number' } } }
  for (const more of [{}, field]) {
    expect(form(more)).toMatch(/<button[^>]*title="Open it\."[^>]*>open<\/button>/)
    const asks = form({ ...more, loses: 'Nothing flows over it.' })
    expect(asks).toMatch(/<button type="button"[^>]*>open …<\/button>/); expect(asks.match(/<button/g)).toHaveLength(1); expect(asks).not.toContain('Nothing flows')
  }
})

test('a field says its unit beside its name, and a share, which has none, between what it may be', async () => {
  const Form = await import('../scenario/ActionForm.svelte') as Drawable
  const beside = (says: object): string | undefined => /<label[^>]*>([^<]*)</.exec(drawn(Form, { action: 'set', spec: { means: 'Set it.', with: { to: { means: 'How far.', sort: 'number', ...says } } }, request: async () => undefined }))?.[1]?.trim()
  expect([{}, { unit: 'MW' }, { unit: 'count' }, { unit: '1' }, { unit: '1', limits: [0.05, 1] }].map(beside)).toEqual(['to', 'to, MW', 'to', 'to', 'to, between 0.05 and 1'])
})

test('the speeds are buttons, the one in force is marked, and none goes above the limit of the session', async () => {
  const Speed = await import('../scenario/Speed.svelte') as Drawable
  const buttons = (speed: number | undefined, limit?: number): string[] =>
    [...drawn(Speed, { speed, limit, sets: () => undefined }).matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>([^<]*)<\/button>/g)].map(([, pressed, says]) => (pressed === 'true' ? `[${says}]` : says!))
  expect(buttons(0)).toEqual(['[stands]', '× 1', '× 10', '× 60'])
  expect(buttons(10)).toEqual(['stands', '× 1', '[× 10]', '× 60'])
  // One set elsewhere has its place among them; where it is not told, none is marked.
  expect(buttons(5)).toEqual(['stands', '× 1', '[× 5]', '× 10', '× 60'])
  expect(buttons(undefined)).toEqual(['stands', '× 1', '× 10', '× 60'])
  expect(buttons(1, 10)).toEqual(['stands', '[× 1]', '× 10'])
})
