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

test('a call\'s card draws the scene\'s advice, questions and incident types, and nothing of an answer before its time or of a hidden need', async () => {
  const { default: SelectionCard } = await import('../src/plugins/fieldwork/ui/SelectionCard.svelte')
  const written = structuredClone(builtinScene('halden-emergency'))
  const types = written.arranged.types as Record<string, { is: string; set?: Record<string, unknown> }>
  for (const type of Object.values(types)) if (type.is === 'call') type.set = { ...type.set, 'extra-units': true }
  Object.assign(types['building-fire']!.set!, {
    advice: { text: 'Send one engine', after: 0 },
    questions: [{ id: 'inside', text: 'Is anyone inside?', answer: 'Nobody is inside', delay: 0 }, { id: 'smoke', text: 'What do you see?', answer: 'Black smoke', delay: 60 }],
  })
  Object.assign(written.arranged.conditions, { scriptedAdvice: true, needsHidden: true, incidentTypes: [{ id: 'house', label: 'House fire', package: [{ type: 'halden-fire-engine', count: 2 }] }] })
  const scene = await openScene({ scene: written })
  for (let passedS = 0; passedS < 155; passedS += 5) {
    scene.forward(5_000)
    await scene.settle()
  }
  const drawn = async (): Promise<string> => {
    const screen = await openCardScreen(scene)
    await screen.row({ kind: 'call', id: 'guest-harbour-fire' })
    return render(SelectionCard, { props: { card: screen.card(), icon: () => undefined, feedback: null } as never }).body
  }
  const before = await drawn()
  for (const words of ['Send one engine', 'Choose a type', 'House fire', 'Ask: Is anyone inside?', 'Ask: What do you see?']) expect(before).toContain(words)
  for (const words of ['Nobody is inside', 'Black smoke', 'Send proposed units', '1 fire engine', 'covers']) expect(before).not.toContain(words)

  for (const [id, input] of [['type.set', { type: 'house' }], ['ask', { question: 'inside' }], ['ask', { question: 'smoke' }]] as const) {
    expect((await scene.invoke(`world.fieldwork.task.${id}`, { taskId: 'guest-harbour-fire', ...input })).ok).toBe(true)
  }
  const after = await drawn()
  for (const words of ['Proposed: 2 × Fire engine', 'Send proposed units', 'Nobody is inside', 'waiting for the answer']) expect(after).toContain(words)
  for (const words of ['Choose a type', 'Black smoke', 'Ask:']) expect(after).not.toContain(words)
  await scene.close()
})
