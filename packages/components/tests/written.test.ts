// The one stored record of a scene: { arranged, told }, its version counted up at each change, the program's texts in told,
// and the scene's name only in arranged.id.
import { expect, test } from 'bun:test'
import { apply, rewritten, written, writtenFaults, type Written } from '../src/index.ts'
import { app, halden } from './scene-example.ts'

type Texts = { readonly objectives?: readonly string[]; readonly design?: { readonly why: string } }

test('a new record is version 0, and each change counts it up', () => {
  const first: Written<Texts> = written(halden, { objectives: ['Keep the plant running'] })
  expect(first).toEqual({ arranged: halden, told: { objectives: ['Keep the plant running'], version: 0 } })
  const moved = rewritten(first, { arranged: apply(halden, { alter: { grid: { label: 'The grid' } } }) })
  expect(moved.told).toEqual({ objectives: ['Keep the plant running'], version: 1 })
  expect(moved.arranged.parts.grid!.label).toBe('The grid')
  // The texts change on their own too, and that is a change of the record.
  const told = rewritten(moved, { texts: { design: { why: 'two rooms' } } })
  expect(told).toEqual({ arranged: moved.arranged, told: { design: { why: 'two rooms' }, version: 2 } })
  // A version in the texts is not the program's to set.
  expect(rewritten(told, { texts: { version: 99 } as unknown as Texts }).told.version).toBe(3)
})

test('what is stored is held to the form: its shape, its version, and the arrangement', () => {
  const codes = (raw: unknown) => writtenFaults(raw, app).map(f => f.code + ' ' + f.where)
  expect(codes(written(halden, {}))).toEqual([])
  expect(codes(rewritten(written(halden, { design: { why: 'x' } }), {}))).toEqual([])
  expect(codes([])).toEqual(['bad-shape record'])
  expect(codes({ scene: halden, beside: {} })).toEqual(['unknown-key record', 'bad-shape told', 'bad-shape arranged'])
  for (const version of [-1, 1.5, '3', undefined]) expect(codes({ arranged: halden, told: { version } })).toEqual(['bad-version told.version'])
  // The scene's name is arranged.id and nowhere else: a copy in told is refused, by the type and in what is stored.
  // @ts-expect-error a program keeps no copy of the scene's name
  expect(codes(written(halden, { scene: 'halden' }))).toEqual(['copied-name told.scene'])
  // The arrangement's own faults, as the form gives them.
  expect(codes({ arranged: { ...halden, parts: { ...halden.parts, x: { is: 'flying-carpet' } } }, told: { version: 4 } })).toEqual(['no-such-component parts.x'])
})

test('the notes on a scene are an open table of texts: any other value is a fault at its word', () => {
  const codes = (notes: unknown) => writtenFaults({ arranged: halden, told: { version: 0, notes } }, app).map(f => f.text)
  expect(codes({ author: 'Kari', brief: 'A quiet night', checks: 'Every call reached within 8 min', anything: '' })).toEqual([])
  expect(codes({ author: 'Kari', checks: ['one', 'two'], due: 3 })).toEqual(['told.notes.checks: is a text', 'told.notes.due: is a text'])
  expect(codes('Kari')).toEqual(['told.notes: is a table of texts, each by its word'])
})
