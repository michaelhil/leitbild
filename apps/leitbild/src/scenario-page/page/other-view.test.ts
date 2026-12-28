// The link in the bar of a session from the view that shows to the other one, drawn as the page draws it.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { type Views, otherView, readAddress, viewAddress } from './address.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

/** The names as the page is given them, and the folder each has among the views of World. */
const page = await Bun.file(join(import.meta.dir, 'index.html')).text(), named = (name: string): string => new RegExp(` ${name}="([^"]+)"`).exec(page)![1]!
const views: Views = { ordinary: named('data-view'), in3d: named('data-view3d') }
const session = '7kq2-m4x9', role = '/van/cab'

test('each of the two views has the link to the other, with the session and the role, and the frame follows it', async () => {
  const { default: OtherView } = await import('./OtherView.svelte') as { default: Parameters<typeof render>[0] }
  for (const [view, to, words] of [[views.ordinary, views.in3d, 'In 3D'], [views.in3d, views.ordinary, 'In the ordinary view']] as const) {
    const [, href = '', said] = /<a href="([^"]+)">([^<]+)<\/a>/.exec(render(OtherView, { props: { session, view, views, role, seenIn: () => undefined } as never }).body.replace(/<!--[\s\S]*?-->/g, ''))!
    expect(said).toBe(words)
    const read = readAddress(href.replaceAll('&amp;', '&'))
    expect(read).toEqual({ session, role, view: to })
    // What OneSession puts into its frame for this address, which is a page that World builds.
    expect(viewAddress(read.view!, read.session!, read.role!)).toBe(`/views/${to}/?session=${session}&role=${role}`)
    expect(await Bun.file(join(import.meta.dir, '../../../../world/src/views', to, 'index.html')).exists()).toBe(true)
  }
})

test('with every role left the link names none; from a view that is neither of the two it leads into 3D', () => {
  expect(otherView(views, { view: views.in3d, session, role: undefined }).address).toBe(`?session=${session}&view=${views.ordinary}`)
  expect(readAddress(otherView(views, { view: 'map', session, role }).address)).toEqual({ session, role, view: views.in3d })
})
