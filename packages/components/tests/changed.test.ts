// What a send of a stored record changed, by path (changed.ts): the arrangement as difference() names it, the texts as told.<word>.
import { expect, test } from 'bun:test'
import { apply, changed, rewritten, written } from '../src/index.ts'
import { halden } from './scene-example.ts'

/** The texts a program keeps, each optional: a send may add one and leave out another. */
type Texts = { readonly objectives?: string[]; readonly notes?: Record<string, string>; readonly says?: unknown[] }
const first = written<Texts>(halden, { objectives: ['Keep the plant running'], notes: { author: 'Kari' } })

test('a record sent again unchanged changes nothing, whatever its version', () => {
  expect(changed(first, first)).toEqual({ came: [], gone: [], other: [] })
  expect(changed(first, rewritten(first, {}))).toEqual({ came: [], gone: [], other: [] })
})

test('things, entries of sections and scene words are named as the form names them; texts as told.<word>', () => {
  const arranged = apply(apply(apply(halden, { remove: ['grid'] }), { alter: { 'ambulance-1': { set: { crew: 4 } } } }), { write: { events: { late: { at: 900, do: [] } } } })
  const now = rewritten(first, { arranged: { ...arranged, label: 'Halden, edited' }, texts: { notes: { author: 'Kari', brief: 'A quiet night' }, says: [] } })
  expect(changed(first, now)).toEqual({
    came: ['events.late', 'told.says'],
    gone: ['grid', 'connections.line', 'told.objectives'],
    other: ['ambulance-1', 'label', 'told.notes'],
  })
})
