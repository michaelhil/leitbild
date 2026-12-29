// Who drove, as the result of a task says it: from the lines of the drivers' roles, and nothing where those do not tell all of it.
import { expect, test } from 'bun:test'
import { plugin } from 'bun'
import { compile } from 'svelte/compiler'
import { render } from 'svelte/server'
import type { Line } from '@leitbild/scenario'
import { droveIn } from '../driven.ts'

plugin({ name: 'svelte', setup: build => { build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => ({ contents: compile(await Bun.file(path).text(), { filename: path, generate: 'server' }).js.code, loader: 'js' })) } })

const CAB = '/truck/driver'
const line = (n: number, time: number, by: string, action: string, more: Partial<Line> = {}): Line => ({ n, time, component: CAB, by, action, with: {}, answer: { done: true }, ...more })
/** A task of ten minutes that began at 20 and ended at 620; the machine had a driver for so many seconds of it. */
const drove = (lines: readonly Line[], driven = 600) => droveIn(CAB, lines, { ended: 620, spent: 600, driven })

test('those who had the role while the task ran are named once each, in the order they came, whichever way the lines are given', () => {
  const lines = [line(3, 20, 'person ada', 'take'), line(9, 200, 'person ada', 'leave'), line(12, 210, 'ai bo', 'take'), line(20, 300, 'ai bo', 'leave'), line(21, 300, 'person ada', 'take')]
  expect(drove(lines, 590)).toEqual(['person ada', 'ai bo'])
  expect(drove([...lines].reverse(), 590)).toEqual(['person ada', 'ai bo'])
  // one who has it takes it again; one whom the session let go wrote no line, and the next one takes it
  expect(drove([line(3, 20, 'person ada', 'take'), line(5, 90, 'person ada', 'take'), line(8, 400, 'person cy', 'take')], 560)).toEqual(['person ada', 'person cy'])
  // one who was sent out by another: the line of that is by who did it
  expect(drove([line(3, 20, 'person ada', 'take'), line(5, 100, 'person lead', 'leave', { from: '/desk', with: { who: 'person ada' } })], 80)).toEqual(['person ada'])
})

test('who had it only before or after, was refused, only tried, or is undone did not drive, nor who took another role', () => {
  const ada = line(3, 20, 'person ada', 'take')
  for (const other of [
    [line(1, 5, 'person bo', 'take'), line(2, 15, 'person bo', 'leave')], [line(8, 620, 'person ada', 'leave'), line(9, 620, 'person bo', 'take')], [line(1, 20, 'person bo', 'take'), line(2, 20, 'person bo', 'leave')],
    [line(5, 100, 'person bo', 'take', { answer: { done: false, why: 'It is taken.', instead: 'Wait.', because: 'role' } })], [line(5, 100, 'person bo', 'take', { tried: true })], [line(5, 100, 'person bo', 'take', { undone: 7 })],
    [line(5, 100, 'person bo', 'take', { component: '/loader/driver' })], [line(5, 100, 'person bo', 'set')],
  ]) expect(drove([ada, ...other])).toEqual(['person ada'])
})

test('where the lines do not account for the time it had a driver, nobody is named', () => {
  expect(drove([])).toBeUndefined()
  expect(drove([line(30, 400, 'person bo', 'take')])).toBeUndefined()
  // it had none: then none is right
  expect(drove([], 0)).toEqual([])
})

test('the panel names them beside each machine once the task has ended, and has no such column where nothing is known', async () => {
  const { default: Panel } = await import('../panels/stone-task.svelte') as { default: Parameters<typeof render>[0] }
  const machine = (name: string, label: string) => [{ name, contains: [`${name}/stone-work`, `${name}/driver`], parameters: { label }, variables: {} }, { name: `${name}/stone-work`, contains: [] }, { name: `${name}/driver`, contains: [], role: { for: ['person'] } }]
  const task = (does: string) => ({ name: '/task', contains: [], parameters: { label: 'Tipping place', carrier: 'truck', stone: 12, time: 10, within: 12 }, variables: { does, spent: 600, 'ended at': does === 'late' ? 620 : null, work: { '/loader': { moved: 100, stood: 100, nobody: 400 }, '/truck': { moved: 200, stood: 400, nobody: 0 } } } })
  const drawn = (lines: readonly Line[], does = 'late'): string => {
    const held = task(does), all = new Map([held, ...machine('/loader', 'Wheel loader'), ...machine('/truck', 'Truck')].map(each => [each.name, each] as const))
    return render(Panel, { props: { held, all, lines } as never }).body.replace(/<!--[\s\S]*?-->/g, '')
  }
  const known = drawn([line(3, 20, 'person ada', 'take')])
  expect(known).toContain('Driven by</th>'); expect(known).toMatch(/Truck<\/th>.*<td[^>]*>person ada<\/td>/)
  // of the loader's driver no line is held: its cell is empty
  expect(known).toMatch(/Wheel loader<\/th>(<td[^>]*>[^<]+<\/td>){3}<td[^>]*><\/td>/)
  for (const none of [drawn([]), drawn([line(3, 20, 'person ada', 'take')], 'runs')]) expect(none).not.toContain('Driven by')
})
