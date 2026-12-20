import type { GeoJsonPoint, OperationalObject } from '../model/index.ts'
import type {
  PluginCommandRequest,
  PluginCreationGeometry,
  PluginCreationContribution,
  PluginMapFeature,
  PluginPresentationContribution,
  PluginMapFeatureQuery,
  PluginMapTarget,
  PluginObjectPresentationContext,
  PluginTargetContext,
  PluginTargetingContribution,
  PluginSurfacePanelContribution,
  WorldPluginView,
} from './protocol.ts'
import type { PluginReferenceDatasetStyle } from './reference-style.ts'

export interface ActivePluginViews {
  readonly plugins: ReadonlyArray<WorldPluginView>
  readonly pluginIds: ReadonlyArray<string>
  readonly presentation: PluginPresentationContribution
  readonly creation?: PluginCreationContribution
  readonly targeting?: PluginTargetingContribution
  readonly referenceDatasetIds: ReadonlyArray<string>
  readonly referenceStyles: ReadonlyArray<PluginReferenceDatasetStyle>
  readonly mapFeatureSourcePluginIds: ReadonlyArray<string>
  readonly surfacePanels: ReadonlyArray<PluginSurfacePanelContribution>
  readonly pluginForObject: (object: OperationalObject) => WorldPluginView
  readonly defaultRuntimeIdFor: (pluginId: string) => string | undefined
}

const assertUniqueIds = (values: ReadonlyArray<{ readonly id: string }>, kind: string): void => {
  const seen = new Set<string>()
  for (const value of values) {
    if (seen.has(value.id)) throw new Error(`duplicate ${kind}: ${value.id}`)
    seen.add(value.id)
  }
}

/** The presentation context without the map's selection, for a hook that does not follow it. */
const withoutSelection = (context: PluginObjectPresentationContext): PluginObjectPresentationContext => {
  if (context.selectedObjectId === undefined) return context
  const { selectedObjectId: _selected, ...rest } = context
  return rest
}

/** Each reference dataset a plugin declares is drawn by exactly one style from the same plugin. */
const referenceStylesFor = (plugin: WorldPluginView): ReadonlyArray<PluginReferenceDatasetStyle> => {
  const pluginId = plugin.descriptor.id
  const datasetIds = (plugin.referenceData?.datasetIds ?? []).map(String)
  const styles = plugin.presentation.referenceStyles ?? []
  for (const style of styles) {
    if (!datasetIds.includes(style.datasetId)) throw new Error(`Plugin ${pluginId} styles undeclared reference dataset ${style.datasetId}`)
  }
  for (const datasetId of datasetIds) {
    const count = styles.filter(style => style.datasetId === datasetId).length
    if (count !== 1) throw new Error(`Plugin ${pluginId} declares reference dataset ${datasetId} with ${count} styles; exactly one is required`)
  }
  return styles
}

export const createActivePluginViews = (plugins: ReadonlyArray<WorldPluginView>): ActivePluginViews => {
  if (plugins.length === 0) throw new Error('active plugin views require at least one plugin')
  const pluginsById = new Map(plugins.map(plugin => [plugin.descriptor.id, plugin]))
  if (pluginsById.size !== plugins.length) throw new Error('active plugin views contain duplicate plugin ids')

  const categories = plugins.flatMap(plugin => plugin.presentation.categories)
  const createObjectTypes = plugins.flatMap(plugin => plugin.creation?.createObjectTypes ?? [])
  assertUniqueIds(categories, 'object category')
  assertUniqueIds(createObjectTypes, 'create object type')

  const creationOwners = new Map<string, PluginCreationContribution>()
  for (const plugin of plugins) {
    if (!plugin.creation) continue
    for (const type of plugin.creation.createObjectTypes) creationOwners.set(type.id, plugin.creation)
  }

  const ownerForObject = (object: OperationalObject): WorldPluginView => {
    const owner = pluginsById.get(object.pluginId)
    if (!owner) throw new Error(`object ${object.id} belongs to inactive plugin ${object.pluginId}`)
    return owner
  }

  const targetingFor = (object: OperationalObject, context: PluginTargetContext): PluginTargetingContribution | null => {
    const targeting = ownerForObject(object).targeting
    return targeting?.isController(object, context) === true ? targeting : null
  }

  const mapFeatureLayers = [...new Set(plugins.flatMap(plugin => plugin.presentation.mapFeatureLayers ?? []))]
  const mapFeatureSourcePluginIds = [...new Set(plugins.flatMap(plugin => {
    if (!plugin.presentation.mapFeatures && !plugin.presentation.mapFeatureQueries) return []
    return plugin.presentation.mapFeatureSourcePluginIds ?? [plugin.descriptor.id]
  }))]
  const mapLayerGroups = plugins.flatMap(plugin => plugin.presentation.mapLayerGroups ?? [])
  assertUniqueIds(mapLayerGroups, 'map layer group')
  const surfacePanels = plugins.flatMap(plugin => plugin.ui?.surfacePanels ?? [])
  assertUniqueIds(surfacePanels, 'surface panel')
  // One panel takes the map's target clicks and one the routed keys, so neither is ever ambiguous.
  for (const hook of ['mapTargets', 'keymap'] as const) {
    const declaring = surfacePanels.filter(panel => panel[hook] === true)
    if (declaring.length > 1) throw new Error(`active plugins declare ${hook} on more than one surface panel: ${declaring.map(panel => panel.id).join(', ')}`)
  }

  const referenceStyles = plugins.flatMap(referenceStylesFor)
  if (new Set(referenceStyles.map(style => style.datasetId)).size !== referenceStyles.length) {
    throw new Error('active plugins declare the same reference dataset more than once')
  }
  const referenceDatasetIds = referenceStyles.map(style => style.datasetId)
  const mapLegends = plugins.flatMap(plugin => plugin.presentation.mapLegends ?? [])
  assertUniqueIds(mapLegends, 'map legend')
  const hasTargeting = plugins.some(plugin => plugin.targeting !== undefined)
  const describesTargets = plugins.some(plugin => plugin.targeting?.describeTarget !== undefined)
  const targetsPoints = plugins.some(plugin => plugin.targeting?.pointTargets !== undefined)
  const mutesObjects = plugins.some(plugin => plugin.targeting?.mutedOnMap !== undefined)

  return {
    plugins,
    pluginIds: plugins.map(plugin => plugin.descriptor.id),
    presentation: {
      categories,
      contextualFieldQueries: (object) =>
        plugins.flatMap((plugin) => plugin.presentation.contextualFieldQueries?.(object) ?? []),
      presentObject: (object, context) => {
        const owner = ownerForObject(object)
        const presentation = owner.presentation.presentObject(object, context)
        if (!categories.some(category => category.id === presentation.categoryId)) {
          throw new Error(`Plugin ${owner.descriptor.id} presented object ${object.id} in unknown category ${presentation.categoryId}`)
        }
        if (context.tier !== 'detail') return presentation
        const contextualFields = []
        const existingKeys = new Set(presentation.fields.map(field => field.key))
        for (const plugin of plugins) {
          for (const field of plugin.presentation.contextualFields?.(object, context) ?? []) {
            if (existingKeys.has(field.key)) continue
            existingKeys.add(field.key)
            contextualFields.push(field)
          }
        }
        if (contextualFields.length === 0) return presentation
        return {
          ...presentation,
          fields: [...presentation.fields, ...contextualFields],
        }
      },
      // The selection reaches only the map feature hooks of a plugin that follows it.
      mapFeatures: (context): ReadonlyArray<PluginMapFeature> =>
        plugins.flatMap(plugin => plugin.presentation.mapFeatures?.(plugin.presentation.mapFeaturesFollowSelection === true ? context : withoutSelection(context)) ?? []),
      ...(plugins.some(plugin => plugin.presentation.mapFeaturesFollowSelection === true) ? { mapFeaturesFollowSelection: true as const } : {}),
      mapFeatureLayers,
      mapFeatureSourcePluginIds,
      mapFeatureQueries: (context): ReadonlyArray<PluginMapFeatureQuery> =>
        plugins.flatMap(plugin => (plugin.presentation.mapFeatureQueries?.(plugin.presentation.mapFeaturesFollowSelection === true ? context : withoutSelection(context)) ?? []).map(request => {
          if (!request.capabilityId.startsWith(`world.${plugin.descriptor.id}.`)) {
            throw new Error(`Plugin ${plugin.descriptor.id} map feature query uses foreign Capability ${request.capabilityId}`)
          }
          return request
        })),
      mapLayerGroups,
      mapLegends,
    },
    ...(createObjectTypes.length === 0
      ? {}
      : {
          creation: {
            createObjectTypes,
            defaultObjectLabel: (typeId, context): string => {
              const owner = creationOwners.get(typeId)
              if (!owner) throw new Error(`unknown create object type: ${typeId}`)
              return owner.defaultObjectLabel(typeId, context)
            },
            buildCreateObjectCommand: (
              typeId: string,
              label: string,
              geometry: PluginCreationGeometry,
              parameters?: unknown,
            ): PluginCommandRequest => {
              const owner = creationOwners.get(typeId)
              if (!owner) throw new Error(`unknown create object type: ${typeId}`)
              return owner.buildCreateObjectCommand(typeId, label, geometry, parameters)
            },
          },
        }),
    ...(hasTargeting
      ? {
          targeting: {
            isController: (object: OperationalObject, context: PluginTargetContext) => targetingFor(object, context) !== null,
            ...(describesTargets
              ? {
                  describeTarget: (controller: OperationalObject, target: PluginMapTarget, context: PluginTargetContext) =>
                    targetingFor(controller, context)?.describeTarget?.(controller, target, context) ?? null,
                }
              : {}),
            ...(targetsPoints
              ? {
                  pointTargets: {
                    isTarget: (controller: OperationalObject, point: GeoJsonPoint, context: PluginTargetContext) =>
                      targetingFor(controller, context)?.pointTargets?.isTarget(controller, point, context) ?? false,
                    buildSetTargetCommand: (controller: OperationalObject, point: GeoJsonPoint, context: PluginTargetContext) => {
                      const pointTargets = targetingFor(controller, context)?.pointTargets
                      if (!pointTargets || !pointTargets.isTarget(controller, point, context)) {
                        throw new Error(`no active plugin can target a map point from ${controller.id}`)
                      }
                      return pointTargets.buildSetTargetCommand(controller, point, context)
                    },
                  },
                }
              : {}),
            ...(mutesObjects
              ? {
                  mutedOnMap: (object: OperationalObject, context: PluginTargetContext) =>
                    ownerForObject(object).targeting?.mutedOnMap?.(object, context) ?? false,
                }
              : {}),
            isTarget: (controller: OperationalObject, candidate: OperationalObject, context: PluginTargetContext) =>
              targetingFor(controller, context)?.isTarget(controller, candidate, context) ?? false,
            buildSetTargetCommand: (controller: OperationalObject, target: OperationalObject, context: PluginTargetContext) => {
              const targeting = targetingFor(controller, context)
              if (!targeting || !targeting.isTarget(controller, target, context)) {
                throw new Error(`no active plugin can target ${target.id} from ${controller.id}`)
              }
              return targeting.buildSetTargetCommand(controller, target, context)
            },
            buildCancelTargetCommand: (controller: OperationalObject, context: PluginTargetContext) => {
              const targeting = targetingFor(controller, context)
              if (!targeting) throw new Error(`no active plugin can cancel targeting for ${controller.id}`)
              return targeting.buildCancelTargetCommand(controller, context)
            },
          },
        }
      : {}),
    referenceDatasetIds,
    referenceStyles,
    mapFeatureSourcePluginIds,
    surfacePanels,
    pluginForObject: ownerForObject,
    defaultRuntimeIdFor: pluginId => pluginsById.get(pluginId)?.runtime?.defaultRuntimeId,
  }
}
