// What waits for an answer is told to whoever may give it, and its panel stands above all others.
import { expect, test } from 'bun:test'
import type { Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { asksOf } from '../scenario/asks.ts'
import { orderOf } from '../scenario/order.ts'
import type { Panel } from '../scenario/shown.ts'

const panel = (name: string, visual: object, variables: object = {}): Panel => {
  const definition: Definition = { form: 'definition/1', name: `t${name}`, means: 'For a test.', visuals: { panel: visual as never } }
  return { held: { name, of: definition.name, contains: [], variables } as unknown as Held, definition, visual: visual as never }
}
const list = [{ is: 'waits', 'lapses at': 100 }, { is: 'waits', 'lapses at': 50 }, { is: 'done', 'lapses at': 100 }]
const cards = panel('/cards', { code: 'proposals', action: 'yes', opens: 'by itself', shows: { cards: 'cards', asks: 'cards' } }, { cards: { list } })
const guide = panel('/guide', { code: 'guide', shows: { points: 'show' } }), other = panel('/other', { code: 'other', opens: 'by itself' })

test('only what still waits is counted, and only for whoever may answer it', () => {
  const asked: string[] = [], count = (may: boolean, time: number) => asksOf([other, guide, cards], (component, action) => { asked.push(`${component} ${action}`); return may }, time)
  expect([count(true, 40), count(true, 50), count(true, 100), count(false, 40)]).toEqual([2, 1, 0, 0])
  expect(new Set(asked)).toEqual(new Set(['/cards yes']))
})
test('the panel that asks stands above the guide, and in no other place', () => {
  const { asks, leads, roles, latest, rest, folded } = orderOf([other, guide, cards], new Set(['/desk']), ['/cards'], new Map(), new Map())
  expect([asks, leads, roles, latest, rest, folded]).toEqual([[cards], [guide], [], [], [other], []])
})
