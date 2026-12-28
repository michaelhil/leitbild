import { describe, expect, test } from 'bun:test'
import { COMMON, read, resolve } from '@shared/components'
import { compileLfr } from '../src/engines/lead-plant/laws/definition.ts'
import { plantValues, type PlantValueName } from '../src/engines/lead-plant/laws/plant/values.ts'
import { lfrBuildingOf, lfrInBuildings } from '../src/engines/lead-plant/laws/model.ts'
import { lfrSharedComponents, sharedComponentOf } from '../src/engines/lead-plant/laws/shared-components.ts'
import { referenceSharedComponents } from '../src/plugins/process-plant/shared-components.ts'

// A shared component with a table `[carried.leitbild.lfr-1]` says which parts of LFR-01 it describes, and which of its numbers the plant states too.

// The turbine hall holds parts of the plant and states no number that the plant states too.
const withoutNumber = ['lead-plant-turbine-hall']
const ids = compileLfr('LFR-01').graph.components.map(({ id }) => String(id))

describe('a part of LFR-01 described by a shared component', () => {
  test('each name in a component is a part of the plant, and no part has two components', () => {
    const named = lfrSharedComponents.flatMap(({ plant }) => plant)
    expect(named.length).toBeGreaterThan(0)
    expect(named.filter(id => !ids.includes(id))).toEqual([])
    expect(new Set(named).size).toBe(named.length)
    for (const { component, plant, values } of lfrSharedComponents) expect({ component, parts: plant.length > 0, values: values.length > 0 }).toEqual({ component, parts: true, values: !withoutNumber.includes(component) })
  })

  test('all eight lead pumps lead to the page of the lead pump', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(unit => sharedComponentOf(`LP${unit}`))).toEqual(Array(8).fill('lead-coolant-pump'))
    expect(sharedComponentOf('CORE')).toBe('lead-core-assembly')
  })

  test('vessel, shutdown rods and steam generators lead to their pages, the unit and the loop alike', () => {
    expect(sharedComponentOf('VESSEL')).toBe('lead-pool-vessel')
    expect(sharedComponentOf('RODS')).toBe('lead-shutdown-rods')
    expect([...[1, 2, 3, 4, 5, 6, 7, 8].map(unit => `SG${unit}`), 'SGA', 'SGB', 'SGC', 'SGD'].filter(id => sharedComponentOf(id) !== 'spiral-tube-steam-generator')).toEqual([])
  })

  test('air cooling, top heater, relief tank and oxygen station lead to their pages', () => {
    expect(['RVAC', 'DMP', 'STACK', 'AIR'].map(sharedComponentOf)).toEqual(Array(4).fill('vessel-air-cooling'))
    expect(['TOP', 'RT', 'OX'].map(sharedComponentOf)).toEqual(['live-steam-feedwater-heater', 'lead-relief-system', 'lead-oxygen-station'])
  })

  test('a part that stands in a building opens it under both names, as the drawing and the component have them', () => {
    const named = new Map(compileLfr('LFR-01').graph.components.map(({ id, metadata }) => [String(id), metadata?.presentation?.shortLabel]))
    for (const { component, parts } of lfrInBuildings) {
      expect(Object.keys(parts)).toEqual([...lfrSharedComponents.find(shared => shared.component === component)!.plant])
      expect(Object.entries(parts).filter(([id, name]) => named.get(id) !== name)).toEqual([])
    }
    // Every shared component that is a building stands in the table: none opens under a machine's name alone.
    expect(lfrSharedComponents.map(({ component }) => component).filter(component => /-(?:building|hall)$/u.test(component)).sort()).toEqual(lfrInBuildings.map(({ component }) => component).sort())
    expect(lfrBuildingOf('CORE')).toBeUndefined()
  })

  test('the PWR has no lead pump: a table for this plant puts nothing on that one\'s list', () => {
    expect(referenceSharedComponents.length).toBeGreaterThan(8)
    expect(referenceSharedComponents.map(({ component }) => component)).not.toContain('lead-coolant-pump')
  })

  test('the plant\'s number is the one the component\'s page shows, and it says why where its own is another', () => {
    const library = read([COMMON]), wrong: string[] = []
    for (const { component, values } of lfrSharedComponents) for (const { fact, plant: shown, key, times = 1, less = 0, why } of values) {
      const at = `${component} ${fact}`, own = resolve(library, component, fact), stated = plantValues[key as PlantValueName]?.value
      if (typeof stated !== 'number') { wrong.push(`${at}: the plant states no ${key}`); continue }
      if (Math.abs((stated * times - less) / shown - 1) > 0.0005) wrong.push(`${at}: the page says ${shown}, the plant ${stated * times - less}`)
      if (own.status !== 'value' || typeof own.value !== 'number') wrong.push(`${at}: the component states no such number`)
      else if ((Math.abs(own.value / shown - 1) > 0.0005) !== (why !== undefined)) wrong.push(`${at}: ${own.value} here and ${shown} in the plant, and ${why === undefined ? 'nothing says why' : 'a reason why they differ'}`)
    }
    expect(wrong).toEqual([])
  })
})
