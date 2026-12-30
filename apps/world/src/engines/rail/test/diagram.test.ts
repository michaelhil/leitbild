// The diagram of a line is open for everybody who sees the line, with no role of its own, and shows what the dispatcher's desk shows.
import { expect, test } from 'bun:test'
import { type Definition, type Named, type Seen, type Use, definitionOver } from '@leitbild/scenario'
import type { Held, Watch } from '@leitbild/view'
import desk from '../../../scenarios/shared/definitions/people/desk.json' with { type: 'json' }
import prepared from '../../../scenarios/two-trains-one-track.json' with { type: 'json' }
import { placeOf } from '../../../views/scenario/large.ts'
import { restsOn, standing } from '../../../views/scenario/shown.ts'
import { lateInWords, lineSeen, sectionIn, useInWords, withEndsFor } from '../line-seen.ts'
import { definitions, scenario, signal, start, written } from './definitions.ts'

const open = { ...scenario, contains: { ...scenario.contains, diagram: prepared.contains.diagram } } as unknown as Definition & { contains: Named<Use> }
const own = new Map([desk as unknown as Definition, ...written].map(one => [one.name, one]))
const whole = (name: string): Definition => { const one = own.get(name.replace(/#\d+$/, ''))!; return one.of === undefined ? one : definitionOver(whole(one.of), one) }

type Look = Awaited<ReturnType<typeof start>>['look']
/** What a role sees under these components, as the page holds it. */
const seenFrom = async (look: Look, role: string, by: string, names: readonly string[]) => {
  const all = new Map<string, Held>(), known = new Map<string, Definition>()
  const collect = async (name: string): Promise<void> => {
    const answer = await look(name, role, by) as unknown as { readonly seen?: Seen }
    if (answer.seen === undefined) return
    const { contains = {}, ...its } = answer.seen, inner = Object.keys(contains).map(one => `${name}/${one}`)
    all.set(name, { ...its, name, contains: inner } as Held)
    if (its.of !== undefined) known.set(its.of, whole(its.of))
    for (const one of inner) await collect(one)
  }
  for (const name of names) await collect(name)
  return { all, known, watches: [{ from: role, components: all }] as unknown as readonly Watch[] }
}

test('at the desk of who starts, the diagram stands at once and under the map; a driver, who does not see the line, has none', async () => {
  const { session, look, pass } = await start(definitions([open])), names = ['/desk', '/line', '/diagram', '/train-8101']
  await pass(5)
  const { all, known, watches } = await seenFrom(look, '/desk', 'person one', names), panels = standing(all, known, watches), [panel] = panels
  expect(panels.map(({ held }) => held.name)).toEqual(['/diagram'])
  expect([placeOf(panel!.visual, 1600), placeOf(panel!.visual, 390)]).toEqual(['across', 'across'])
  // The page says over it since when the line stands, where it does.
  expect(restsOn(panel!, all, known)).toEqual(['/diagram', '/line'])
  await session.request('person two', { component: '/train-8101/cab', action: 'take' })
  const cab = await seenFrom(look, '/train-8101/cab', 'person two', names)
  expect(standing(cab.all, cab.known, cab.watches).map(({ held }) => held.name)).not.toContain('/diagram')
  expect(lineSeen('/line', cab.all)).toBeUndefined()
}, 30_000)

test('it tells the trains, the sections and the routes as they are, and the same as at the dispatcher\'s desk', async () => {
  const { session, look, pass, does } = await start(definitions([open])), ada = ['ai ada', '/line/dispatcher'] as const
  await session.request('ai ada', { component: '/line/dispatcher', action: 'take' })
  expect(await does(...ada)(signal('skjeberg-s1'), 'set route', { to: signal('ingedal-a') })).toMatchObject({ done: true })
  await pass(20, ada)
  const seen = lineSeen('/line', (await seenFrom(look, '/desk', 'person one', ['/line'])).all)!, at = lineSeen('/line', (await seenFrom(look, '/line/dispatcher', 'ai ada', ['/line'])).all)!
  expect(seen).toEqual(at)
  expect(seen.trains.map(({ label }) => label).sort()).toEqual(['8101', '8103', '8104'])
  expect(seen.routes.map(({ from, to }) => `${from} ${to}`)).toEqual(['skjeberg-s1 ingedal-a'])
  const its = seen.trains.find(({ label }) => label === '8101')!
  expect(sectionIn(seen, its.section!)).not.toBe(its.section)
  expect(useInWords(seen.sections[its.section!]!)).toContain('8101')
}, 30_000)

test('where a route ends at the end of a track, that end is drawn as a signal while the route is chosen: every end a route leads to can be pressed', async () => {
  const { look } = await start(definitions([open])), seen = lineSeen('/line', (await seenFrom(look, '/desk', 'person one', ['/line'])).all)!
  const canBePressed = ({ layout }: typeof seen) => new Set(layout.signals.filter(({ kind }) => kind !== 'end').map(({ id }) => id))
  expect(canBePressed(seen).has('halden-s2')).toBe(false)
  const now = withEndsFor(seen, 'halden-a')
  expect(now.view.signals['halden-s2']).toBe('stop'); expect(canBePressed(now).has('sarpsborg-n1')).toBe(false)
  for (const begin of canBePressed(seen)) for (const { to } of seen.layout.routes.filter(({ from }) => from === begin)) expect([begin, to, canBePressed(withEndsFor(seen, begin)).has(to)]).toEqual([begin, to, true])
}, 30_000)

test('how late a train is, in words', () => {
  expect([[600, 600], [780, 600], [480, 600], [600, null]].map(([expected, due]) => lateInWords({ station: 'Berg', expected: expected!, due: due ?? null }))).toEqual(['on time', '3 min late', '2 min early', undefined])
})
