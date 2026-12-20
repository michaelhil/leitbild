import type { CompiledScene,OperationalObject } from '../model/index.ts'
import type { WorldPack } from '../packs/protocol.ts'
import { formGiven } from '../scenes/components.ts'
import type { FormGiven } from '../scenes/form.ts'

export interface ResolvedPackRuntime {
  readonly packId: string
  readonly runtimeId: string
  readonly runtimeConfig: unknown
}

export interface ResolvedSceneRuntime {
  readonly preparedId: string
  readonly packs: ReadonlyArray<WorldPack>
  readonly runtimes: ReadonlyArray<ResolvedPackRuntime>
  readonly initialObjects: ReadonlyArray<OperationalObject>
  readonly runtimeConfigByRuntimeId: Record<string, unknown>
  readonly scene: CompiledScene
}

export interface SceneRuntimeResolver {
  readonly resolve: (scene: CompiledScene) => ResolvedSceneRuntime
  /** What a scene's form is read with: the component library of the folders the Packs bring, and the Packs as the
   *  plugins that play its roles (core/scenes/form.ts). */
  readonly form: FormGiven
}

export const createSceneRuntimeResolver = (config: {
  readonly packs: ReadonlyArray<WorldPack>
}): SceneRuntimeResolver => {
  const packs = new Map<string, WorldPack>()

  for (const pack of config.packs) {
    if (packs.has(pack.descriptor.id)) throw new Error(`duplicate pack id: ${pack.descriptor.id}`)
    packs.set(pack.descriptor.id, pack)
  }
  const form = formGiven(config.packs)

  const validateScene = (scene: CompiledScene): void => {
    if (scene.packs.length === 0) throw new Error(`scene ${scene.id} must declare at least one pack`)
    const objectIds = new Set<string>(scene.initialObjects.map(object => object.id))
    if (objectIds.size !== scene.initialObjects.length) throw new Error(`scene ${scene.id} has duplicate initial object ids`)
    for (const packId of scene.packs) {
      const pack = packs.get(packId)
      if (!pack) throw new Error(`scene ${scene.id} references unknown pack: ${packId}`)
      const runtimeId = scene.packRuntimes[packId] ?? pack.runtime?.defaultRuntimeId
      if (!runtimeId) continue
      const runtimes = pack.runtime?.runtimes ?? []
      if (!runtimes.some(runtime => runtime.id === runtimeId)) {
        throw new Error(`scene ${scene.id} runtime ${runtimeId} is not registered by pack ${packId}`)
      }
    }
    for (const packId of Object.keys(scene.packRuntimes)) {
      if (!scene.packs.includes(packId)) throw new Error(`scene ${scene.id} selects a runtime for inactive Pack: ${packId}`)
    }
    for (const packId of Object.keys(scene.packConfigs)) {
      if (!scene.packs.includes(packId)) throw new Error(`scene ${scene.id} configures inactive Pack: ${packId}`)
    }
    for (const selection of scene.recording) {
      if (!scene.packs.includes(selection.packId)) throw new Error(`scene ${scene.id} records inactive Pack: ${selection.packId}`)
      const pack = packs.get(selection.packId)!
      const profile = pack.recording?.profiles.find(candidate => candidate.id === selection.profileId)
      if (!profile) throw new Error(`scene ${scene.id} selects unknown recording profile ${selection.profileId} for Pack ${selection.packId}`)
      if (selection.intervalMs !== undefined && selection.intervalMs < profile.minimumIntervalMs) {
        throw new Error(`scene ${scene.id} recording interval for ${selection.packId} must be at least ${profile.minimumIntervalMs} ms`)
      }
    }
    const activeCategoryIds = new Set(
      scene.packs.flatMap(packId => packs.get(packId)?.presentation.categories.map(category => category.id) ?? []),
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
    const activePacks = scene.packs.map(packId => packs.get(packId)!)
    const runtimes = scene.packs.flatMap(packId => {
      const pack = packs.get(packId)
      if (!pack?.runtime?.defaultRuntimeId && scene.packRuntimes[packId] === undefined) {
        return []
      }
      const runtimeId = scene.packRuntimes[packId] ?? pack!.runtime!.defaultRuntimeId
      return [{
        packId,
        runtimeId,
        runtimeConfig: scene.packConfigs[packId] ?? {},
      }]
    })
    return {
      preparedId: scene.id,
      scene,
      packs: activePacks,
      runtimes,
      initialObjects,
      runtimeConfigByRuntimeId: Object.fromEntries(runtimes.map(runtime => [runtime.runtimeId, runtime.runtimeConfig])),
    }
  }

  return { resolve: resolveRuntime, form }
}
