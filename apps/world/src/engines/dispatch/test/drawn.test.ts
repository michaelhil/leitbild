// What the panels of the dispatch write on the page, drawn as a server draws them: nothing is pressed here.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { join } from 'node:path'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import { type Definition, definitionOver, type Seen } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { inLabels } from '../../../views/scenario/words.ts'
import { checkedOf, noteOf, noting, takenBack } from '../notes.ts'
import { type Contact, saidByDispatch } from '../seen.ts'
import { people, start } from './tried.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const whole = (name: string): Definition => { const own = people.get(name.replace(/#.*/, '')) as Definition; return own.of === undefined ? own : definitionOver(whole(own.of), own) }
const DISPATCH = '/exercise/dispatch', CALL = '/exercise/calls/tistedal-fall', AMB = '/exercise/ambulance/amb-4'

test('the card of a call and of a unit show what was done by what is so now, and in no sentence that names variables', async () => {
  const { act, look } = await start('halden-emergency', '/instructor')
  const drawn = async (panel: 'call' | 'unit' | 'desk', name: string): Promise<string> => {
    const { default: Panel } = await import(`../panels/${panel}.svelte`) as { default: Parameters<typeof render>[0] }, all = new Map<string, Held>(), definitions = new Map<string, Definition>()
    for (const one of [DISPATCH, CALL, AMB]) { const { contains: _, ...own } = (await look(one)).seen as unknown as Seen; all.set(one, { ...own, name: one, contains: [] }); definitions.set(own.of!, whole(own.of!)) }
    const nothing = (): void => undefined
    return render(Panel, { props: { held: all.get(name), all, definitions, definition: undefined, visual: {}, follows: {}, lines: [], time: 0, date: undefined, broken: undefined, may: () => true, request: async () => ({ done: true }), tries: async () => ({ done: true }), hold: nothing, choose: nothing, isOpened: () => false, opens: nothing } as never }).body
  }
  expect(await drawn('call', CALL)).not.toContain('On the way: ')
  expect(await act(CALL, 'send', { units: [AMB] })).toMatchObject({ done: true })
  const sent = await drawn('call', CALL)
  expect(sent).toContain('On the way: A4')
  const unit = await drawn('unit', AMB)
  expect(unit).toContain('Last order: send')
  expect(unit).toMatch(/there in \d+ (s|min)/); expect(unit).toContain('Check it first')
  const desk = await drawn('desk', DISPATCH)
  expect(desk).toContain('How it went so far'); expect(desk).toMatch(/1 call: 0 reached in time, 1 still waits/)
  expect(await act(CALL, 'close', {})).toMatchObject({ done: true })
  const closed = await drawn('call', CALL)
  expect(closed).not.toContain('On the way: ')
  for (const page of [sent, closed, await drawn('desk', DISPATCH)]) expect(page).not.toMatch(/would send|Changed too|Now: /)
})
test('the list of contacts names the side of each in words beside its colour, and says of one that is not known that its side is not known', async () => {
  const { default: List } = await import('../Contacts.svelte') as { default: Parameters<typeof render>[0] }, said = saidByDispatch({ all: new Map(), definitions: new Map() })
  const contacts: readonly Contact[] = [{ number: 1, label: 'Contact 1', is: 'contact', 'seen at': 0 }, { number: 2, label: 'Contact 2 · Red', is: 'identified', what: 'red tank', side: 'Red', 'side colour': '#dc2626', 'seen at': 595 }]
  const drawn = (all: readonly Contact[]): string => render(List, { props: { contacts: all, said, time: 600 } as never }).body
  expect(drawn(contacts)).toMatch(/Contact 1[\s\S]*side not known[\s\S]*Contact 2[\s\S]*#dc2626[\s\S]*Red/)
  expect(drawn([])).toContain('Nothing found yet')
})
test('a card never says what a request changed; that an order changed nothing it says until the next request', async () => {
  const { act, look } = await start('halden-emergency', '/instructor'), said: string[] = [], worded: string[] = []
  const request = noting(async (component, action, sent) => {
    const { contains: _, ...own } = (await look(component)).seen as unknown as Seen, all = new Map([[component, { ...own, name: component, contains: [] } as Held]])
    const answer = inLabels(await act(component, action, sent), component, action, all, new Map([[own.of!, whole(own.of!)]]))
    worded.push(answer.done ? answer.told ?? '' : 'refused')
    return answer
  }, note => { said.push(note) })
  await request(CALL, 'send', { units: [AMB] }); await request(AMB, 'halt')
  expect(worded.every(told => told.startsWith('Now: '))).toBe(true)
  expect(said).toEqual(['', '', '', ''])
  await request(AMB, 'halt')
  expect(said.at(-1)).toBe('A4 is already stopped.')
  await request(AMB, 'go on')
  expect(said.slice(-2)).toEqual(['', ''])
  // However the page words a change, also one with nothing that a few words say, and one passed on.
  for (const told of ['Now: does “closed” (was “waits”). Changed too: would send.', 'Changed: would send.', 'It would change: would send.', 'Passed on as send. Now: does “closed”.', 'Passed on as send. Changed: would send.']) expect(noteOf({ done: true, told })).toBe('')
  // An order that was only tried says what it comes to, or why it would be refused.
  expect(checkedOf({ done: true, told: 'A4 would be at Tistedal fall in 6 min.' })).toBe('A4 would be at Tistedal fall in 6 min.')
  expect(checkedOf({ done: true, told: 'It would be: does “available”.' })).toBe('It would be done.')
  expect(checkedOf({ done: false, because: 'engine', why: 'The site takes in nothing', instead: 'Name another.' })).toBe('It would be refused: The site takes in nothing. Name another.')
  expect([takenBack(['A4', 'H1']), takenBack([])]).toEqual(['The last order to A4, H1 was taken back.', ''])
})
test('no panel of the dispatch writes the answer of a request as it is: each goes by the notes', async () => {
  const at = join(import.meta.dir, '..'), files = [...new Bun.Glob('**/*.svelte').scanSync({ cwd: at })]
  expect(files.length).toBeGreaterThan(4)
  for (const file of files) expect([file, /\.told\b/.test(await Bun.file(join(at, file)).text())]).toEqual([file, false])
})
