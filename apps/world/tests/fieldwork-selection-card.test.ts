import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { componentPageHref } from '../src/core/external-screens.ts'
import { builtinScene } from '../src/scenes/definitions.ts'
import { openCardScreen } from '../src/plugins/fieldwork/fixtures/card-harness.ts'
import { openScene } from '../src/plugins/fieldwork/fixtures/scene-harness.ts'

/** The card as the browser gets it: drawn from a scene of a shipped exercise, its Svelte file rendered to HTML. */

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

test('the card of a unit or a site links to the shared component its library type names, and only then', async () => {
  const { default: SelectionCard } = await import('../src/plugins/fieldwork/ui/SelectionCard.svelte')
  const scene = await openScene({ scene: builtinScene('halden-emergency') })
  const { units, sites } = (await openCardScreen(scene)).situation()
  const linked: string[] = []
  for (const [kind, rows] of [['unit', units], ['site', sites]] as const) for (const row of rows) {
    // A screen of its own: with a unit chosen, a site is where to send it, not what the card shows.
    const screen = await openCardScreen(scene)
    await screen.row({ kind, id: row.id })
    expect(screen.card()?.id).toBe(row.id)
    const { body } = render(SelectionCard, { props: { card: screen.card(), icon: () => undefined, feedback: null } as never })
    expect(body).toContain(row.label)
    const links = [...body.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(([, href, words]) => [href, words])
    expect(links).toEqual(row.describedBy === undefined ? [] : [[componentPageHref(row.describedBy), 'About this component ↗']])
    if (links.length > 0) linked.push(row.typeLabel)
  }
  expect(linked).toContain('Ambulance')
  await scene.close()
})
