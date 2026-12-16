import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { componentPageHref } from '../src/core/external-screens.ts'
import { builtinScenario } from '../src/scenarios/definitions.ts'
import { openCardScreen } from '../src/packs/einsatz/fixtures/card-harness.ts'
import { publishedDefinition } from '../src/packs/einsatz/fixtures/published.ts'
import { openRun } from '../src/packs/einsatz/fixtures/run-harness.ts'

/** The card as the browser gets it: drawn from a Run of a shipped exercise, its Svelte file rendered to HTML. */

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

test('the card of a unit or a site links to the shared component its library type names, and only then', async () => {
  const { default: SelectionCard } = await import('../src/packs/einsatz/ui/SelectionCard.svelte')
  const run = await openRun({ definition: publishedDefinition(builtinScenario('halden-emergency')) })
  const screen = await openCardScreen(run)
  const { units, sites } = screen.situation()
  const linked: string[] = []
  for (const [kind, rows] of [['unit', units], ['site', sites]] as const) for (const row of rows) {
    await screen.row({ kind, id: row.id })
    const { body } = render(SelectionCard, { props: { card: screen.card(), icon: () => undefined, feedback: null } as never })
    expect(body).toContain(row.label)
    const links = [...body.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(([, href, words]) => [href, words])
    expect(links).toEqual(row.describedBy === undefined ? [] : [[componentPageHref(row.describedBy), 'About this component ↗']])
    if (links.length > 0) linked.push(row.typeLabel)
  }
  expect(linked).toContain('Ambulance')
  await run.close()
})
