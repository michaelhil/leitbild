import type { ModuleFeaturedDefinitionCollection } from '@leitbild/contracts'
import { externalScreensFor, type ExternalScreens } from './core/api/external-screens-api.ts'
import type { WorldPack } from './core/packs/protocol.ts'
import type { ScenarioDefinition } from './core/scenarios/definition.ts'
import { refuseFaults } from './core/scenes/compile.ts'
import { formGiven } from './core/scenes/components.ts'
import { builtinScenarioDefinitions, builtinScenes } from './scenarios/definitions.ts'
import { builtinFeaturedScenarioDefinitionsFor } from './scenarios/featured.ts'
import { liveSurfaceItems } from './scenarios/live-surfaces.ts'

/**
 * What World starts with (`src/index.ts`): the prepared scenes, read through
 * the form, and the featured list and the live screens, which name them. The
 * library's values reach a scene when it begins (core/simulation-runs/registry.ts);
 * each prepared scene is checked once here (faults), so one the installed
 * Packs and their library find a fault in stops World at its start.
 */
export const builtinWorldStartup = (packs: ReadonlyArray<WorldPack>): {
  readonly scenarioDefinitions: ReadonlyArray<ScenarioDefinition>
  readonly featuredDefinitions: ModuleFeaturedDefinitionCollection
  readonly externalScreens: ExternalScreens
} => {
  const scenarioDefinitions = builtinScenarioDefinitions
  const form = formGiven(packs)
  for (const scene of builtinScenes) refuseFaults(scene.arranged, form)
  return {
    scenarioDefinitions,
    featuredDefinitions: builtinFeaturedScenarioDefinitionsFor(scenarioDefinitions),
    externalScreens: externalScreensFor(liveSurfaceItems, scenarioDefinitions),
  }
}
