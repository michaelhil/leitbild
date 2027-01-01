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
    expect(form(more)).toMatch(/<button[^>]*title="Open it\."[^>]*>Open<\/button>/)
    const asks = form({ ...more, loses: 'Nothing flows over it.' })
    expect(asks).toMatch(/<button type="button"[^>]*>Open …<\/button>/); expect(asks.match(/<button/g)).toHaveLength(1); expect(asks).not.toContain('Nothing flows')
  }
})

test('a field says its unit beside its name, and a share, which has none, between what it may be', async () => {
  const Form = await import('../scenario/ActionForm.svelte') as Drawable
  const beside = (says: object): string | undefined => /<label[^>]*>([^<]*)</.exec(drawn(Form, { action: 'set', spec: { means: 'Set it.', with: { to: { means: 'How far.', sort: 'number', ...says } } }, request: async () => undefined }))?.[1]?.trim()
  expect([{}, { unit: 'MW' }, { unit: 'count' }, { unit: '1' }, { unit: '1', limits: [0.05, 1] }].map(beside)).toEqual(['To', 'To, MW', 'To', 'To', 'To, between 0.05 and 1'])
})

test('a form says the labels and the words of its definition, and sends the data', async () => {
  const Form = await import('../scenario/ActionForm.svelte') as Drawable
  const form = (says: object, more: object = {}, now: object = {}): string => drawn(Form, { action: 'set', spec: { means: 'Set it.', label: 'Set the valve', with: { to: { means: 'How far.', ...says } } }, now, request: async () => undefined, ...more })
  const choices = (text: string): readonly string[] => [...text.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map(([, sent, words]) => `${sent}=${words}`)
  // The visual's own word for it now stands before the label, and the label before the name.
  expect(form({ sort: 'number' })).toMatch(/<button[^>]*>Set the valve<\/button>/)
  expect(form({ sort: 'number' }, { called: 'Shut it now' })).toMatch(/<button[^>]*>Shut it now<\/button>/)
  expect(form({ sort: 'number', label: 'Opening', unit: '%' })).toMatch(/<label[^>]*>Opening, %/)
  expect(choices(form({ sort: 'text', 'one of': ['0', 'auto'], says: ['Shut', 'Automatic'] }))).toEqual(['=', '0=Shut', 'auto=Automatic'])
  expect(choices(form({ sort: 'true or false', says: ['Leave it', 'Act on it'] }))).toEqual(['=', 'yes=Act on it', 'no=Leave it'])
  expect(choices(form({ sort: 'true or false' }))).toEqual(['=', 'yes=yes', 'no=no'])
  // A list has a field for each item, called and worded the same.
  const list = form({ sort: ['text'], label: 'Lamps lit', 'one of': ['a', 'b'], says: ['Head', 'Brake'] }, {}, { to: ['b'] })
  expect(list).toContain('>Lamps lit</legend>'); expect(list).toContain('aria-label="Lamps lit, 1"'); expect(choices(list)).toEqual(['=', 'a=Head', 'b=Brake'])
})

test('a number says at its two ends what each does, inside its label, and its step is that of its definition', async () => {
  const Form = await import('../scenario/ActionForm.svelte') as Drawable
  const form = (says: object): string => drawn(Form, { action: 'steer', spec: { means: 'Steer it.', with: { wheel: { means: 'How far.', sort: 'number', ...says } } }, request: async () => undefined })
  const label = (text: string): string => /<label[^>]*>([\s\S]*?)<\/label>/.exec(text)![1]!.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  expect(label(form({ unit: '1', limits: [-1, 1], says: ['Turn right', 'Turn left'] }))).toBe('Wheel -1: Turn right 1: Turn left')
  // One that is chosen from a list has its words there.
  expect(form({ limits: [0, 1], 'one of': [0, 1], says: ['Off', 'On'] })).not.toContain('0: Off')
  const stepped = form({ limits: [0, 360], step: 5 }), plain = form({ limits: [0, 360] })
  expect(stepped).toMatch(/<form[^>]* novalidate/); expect(stepped).toMatch(/<input[^>]* step="5"/)
  expect(plain).not.toContain('novalidate'); expect(plain).toMatch(/<input[^>]* step="any"/); expect(label(plain)).toBe('Wheel')
})

test('a panel that names no code says its rows, its button and its fields by their labels, and in a row how things stand', async () => {
  const Plain = await import('../scenario/panels/plain.svelte') as Drawable
  const definition = { form: 'definition/1', name: 't/valve', means: 'A valve.', variables: { on: { sort: 'true or false', means: 'm', says: ['Shut', 'Open'] }, flow: { sort: 'number', means: 'm', label: 'Water sent in' } },
    actions: { put: { means: 'Put it.', label: 'Put the valve' } }, visuals: { text: { fits: { put: [{ when: { on: [true] }, as: 'Shut it' }] } } } }
  const text = (on: boolean): string => drawn(Plain, { held: { name: '/v', contains: [], variables: { on } }, definition, visual: { action: 'put', shows: { on: 'on', flow: 'flow', sent: 'flow' } }, follows: { on, flow: 3, sent: 3 }, request: async () => undefined })
  const rows = (of: string): readonly string[] => [...of.matchAll(/<dt[^>]*>([^<]*)<\/dt><dd[^>]*>([^<]*)</g)].map(([, name, words]) => `${name}: ${words}`)
  expect(rows(text(true))).toEqual(['On: yes', 'Water sent in: 3', 'Sent: 3'])
  expect([true, false].map(on => /<button[^>]*>([^<]*)</.exec(text(on))?.[1])).toEqual(['Shut it', 'Put the valve'])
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
