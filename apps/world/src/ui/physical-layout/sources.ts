import type { OperationalObject } from '../../core/model/index.ts'
import type { PluginObjectPresentation, WorldPluginView } from '../../core/plugins/protocol.ts'
import type { PhysicalSceneSource } from '../map/physical-scene/types.ts'

export interface PhysicalLayoutBinding {
  readonly pluginId: string
  readonly contribution: NonNullable<WorldPluginView['physicalScenes']>
}
export interface PhysicalLayoutMapInteraction {
  readonly activate: (point: { readonly x: number; readonly y: number }) => boolean
  readonly dismiss: () => void
}

/** The scene never widens the operational map's object/category visibility. */
export const physicalLayoutSources = (input: {
  readonly bindings: ReadonlyArray<PhysicalLayoutBinding>
  readonly objects: ReadonlyArray<OperationalObject>
  readonly hiddenCategoryIds: ReadonlyArray<string>
  readonly presentationFor: (object: OperationalObject) => PluginObjectPresentation
  /** Reads an object as the scene holds it; a scene loads its retained source through it. */
  readonly readObject: (objectId: OperationalObject['id']) => Promise<OperationalObject>
}): ReadonlyArray<PhysicalSceneSource> => {
  const hidden = new Set(input.hiddenCategoryIds)
  const visible = input.objects.filter(object => !hidden.has(input.presentationFor(object).categoryId))
  const byId = new Map(visible.map(object => [object.id as string, object]))
  return input.bindings.flatMap(({ pluginId, contribution }) => visible.filter(object => object.pluginId === pluginId).flatMap(object => {
    // Category visibility controls the owning scene. Attachment validation may
    // still need related members from the same already-authorized scene picture.
    const descriptor = contribution.describe(object, input.objects)
    if (descriptor === null || !byId.has(descriptor.targetObjectId)) return []
    return [{ descriptor, load: () => contribution.load(object, () => input.readObject(object.id)) }]
  }))
}
