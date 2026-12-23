import { describe, expect, test } from 'bun:test'
import { COMMON, read, resolve } from '@shared/components'
import { compileProcessPlant, createPwrReferencePlantDefinition } from '../src/plugins/process-plant/index.ts'
import { kindDefaultsOf } from '../src/plugins/process-plant/runtime/kind-defaults.ts'
import { referenceSharedComponents, sharedComponentOf } from '../src/plugins/process-plant/shared-components.ts'
import { statedIdMatches } from '../src/plugins/process-plant/specs/reference-setpoints.ts'
import { valuesAt } from '../src/plugins/process-plant/stated-values.ts'
import { plantDeclaration } from '../src/plugins/process-plant/observation/declarations.ts'
import { componentPageHref } from '../src/core/external-screens.ts'

// A shared component says which parts of the reference PWR it describes, and which of its numbers the plant states too.

const compiled = compileProcessPlant(createPwrReferencePlantDefinition({ id: 'shared', loopCount: 4 }))
const parts = compiled.sourceGraph.components.map(component => ({ id: String(component.id), kind: component.kind }))

describe('a Plant component described by a shared one', () => {
  test('each name in a component reaches parts of the plant, and no part has two components', () => {
    expect(referenceSharedComponents.length).toBeGreaterThan(8)
    for (const { component, plant } of referenceSharedComponents) for (const pattern of plant) expect({ component, pattern, parts: parts.filter(({ id }) => statedIdMatches(pattern, id)).length }).not.toEqual({ component, pattern, parts: 0 })
    for (const { id } of parts) expect({ id, described: referenceSharedComponents.filter(({ plant }) => plant.some(pattern => statedIdMatches(pattern, id))).length <= 1 }).toEqual({ id, described: true })
  })

  test('the plant\'s declaration names the component of each part, which leads to its page', () => {
    const { elements } = plantDeclaration('shared' as never, compiled, null), of = new Map(elements.map(element => [element.id, element.component]))
    expect(['rcpA', 'rcpD', 'serviceWaterPumpB', 'serviceWaterPumpBreakerB', 'dieselGeneratorA', 'condenser'].map(id => of.get(id))).toEqual(['reactor-coolant-pump', 'reactor-coolant-pump', 'service-water-pump', 'switchgear-cubicle', 'emergency-diesel-generator', undefined])
    expect(sharedComponentOf('another-model', 'rcpA')).toBeUndefined()
    expect(componentPageHref('reactor-coolant-pump')).toBe('https://synergon.mightwork.ai/components/#reactor-coolant-pump')
  })

  test('the plant\'s number is the one the component\'s page shows, and it says why where its own is another', () => {
    const library = read([COMMON]), wrong: string[] = []
    for (const { component, plant, values } of referenceSharedComponents) for (const { fact, plant: shown, key, times = 1, less = 0, why } of values) {
      const at = `${component} ${fact}`, own = resolve(library, component, fact)
      // the parts that state it: a component may be two of the plant's parts, a vessel and its core, and each states its own numbers
      const inForce = parts.filter(({ id }) => plant.some(pattern => statedIdMatches(pattern, id)))
        .map(({ id, kind }) => valuesAt(compiled, { owner: 'component', id, key })[0]?.value ?? kindDefaultsOf(kind).get(key)?.value).filter(value => value !== undefined)
      if (inForce.length === 0 && parts.some(({ id }) => plant.some(pattern => statedIdMatches(pattern, id)))) wrong.push(`${at}: the plant states no ${key}`)
      for (const value of inForce) if (typeof value !== 'number' || Math.abs((value * times - less) / shown - 1) > 0.005) wrong.push(`${at}: the page says ${shown}, the plant ${typeof value === 'number' ? value * times - less : `states no ${key}`}`)
      if (own.status !== 'value' || typeof own.value !== 'number') wrong.push(`${at}: the component states no such number`)
      else if ((Math.abs(own.value / shown - 1) > 0.03) !== (why !== undefined)) wrong.push(`${at}: ${own.value} here and ${shown} in the plant, and ${why === undefined ? 'nothing says why' : 'a reason why they differ'}`)
    }
    expect(wrong).toEqual([])
  })
})
