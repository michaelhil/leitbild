// What a panel of the grid is given, from what a role sees in a session in memory.
import { type Definition, type Seen, definitionOver } from '@leitbild/scenario'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import type { PanelGiven } from '../../../views/panel.ts'
import type { onDisk, start } from './start.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })
export type Held = PanelGiven['held']
type Look = Awaited<ReturnType<typeof start>>['look']
type Definitions = Awaited<ReturnType<typeof onDisk>>['definitions']

/** The grid and all in it, each group looked at by itself. */
export const gridSeen = async (look: Look, grid: string): Promise<ReadonlyMap<string, Held>> => {
  const all = new Map<string, Held>()
  const lay = (name: string, { contains = {}, ...own }: Seen): void => {
    all.set(name, { ...own, name, contains: Object.keys(contains).map(one => `${name}/${one}`) } as Held)
    for (const [one, its] of Object.entries(contains)) lay(`${name}/${one}`, its as Seen)
  }
  const seen = (await look(grid)).seen as unknown as Seen
  lay(grid, seen)
  for (const one of Object.keys(seen.contains ?? {})) lay(`${grid}/${one}`, (await look(`${grid}/${one}`)).seen as unknown as Seen)
  return all
}
const whole = async (definitions: Definitions, name: string): Promise<Definition> => { const own = (await definitions.read(name))!; return own.of === undefined ? own : definitionOver(await whole(definitions, own.of), own) }
/** What the panel is given; `request` and `may` as a test says. */
export const given = async (from: Definitions, all: ReadonlyMap<string, Held>, grid: string, more: Partial<PanelGiven> = {}): Promise<PanelGiven> => {
  const held = all.get(grid)!, definitions = new Map(await Promise.all([...new Set([...all.values()].flatMap(({ of }) => of ?? []))].map(async of => [of, await whole(from, of)] as const))), definition = definitions.get(held.of!)!
  return {
    all, definitions, lines: [], time: 0, date: '2026-01-12T07:00:00.000Z', broken: undefined, may: () => true, request: async () => ({ done: true }), ask: async () => ({ done: true }),
    hold: () => ({ change: () => undefined, close: () => undefined }), choose: () => undefined, isOpened: () => false, opens: () => undefined,
    held, definition, visual: definition.visuals!.panel!, follows: {}, ...more,
  }
}
/** What one of the grid's drawings shows, as the words in it. */
export const wordsOf = async (file: string, props: object): Promise<string> => {
  const { default: Drawn } = await import(`../${file}.svelte`) as { default: Parameters<typeof render>[0] }
  return render(Drawn, { props: props as never }).body.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ ([.,:])/g, '$1').trim()
}
