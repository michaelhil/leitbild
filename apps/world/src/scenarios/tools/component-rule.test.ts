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
    settings: [{ id: 'blue', label: 'Blue lights', options: [{ id: 'off', label: 'Off' }, { id: 'siren', label: 'With siren' }] }],
    readings: [{ id: 'mass', label: 'Weight now', unit: 't' }, { id: 'frontLeft', label: 'Front left wheel', unit: 'turn' }],
    controls: [{ signal: 'steer', label: 'Steering wheel', ends: ['Right', 'Left'], from: -1 }],
  }
  const { definitions, notSaid } = definitionsOf({ ...given, machines: new Map([['police-patrol-car', machine]]) }), car = definitions.find(one => one.name === 'emergency/police-patrol-car')!
  expect(car.parameters?.blue).toEqual({ means: 'Blue lights: off, siren (With siren).', sort: 'text', 'one of': ['off', 'siren'] })
  expect(car.variables).toEqual({ 'mass now': { means: 'Weight now', sort: 'number', unit: 't' }, 'front-left': { means: 'Front left wheel, in turn', sort: 'number' } })
  expect(Object.keys(car.actions!['move the levers']!.with!)).toEqual(['steer'])
  expect(notSaid).toContain('unit: police-patrol-car shows "frontLeft" in turn, which is not in the table of units: written in words')
  expect(checkDefinition(car).faults).toBeUndefined()
})
