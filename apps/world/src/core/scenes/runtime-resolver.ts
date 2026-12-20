import type { CompiledScene,OperationalObject } from '../model/index.ts'
import type { WorldPlugin } from '../plugins/protocol.ts'
import { formGiven } from '../scenes/components.ts'
import type { FormGiven } from '../scenes/form.ts'

export interface ResolvedPluginRuntime {
  readonly pluginId: string
  readonly runtimeId: string
  readonly runtimeConfig: unknown
}

export interface ResolvedSceneRuntime {
  readonly preparedId: string
  readonly plugins: ReadonlyArray<WorldPlugin>
  readonly runtimes: ReadonlyArray<ResolvedPluginRuntime>
  readonly initialObjects: ReadonlyArray<OperationalObject>
  readonly runtimeConfigByRuntimeId: Record<string, unknown>
  readonly scene: CompiledScene
}

export interface SceneRuntimeResolver {
  readonly resolve: (scene: CompiledScene) => ResolvedSceneRuntime
  /** What a scene's form is read with: the component library of the folders the plugins bring, and the plugins as the
   *  plugins that play its roles (core/scenes/form.ts). */
  readonly form: FormGiven
}

export const createSceneRuntimeResolver = (config: {
  readonly plugins: ReadonlyArray<WorldPlugin>
}): SceneRuntimeResolver => {
  const plugins = new Map<string, WorldPlugin>()

  for (const plugin of config.plugins) {
    if (plugins.has(plugin.descriptor.id)) throw new Error(`duplicate plugin id: ${plugin.descriptor.id}`)
    plugins.set(plugin.descriptor.id, plugin)
  }
  const form = formGiven(config.plugins)

  const validateScene = (scene: CompiledScene): void => {
    if (scene.plugins.length === 0) throw new Error(`scene ${scene.id} must declare at least one plugin`)
    const objectIds = new Set<string>(scene.initialObjects.map(object => object.id))
    if (objectIds.size !== scene.initialObjects.length) throw new Error(`scene ${scene.id} has duplicate initial object ids`)
    for (const pluginId of scene.plugins) {
      const plugin = plugins.get(pluginId)
      if (!plugin) throw new Error(`scene ${scene.id} references unknown plugin: ${pluginId}`)
      const runtimeId = scene.pluginRuntimes[pluginId] ?? plugin.runtime?.defaultRuntimeId
      if (!runtimeId) continue
      const runtimes = plugin.runtime?.runtimes ?? []
      if (!runtimes.some(runtime => runtime.id === runtimeId)) {
        throw new Error(`scene ${scene.id} runtime ${runtimeId} is not registered by plugin ${pluginId}`)
      }
    }
    for (const pluginId of Object.keys(scene.pluginRuntimes)) {
      if (!scene.plugins.includes(pluginId)) throw new Error(`scene ${scene.id} selects a runtime for inactive plugin: ${pluginId}`)
    }
    for (const pluginId of Object.keys(scene.pluginConfigs)) {
      if (!scene.plugins.includes(pluginId)) throw new Error(`scene ${scene.id} configures inactive plugin: ${pluginId}`)
    }
    for (const selection of scene.recording) {
      if (!scene.plugins.includes(selection.pluginId)) throw new Error(`scene ${scene.id} records inactive plugin: ${selection.pluginId}`)
      const plugin = plugins.get(selection.pluginId)!
      const profile = plugin.recording?.profiles.find(candidate => candidate.id === selection.profileId)
      if (!profile) throw new Error(`scene ${scene.id} selects unknown recording profile ${selection.profileId} for plugin ${selection.pluginId}`)
      if (selection.intervalMs !== undefined && selection.intervalMs < profile.minimumIntervalMs) {
        throw new Error(`scene ${scene.id} recording interval for ${selection.pluginId} must be at least ${profile.minimumIntervalMs} ms`)
      }
    }
    const activeCategoryIds = new Set(
      scene.plugins.flatMap(pluginId => plugins.get(pluginId)?.presentation.categories.map(category => category.id) ?? []),
    )
    {
      const sectionCategoryIds = new Set<string>()
      for (const section of scene.view.rail.sections) {
        if (sectionCategoryIds.has(section.categoryId)) {
          throw new Error(`scene ${scene.id} surface rail has duplicate category section: ${section.categoryId}`)
        }
        sectionCategoryIds.add(section.categoryId)
        if (!activeCategoryIds.has(section.categoryId)) {
          throw new Error(`scene ${scene.id} surface rail references inactive category: ${section.categoryId}`)
        }
      }
    }
  }

  const resolveRuntime = (input: CompiledScene): ResolvedSceneRuntime => {
    // Compilation and persisted-artifact loading validate the full wire shape.
    // Resolution checks installed ownership and selections, not the same JSON twice.
    const scene = input
    validateScene(scene)
    const initialObjects = scene.initialObjects
    const activePlugins = scene.plugins.map(pluginId => plugins.get(pluginId)!)
    const runtimes = scene.plugins.flatMap(pluginId => {
      const plugin = plugins.get(pluginId)
      if (!plugin?.runtime?.defaultRuntimeId && scene.pluginRuntimes[pluginId] === undefined) {
        return []
      }
      const runtimeId = scene.pluginRuntimes[pluginId] ?? plugin!.runtime!.defaultRuntimeId
      return [{
        pluginId,
        runtimeId,
        runtimeConfig: scene.pluginConfigs[pluginId] ?? {},
      }]
    })
    return {
      preparedId: scene.id,
      scene,
      plugins: activePlugins,
      runtimes,
      initialObjects,
      runtimeConfigByRuntimeId: Object.fromEntries(runtimes.map(runtime => [runtime.runtimeId, runtime.runtimeConfig])),
    }
  }

  return { resolve: resolveRuntime, form }
}
