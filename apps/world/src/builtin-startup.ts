import type { ModuleFeaturedDefinitionCollection } from '@leitbild/contracts'
import type { WorldPlugin } from './core/plugins/protocol.ts'
import { refuseFaults } from './core/scenes/compile.ts'
import { formGiven } from './core/scenes/components.ts'
import type { StoredScene } from './core/scenes/stored.ts'
import { builtinScenes } from './scenes/definitions.ts'
import { builtinFeaturedSceneDefinitionsFor } from './scenes/featured.ts'
import { liveSurfaceItems } from './scenes/live-surfaces.ts'
import { assertLiveSurfacesBundled } from './scenes/live-surfaces-catalogue.ts'

/**
 * What World starts with (`src/index.ts`): the prepared scenes, as stored,
 * and the featured list, which names them; the views screens may show of them are checked against them. The library's
 * values reach a scene when it begins (core/scenes/registry.ts); each
 * prepared scene is checked once here (faults), so one the installed plugins and
 * their library find a fault in stops World at its start.
 */
export const builtinWorldStartup = (plugins: ReadonlyArray<WorldPlugin>): {
  readonly preparedScenes: ReadonlyArray<StoredScene>
  readonly featuredDefinitions: ModuleFeaturedDefinitionCollection
} => {
  const form = formGiven(plugins)
  for (const scene of builtinScenes) refuseFaults(scene.arranged, form)
  assertLiveSurfacesBundled(liveSurfaceItems, builtinScenes, form)
  return {
    preparedScenes: builtinScenes,
    featuredDefinitions: builtinFeaturedSceneDefinitionsFor(builtinScenes),
  }
}
