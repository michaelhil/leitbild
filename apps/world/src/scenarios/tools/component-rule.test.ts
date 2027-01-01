import { expect, test } from 'bun:test'
import { checkDefinition } from '@leitbild/scenario'
import { COMMON, read } from '@shared/components'
import { type Machine, definitionsOf } from './component-rule.ts'
import { unitFaults } from './units.ts'
import { described } from './write-components.ts'

const library = read([COMMON]), given = { library, described: await described(library.comps.keys()) }

test('every shared component comes out as a definition with no fault, with a meaning and units of the table', () => {
  const { definitions, notSaid } = definitionsOf(given)
  expect(notSaid.filter(one => /^(name|contains)/.test(one))).toEqual([])
  expect(definitions.filter(one => library.comps.has(one.name.split('/').slice(1).join('/')))).toHaveLength(library.comps.size)
  expect(definitions.flatMap(one => [...checkDefinition(one).faults ?? [], ...unitFaults(library.words.units, one)].map(fault => ({ of: one.name, ...fault })))).toEqual([])
  const names = new Set(definitions.map(one => one.name))
  expect(definitions.flatMap(one => [one.of, ...Object.values(one.contains ?? {}).map(use => use?.of)]).filter(of => of !== undefined && !names.has(of))).toEqual([])
})

test('a definition of another says only what differs', () => {
  const { definitions } = definitionsOf(given), right = definitions.find(one => one.name === 'harbour/ferry-berth-right')!
  expect(right.of).toBe('harbour/ferry-berth')
  expect(right.properties?.length).toBeUndefined()
})

test('what a machine shows, what is set on it and its levers are written, each name once', () => {
  const machine: Machine = {
    settings: [{ id: 'blue', label: 'Blue lights', options: [{ id: 'off', label: 'Off' }, { id: 'siren', label: 'With siren' }] }, { id: 'tip', label: 'Tip', glyph: 'pose-tip', options: [{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }] }],
    readings: [{ id: 'mass', label: 'Weight now', unit: 't' }, { id: 'frontLeft', label: 'Front left wheel', unit: 'turn' }],
    controls: [{ signal: 'steer', label: 'Steering wheel', ends: ['Right', 'Left'], from: -1, lever: 'turn', glyphs: ['steer-right', 'steer-left'] }, { signal: 'horn', label: 'Horn', ends: ['Off', 'On'], from: 0 }],
  }
  const { definitions, notSaid } = definitionsOf({ ...given, machines: new Map([['police-patrol-car', machine]]) }), car = definitions.find(one => one.name === 'emergency/police-patrol-car')!
  expect(car.parameters?.blue).toEqual({ label: 'Blue lights', means: 'What it is set to.', sort: 'text', 'one of': ['off', 'siren'], says: ['Off', 'With siren'] })
  // What only says the name or the options again is not written.
  expect(car.parameters?.tip).toEqual({ means: 'What it is set to.', sort: 'text', 'one of': ['on', 'off'] })
  expect(car.variables).toEqual({ 'mass now': { means: 'Weight now', sort: 'number', unit: 't' }, 'front-left': { means: 'Front left wheel, in turn', sort: 'number' } })
  const held = { means: 'How far it is held towards one of its ends.', sort: 'number', 'springs to': 0 } as const
  expect(car.actions!['move the levers']!.with).toEqual({ steer: { label: 'Steering wheel', ...held, limits: [-1, 1], says: ['Right', 'Left'], lever: 'turn' }, horn: { ...held, limits: [0, 1], says: ['Off', 'On'] } })
  expect(car.visuals).toEqual({ help: { icons: { tip: 'pose-tip', steer: ['steer-right', 'steer-left'] } } })
  expect(notSaid).toContain('unit: police-patrol-car shows "frontLeft" in turn, which is not in the table of units: written in words')
  expect(checkDefinition(car).faults).toBeUndefined()
})
