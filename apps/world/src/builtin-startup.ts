import type { ModuleFeaturedDefinitionCollection } from '@leitbild/contracts'
import { externalScreensFor, type ExternalScreens } from './core/api/external-screens-api.ts'
import type { WorldPlugin } from './core/plugins/protocol.ts'
import { refuseFaults } from './core/scenes/compile.ts'
import { formGiven } from './core/scenes/components.ts'
import type { StoredScene } from './core/scenes/stored.ts'
import { builtinScenes } from './scenes/definitions.ts'
import { builtinFeaturedSceneDefinitionsFor } from './scenes/featured.ts'
import { liveSurfaceItems } from './scenes/live-surfaces.ts'

/**
 * What World starts with (`src/index.ts`): the prepared scenes, as stored,
 * and the featured list and the live screens, which name them. The library's
 * values reach a scene when it begins (core/scenes/registry.ts); each
 * prepared scene is checked once here (faults), so one the installed plugins and
 * their library find a fault in stops World at its start.
 */
export const builtinWorldStartup = (plugins: ReadonlyArray<WorldPlugin>): {
  readonly preparedScenes: ReadonlyArray<StoredScene>
  readonly featuredDefinitions: ModuleFeaturedDefinitionCollection
  readonly externalScreens: ExternalScreens
} => {
  const form = formGiven(plugins)
  for (const scene of builtinScenes) refuseFaults(scene.arranged, form)
  return {
    preparedScenes: builtinScenes,
    featuredDefinitions: builtinFeaturedSceneDefinitionsFor(builtinScenes),
    externalScreens: externalScreensFor(liveSurfaceItems, builtinScenes, form),
  }
}
