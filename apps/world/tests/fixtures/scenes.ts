// The scenes core and plugin tests run, stored and compiled: three of the tests' own (scenes/) and four that World ships,
// named one by one, so a shipped scene whose plugins change fails here instead of dropping out.
import { compileScene } from '../../src/core/scenes/compile.ts'
import { createDirectRoutingAdapter } from '../../src/routing/direct-adapter.ts'
import { builtinScene } from '../../src/scenes/definitions.ts'
import { testScene } from './scene.ts'
import { testPlugins } from './test-plugins.ts'

/** The prepared scenes of a test's registry. */
export const testScenes = [
  ...['test-response', 'test-plant', 'test-grid'].map(testScene),
  ...['halden-offsite-power-restoration', 'halden-normal-operation', 'nordic-frequency-event', 'nordland-corridor-security'].map(builtinScene),
]
/** The same scenes compiled. */
export const scenes = await Promise.all(testScenes.map(scene => compileScene(scene, testPlugins, { routing: createDirectRoutingAdapter() })))
export const responseScene = scenes.find(compiled => compiled.id === 'test-response')!
