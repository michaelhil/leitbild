import { describe, expect, test } from 'bun:test'
import { ld01UnitArtifactEnv, resolveLd01UnitArtifact } from '../src/plugins/process-plant/engine/artifact.ts'
import { nativeUnitComponentRegistry } from '../src/plugins/process-plant/graph/native-unit-component-definitions.ts'
import { compileProcessPlant, compileResolvedProcessPlant, processPlantKindsOf, type CompiledProcessPlant } from '../src/plugins/process-plant/plant-compiler.ts'
import { processPlantLd01KernelAutomationRef, processPlantLd01ModelRef, processPlantLd01SettledOperatingPointRef, processPlantPwrReferenceModelRef } from '../src/plugins/process-plant/plant-definitions.ts'

// A Plant is made of the component kinds its own Model names. What compiling adds to a native unit's graph is only that a
// reading is read, an order can be given and a list that is not there is empty: never a number, a limit or a word of another Plant.

const ADDED = {
  parameters: ['setpoints = []', 'keyValues = []'],
  readings: ['writable = false', 'publish = "telemetry"'],
  commands: ['kind = "control"', 'discipline = "control"', 'quantity = "boolean"', 'unit = "boolean"', 'writable = true', 'publish = "telemetry"'],
  setpoints: ['kind = "control"', 'writable = true', 'publish = "telemetry"', 'actuation = "command"'],
} as const
type Made = keyof typeof ADDED
type Declared = Readonly<Record<string, unknown>> & { readonly path: string }

/** Everything the compiled components have and their graph does not say, each as `place: word = value`. */
const addedTo = (plant: CompiledProcessPlant, source: ReadonlyArray<any>): ReadonlyArray<string> => plant.graph.components.flatMap(component => {
  const own = source.find(candidate => candidate.id === component.id)
  const found: string[] = []
  const compare = (place: string, said: Readonly<Record<string, unknown>>, has: Readonly<Record<string, unknown>>) => {
    for (const [word, value] of Object.entries(has)) if (value !== undefined && !Bun.deepEquals(value, said[word])) found.push(`${place}: ${word} = ${JSON.stringify(value)}`)
  }
  if (component.label !== own.label) found.push(`label = ${component.label}`)
  compare('parameters', own.parameters, component.parameters as Readonly<Record<string, unknown>>)
  for (const { path, ...variable } of component.variables) {
    const local = String(path).slice(String(component.id).length + 1)
    const place = (['readings', 'commands', 'setpoints'] as const).find(list => own.parameters[list]?.some((entry: Declared) => entry.path === local))
    if (place === undefined) { found.push(`${path} is in no list of its graph`); continue }
    const changed = own.variables?.find((entry: Declared) => entry.path === local)
    compare(place, { ...own.parameters[place].find((entry: Declared) => entry.path === local), ...changed }, variable)
  }
  return found
})
const allowed = new Set((Object.keys(ADDED) as Made[]).flatMap(place => ADDED[place].map(entry => `${place}: ${entry}`)))
const strange = (plant: CompiledProcessPlant, source: ReadonlyArray<unknown>) => [...new Set(addedTo(plant, source))].filter(entry => !allowed.has(entry))

const protection = {
  id: 'PROTECTION', kind: 'nativeProtectionSystem', label: 'Reactor protection',
  parameters: {
    readings: [{ path: 'pressure', label: 'Pressurizer pressure', kind: 'state', discipline: 'thermal', quantity: 'pressure', unit: 'MPa' }],
    commands: [{ path: 'manualReactorTrip', label: 'Manual reactor trip', actuation: 'command' }],
  },
}
const compiled = (components: ReadonlyArray<unknown>) => compileResolvedProcessPlant({
  id: 'own-kinds', modelRef: processPlantLd01ModelRef, operatingPointRef: 'test.point', automationRef: 'test.rules',
  componentRegistry: processPlantKindsOf(processPlantLd01ModelRef),
  graph: { schemaVersion: 1, id: 'own.kinds', title: 'A native unit', timestep: { fixedStepMs: 100 }, components, connections: [], publishedVariables: [] } as never,
  automationForGraph: () => ({}) as never,
})

describe('the component kinds of a Plant', () => {
  test('a native unit is made of its own kinds and of no other Plant\'s', () => {
    expect(processPlantKindsOf(processPlantLd01ModelRef)).toBe(nativeUnitComponentRegistry)
    expect([...processPlantKindsOf(processPlantPwrReferenceModelRef).keys()].length).toBeGreaterThan(nativeUnitComponentRegistry.size)
    expect(strange(compiled([protection]), [protection])).toEqual([])
    expect(() => compiled([protection, { id: 'essential', kind: 'electricalLoad', label: 'Essential support', parameters: { nominalLoadMw: 0.4, essential: true } }]))
      .toThrow('unknown process plant component kind: electricalLoad')
  })
})

// With a program folder named (LD01_UNIT_ARTIFACT), the same of the whole unit; it reads the folder's graph and starts nothing.
describe.skipIf(process.env[ld01UnitArtifactEnv] === undefined)('the unit of the program folder', () => {
  test('has nothing in its compiled Plant that its graph does not say', () => {
    const resolution = resolveLd01UnitArtifact()
    if (!resolution.ok) throw new Error(resolution.reason)
    const plant = compileProcessPlant({ id: 'LD01', model: { ref: processPlantLd01ModelRef, parameters: {} }, operatingPoint: { ref: processPlantLd01SettledOperatingPointRef }, automation: { ref: processPlantLd01KernelAutomationRef } })
    expect(strange(plant, resolution.artifact.graph.components)).toEqual([])
  })
})
