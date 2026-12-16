import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scenarioDefinitionSchema, type ScenarioDefinition } from '../core/scenarios/definition.ts'
import { toScenario, toScene } from '../core/scenes/form.ts'
import { pwrShutdownCoolingCampusPhysicalDesignRef as campus, pwrShutdownCoolingUnitPhysicalDesignRef as unit } from '../packs/physical-layout/design.ts'

const scenarioDir = dirname(fileURLToPath(import.meta.url))
/** Each drawing's release, as the library says it: a scene names the drawing, not its release. */
const drawings = { [unit.id]: unit, [campus.id]: campus }

/**
 * A prepared scene as today's compiler reads it: the file is read as a scene (core/scenes/form.ts) and the scene is
 * written back in the compiler's words. What the form does not hold (its DROPPED) is not there.
 */
export const preparedScenario = (raw: unknown): ScenarioDefinition => {
  const { scene, beside } = toScene(scenarioDefinitionSchema.parse(raw))
  return scenarioDefinitionSchema.parse(toScenario(scene, beside, drawings))
}

export const discoverScenarioDefinitions = (directory: string): ReadonlyArray<ScenarioDefinition> => {
  const ids = new Set<string>()
  return readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.scenario.json'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(entry => {
      const source = preparedScenario(JSON.parse(readFileSync(join(directory, entry.name), 'utf8')) as unknown)
      if (ids.has(source.id)) throw new Error(`duplicate bundled Scenario: ${source.id}`)
      ids.add(source.id)
      return source
    })
}

/** The prepared scenes World ships, read through the form. */
export const builtinScenarioDefinitions = discoverScenarioDefinitions(scenarioDir)

/** One prepared scene by its id. */
export const builtinScenario = (id: string): ScenarioDefinition => {
  const found = builtinScenarioDefinitions.find(definition => definition.id === id)
  if (found === undefined) throw new Error(`no prepared scene ${id}`)
  return found
}
