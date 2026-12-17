import type { ModuleFeaturedDefinitionCollection } from '@leitbild/contracts'
import { externalScreensFor, type ExternalScreens } from './core/api/external-screens-api.ts'
import type { WorldPack } from './core/packs/protocol.ts'
import { refuseFaults } from './core/scenes/compile.ts'
import { formGiven } from './core/scenes/components.ts'
import type { StoredScene } from './core/scenes/stored.ts'
import { builtinScenes } from './scenarios/definitions.ts'
import { builtinFeaturedScenarioDefinitionsFor } from './scenarios/featured.ts'
import { liveSurfaceItems } from './scenarios/live-surfaces.ts'

/**
 * What World starts with (`src/index.ts`): the prepared scenes, as stored,
 * and the featured list and the live screens, which name them. The library's
 * values reach a scene when it begins (core/simulation-runs/registry.ts); each
 * prepared scene is checked once here (faults), so one the installed Packs and
 * their library find a fault in stops World at its start.
 */
export const builtinWorldStartup = (packs: ReadonlyArray<WorldPack>): {
  readonly preparedScenes: ReadonlyArray<StoredScene>
  readonly featuredDefinitions: ModuleFeaturedDefinitionCollection
  readonly externalScreens: ExternalScreens
} => {
  const form = formGiven(packs)
  for (const scene of builtinScenes) refuseFaults(scene.arranged, form)
  return {
    preparedScenes: builtinScenes,
    featuredDefinitions: builtinFeaturedScenarioDefinitionsFor(builtinScenes),
    externalScreens: externalScreensFor(liveSurfaceItems, builtinScenes, form),
  }
}
