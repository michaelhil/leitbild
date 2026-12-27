import { pluginDescriptorSchema,type PluginDescriptor } from '@leitbild/contracts'
import type { Act, Plugin, Settings, Value } from '@shared/components'
import type { Component, Snippet } from 'svelte'
import { z } from 'zod'
import type { DatasetConfig,DatasetId } from '../../reference-data/types.ts'
import type { RoutingAdapter } from '../../routing/protocol.ts'
import type { SurfacePanelProps } from '../../ui/surface-panel-interaction.ts'
import type { PluginWorkspaceCapability } from '../../simulation/protocol.ts'
import type { ElectricalConnectionDefinition,GeoJsonPoint,GeoJsonPolygon,InteractionHandler,IsoTimestamp,MapLayerId,ObjectId,OperationalObject,ProcedureId,ProcedureTag,RecordingProfileDescriptor,SceneViewer,SceneRole,SceneSide,SceneId } from '../model/index.ts'
import { geoJsonPointSchema,geoJsonPolygonSchema,isoTimestampSchema } from '../model/index.ts'
import { geoJsonGeometrySchema, type GeoJsonGeometry } from '../model/geo.ts'
import type { PluginMapAppearance,PluginMapLegend,PluginMapLegendSwatch,PluginReferenceDatasetStyle } from './reference-style.ts'
import type { PluginPhysicalScene, PluginPhysicalSceneDescriptor } from './scene.ts'

export type WorldPluginDescriptor = PluginDescriptor & { readonly description: string }
export const pluginDataChangedSchema = z.object({ pluginId: z.string().min(1), revision: z.number().int().nonnegative() }).strict()

/** Builder a plugin declares to contribute a reference dataset. The CLI reads `id`
 * for filtering and listing; `build` runs only when the pipeline actually
 * builds the dataset (so env reads happen at the right moment). */
export interface PluginReferenceDatasetBuilder {
  readonly id: DatasetId
  readonly build: (env: Record<string, string | undefined>) => DatasetConfig
}

/** Rail-side layer-group toggle contributed by a plugin (ADR 0023). */
export interface PluginMapLayerGroup {
  /** Stable id used in storage keys and command payloads. */
  readonly id: string
  /** Operator-facing label rendered in the rail. */
  readonly label: string
  /** Initial visibility. The rail and persistent storage may override. */
  readonly defaultVisible: boolean
  /** MapLibre layer-id glob. `*` matches one ':'-separated segment. */
  readonly layerIdPattern: string
  /** Key drawn beside the toggle in the layers panel. */
  readonly swatch?: PluginMapLegendSwatch
}

export interface PluginObjectCategory {
  readonly id: string
  readonly label: string
  readonly emptyLabel: string
  readonly matches: (object: OperationalObject) => boolean
  /**
   * Opt-out: the control rail gets no section for this category unless a
   * Scene's Starting View names one. A plugin whose own panel lists these
   * objects declares it, so they are not listed twice.
   */
  readonly rail?: false
  /** The closed list of status words this category's objects show (reserved; supplied with P2's presentation fields). */
  readonly statusWords?: ReadonlyArray<string>
}

export interface PluginObjectPresentation {
  readonly categoryId: string
  readonly icon: string
  readonly color: string
  readonly summary: string
  readonly fields: ReadonlyArray<PluginObjectField>
  readonly status?: PluginObjectStatusPresentation
  readonly muted?: boolean
  /** Fade an object in normal map browsing, or draw it as a small, still-selectable dot. */
  readonly mapMarker?: 'muted' | 'dot'
  readonly mapIconVisible?: boolean
  readonly mapLineVisible?: boolean
  readonly mapIconSizePx?: number
  readonly noteworthyUpdates?: boolean
  /**
   * Opt-in short text drawn natively beneath the object's map icon, such as a
   * callsign and phase code. Without it the map draws no label.
   */
  readonly mapLabel?: string
  /**
   * A few short lines that stand for an object, such as its status and what
   * it is doing now: the map's hover preview shows them beneath its label
   * instead of every field. The rail row's tooltip keeps every field, with the
   * context other plugins add (the weather at the object). Without them the
   * hover lists the fields.
   */
  readonly glance?: ReadonlyArray<string>
  /** Reserved (supplied in P2): sorts, never colours. */
  readonly urgency?: { readonly order: number; readonly word: string }
  /** Reserved (supplied in P2): objects this one relates to, both ways. */
  readonly related?: ReadonlyArray<{ readonly objectId: ObjectId; readonly role: string }>
  /** Reserved (supplied in P2): since when the status word holds. */
  readonly since?: { readonly at: IsoTimestamp; readonly clock: 'simulation' | 'wall' }
}

export interface PluginObjectField {
  readonly key: string
  readonly label: string
  readonly value: string
}

export type PluginObjectStatusTone = 'ready' | 'working' | 'error' | 'idle'

export interface PluginObjectStatusIndicator {
  readonly shape: 'dot' | 'arrow'
  readonly direction?: 'left' | 'right' | 'up' | 'down'
  readonly pulse?: boolean
  readonly innerTone?: PluginObjectStatusTone
}

export interface PluginObjectStatusPresentation {
  readonly tone: PluginObjectStatusTone
  readonly label: string
  readonly indicator: PluginObjectStatusIndicator
}

export interface PluginCreateObjectType {
  readonly id: string
  readonly label: string
  readonly categoryId: string
  readonly icon: string
  readonly color: string
  readonly placementKind?: 'point' | 'route' | 'polygon'
  readonly parameters?: ReadonlyArray<PluginCreateObjectParameter>
}

export type PluginCreateObjectParameter =
  | {
      readonly key: string
      readonly label: string
      readonly kind: 'text'
      readonly defaultValue: string
    }
  | {
      readonly key: string
      readonly label: string
      readonly kind: 'number'
      readonly defaultValue: number
      readonly min?: number
      readonly max?: number
      readonly step?: number
    }
  | {
      readonly key: string
      readonly label: string
      readonly kind: 'select'
      readonly defaultValue: string
      readonly options: ReadonlyArray<{
        readonly value: string
        readonly label: string
      }>
    }

export interface PluginCommandRequest {
  readonly kind: string
  readonly targetObjectIds: ReadonlyArray<ObjectId>
  readonly payload: unknown
}

export type PluginCreationGeometry =
  | {
      readonly kind: 'point'
      readonly point: GeoJsonPoint
    }
  | {
      readonly kind: 'route'
      readonly from: GeoJsonPoint
      readonly to: GeoJsonPoint
    }
  | {
      readonly kind: 'polygon'
      readonly polygon: GeoJsonPolygon
    }

export type PluginObjectPresentationTier = 'summary' | 'map' | 'detail'

export interface PluginObjectPresentationContext {
  readonly objects: ReadonlyArray<OperationalObject>
  readonly objectsForPlugin?: (pluginId: string) => ReadonlyArray<OperationalObject>
  readonly currentTime?: IsoTimestamp
  readonly map?: PluginMapRenderContext
  readonly tier?: PluginObjectPresentationTier
  /**
   * In a role scene, the roles this screen shows (the role dialog's See boxes;
   * every held role is shown); absent in open mode. The World view passes
   * it to every presentation hook it calls with this context: `presentObject`,
   * `contextualFields`, `mapFeatures` and `mapFeatureQueries`. A per-tab
   * display filter no server reads: a plugin may hide its own objects of roles
   * not shown, in every layer it draws, and a plugin that ignores it is
   * unaffected. Visibility between sides stays the scene's, per side.
   */
  readonly seenRoleIds?: ReadonlyArray<string>
  /**
   * The object the map selects, for the map feature hooks of a plugin that
   * declares `mapFeaturesFollowSelection`. The selection belongs to this
   * tab and is absent while nothing is selected.
   */
  readonly selectedObjectId?: string
}

export interface PluginMapRenderContext {
  readonly viewport: GeoJsonPolygon
  readonly zoom: number
}

export interface PluginMapFeature {
  readonly layerId?: string
  readonly id: string
  readonly categoryId: string
  readonly geometry: GeoJsonGeometry
  readonly selection?: { readonly panelId: string; readonly itemId: string }
  readonly anchorPoint?: GeoJsonPoint
  readonly symbol?: PluginMapFeatureSymbol
  readonly color: string
  readonly summary: string
  readonly opacity?: number
  readonly lineColor?: string
  readonly lineOpacity?: number
  readonly lineWidth?: number
  /** A line drawn dashed, for what is planned rather than under way; solid when absent. */
  readonly lineDashed?: boolean
  readonly sortKey?: number
}

export interface PluginMapFeatureSymbol {
  readonly icon: string
  readonly tone?: PluginObjectStatusTone
  readonly opacity?: number
  readonly size?: number
}

export const pluginMapFeatureSchema = z
  .object({
    layerId: z.string().min(1).optional(),
    id: z.string().min(1),
    categoryId: z.string().min(1),
    geometry: geoJsonGeometrySchema,
    selection: z.object({ panelId: z.string().min(1), itemId: z.string().min(1) }).strict().optional(),
    anchorPoint: geoJsonPointSchema.optional(),
    symbol: z.object({
    icon: z.string().min(1),
    tone: z.enum(['ready', 'working', 'error', 'idle']).optional(),
    opacity: z.number().finite().min(0).max(1).optional(),
    size: z.number().finite().positive().optional(),
  }).strict().optional(),
    color: z.string().min(1),
    summary: z.string(),
    opacity: z.number().finite().min(0).max(1).optional(),
    lineColor: z.string().min(1).optional(),
    lineOpacity: z.number().finite().min(0).max(1).optional(),
    lineWidth: z.number().finite().nonnegative().optional(),
    lineDashed: z.boolean().optional(),
    sortKey: z.number().finite().optional(),
  })
  .strict()

export interface PluginMapFeatureQuery {
  readonly capabilityId: string
  readonly input: unknown
}

export type PluginMapFeatureSelection = NonNullable<PluginMapFeature['selection']>

/** Values a live map layer sets as MapLibre feature-state; paint reads them with ['feature-state', key]. */
export type PluginLiveFeatureState = Readonly<Record<string, number | boolean>>

export interface PluginLiveMapFeature {
  /** Unique non-negative integer within its source; the renderer promotes it to the feature id. */
  readonly fid: number
  readonly geometry: GeoJsonGeometry
  readonly properties: Readonly<Record<string, string | number | boolean>>
}

export interface PluginLiveMapHoverCard {
  readonly title: string
  readonly fields: ReadonlyArray<PluginObjectField>
}

/** One validated state result, mapped onto the features of the geometry it aligns with. */
export interface PluginLiveMapState {
  readonly revision: number
  /**
   * Every feature's state; the renderer applies only the values that changed. Each changed value
   * makes MapLibre re-evaluate the feature's state-dependent paint in every tile that holds it, so a
   * value carries only the resolution its paint draws: a band index where paint steps on a reading,
   * the exact reading staying with the hover card.
   */
  readonly featureStates: ReadonlyMap<number, PluginLiveFeatureState>
  /** A small label set rebuilt with each state, because text cannot read feature-state. */
  readonly labels: ReadonlyArray<PluginLiveMapFeature>
  readonly hoverCard: (fid: number) => PluginLiveMapHoverCard | null
}

/** Static features of one source object, fetched once per key. */
export interface PluginLiveMapGeometry {
  readonly key: string
  readonly features: ReadonlyArray<PluginLiveMapFeature>
  readonly selectionFor: (fid: number) => PluginMapFeatureSelection | null
  readonly fidForSelection: (selection: PluginMapFeatureSelection) => number | null
  /** Validates a state result for this geometry; a state for another geometry key is an error. */
  readonly presentState: (result: unknown) => PluginLiveMapState
}

export interface PluginLiveMapLayerSpec {
  /** One lowercase segment; published as `live:<layer id>:<object>:<spec id>`. */
  readonly id: string
  readonly source: 'features' | 'labels'
  readonly type: 'line' | 'circle' | 'symbol'
  readonly minzoom?: number
  readonly filter?: ReadonlyArray<unknown>
  readonly layout?: Readonly<Record<string, unknown>>
  /** Dynamic values come from feature-state only. */
  readonly paint: Readonly<Record<string, unknown>>
  /** Hover cards and selection read features of this layer. */
  readonly interactive?: boolean
}

export interface PluginLiveMapImage {
  /** `<layer id>:<name>`, referenced by `icon-image`. */
  readonly id: string
  readonly svg: string
}

/** Recolours reference datasets as muted context while the live layer is shown. */
export interface PluginLiveMapReferenceContext {
  readonly datasetIds: ReadonlyArray<string>
  readonly color: (color: string, appearance: PluginMapAppearance) => string
}

/**
 * A plugin-owned live map layer: geometry fetched once per geometry key and compact state
 * fetched when a source object's revision changes, both through the plugin's own query
 * Capabilities, and applied to native MapLibre layers as feature-state.
 */
export interface PluginLiveMapLayer {
  /** One lowercase segment, unique across active plugins. */
  readonly id: string
  /** The plugin layer group (pattern `live:<id>:*:*`) that shows and hides this layer. */
  readonly layerGroupId: string
  /** Objects this layer draws, one instance each; their revision gates state fetches. */
  readonly sourceObjects: (objects: ReadonlyArray<OperationalObject>) => ReadonlyArray<OperationalObject>
  readonly geometryQuery: (object: OperationalObject) => PluginMapFeatureQuery
  readonly stateQuery: (object: OperationalObject) => PluginMapFeatureQuery
  readonly loadGeometry: (result: unknown) => PluginLiveMapGeometry
  /** The geometry key a state result aligns with; the renderer refetches geometry when it differs. */
  readonly stateGeometryKey: (result: unknown) => string
  /**
   * Layers in paint order, bottom first. The feature source has a 32 px tile buffer, so a line's
   * half-width and an along-line symbol's half-size must stay below 32 px.
   */
  readonly layersFor: (appearance: PluginMapAppearance) => ReadonlyArray<PluginLiveMapLayerSpec>
  readonly imagesFor?: (appearance: PluginMapAppearance) => ReadonlyArray<PluginLiveMapImage>
  readonly referenceContext?: PluginLiveMapReferenceContext
  /** Credits for the data this layer draws, shown in the map's attribution control. */
  readonly attribution: string
}

export interface PluginObjectCreationContext {
  readonly objects: ReadonlyArray<OperationalObject>
}

export interface PluginTargetContext {
  readonly objects: ReadonlyArray<OperationalObject>
  /** The screen's role view in a role scene, from the role set its connection holds; absent in open mode. */
  readonly viewer?: SceneViewer
}

export type PluginRuntimeClock = 'simulation' | 'live' | 'none'

export interface PluginRuntime {
  readonly id: string
  readonly version: string
  readonly label: string
  readonly kind: 'local' | 'remote' | 'replay'
  readonly clock: PluginRuntimeClock
}

export interface PluginWikiRef {
  readonly name: string
  readonly url: string
}

export interface PluginSceneItemSpec {
  readonly plugin: string
  readonly type: string
  readonly id: string
  readonly label: string
  readonly [key: string]: unknown
}

export interface PluginSceneItemContribution {
  readonly objects: ReadonlyArray<OperationalObject>
}

/** A plugin's guide, in the form's words: what to set before a scene begins, what changes while it plays, and what changes
 *  only when it begins again, which describe gives at its authoring detail; and how a scene of it is judged, one sentence
 *  naming the reads that show how a play went, which describe gives at every detail (core/scenes/describe.ts). */
interface PluginSceneGuide {
  readonly beforeStart: string
  readonly liveChanges: string
  readonly needsArranging: string
  readonly judging: string
}

export interface PluginSceneExpansionContext {
  readonly at: IsoTimestamp
  readonly objects: ReadonlyArray<OperationalObject>
  readonly objectById: (id: ObjectId) => OperationalObject | undefined
  /** Immutable owner model description; catalog loading never connects a runtime. */
  readonly physicalTargetsFor?: (id: ObjectId) => PluginPhysicalTargetDescription | Promise<PluginPhysicalTargetDescription>
  readonly routing: RoutingAdapter
  readonly pluginConfigs: Record<string, unknown>
  /** The scene's declared sides, for a plugin whose items belong to one; empty when it declares none. */
  readonly sides: ReadonlyArray<SceneSide>
}


/**
 * A role a plugin plays, stated once (core/scenes/words.ts). `settings`: the schema it checks the settings of a thing of the
 * role with, in the form's words: a thing's name, label and place are the form's own, and a setting that points at a thing
 * is a thingSchema. The words it adds to a component of the role are that schema's fields the library offers for none of
 * the role's components (those are the library's, which the plugin reads); describe gives each word's description and, for a
 * table, its shape from the same field. None: it adds no words.
 */
export interface PluginRole {
  /** What it calls a thing of the role (packages/components, `Plugin.plays`). */
  readonly as: string
  readonly settings?: z.ZodType
  /** A thing of the role stands on the map and must have a place. None: it has no place, and one given is refused. */
  readonly at?: true
  /** For a plugin whose engine keeps kinds of its things (a unit's type): the words of `settings` that are each thing's
   *  own. Every other is its kind's, and a thing that sets one of those is a kind of its own (PluginSceneKind). */
  readonly own?: z.ZodObject
}

/** What else a plugin answers about a scene (packages/components, `Plugin`): what is wrong with a thing's settings taken
 *  together, what a thing, or the plugin itself, can be told, and which things a person may play. Its words and its
 *  conditions are read from its schemas (WorldPlugin.plays, WorldPlugin.conditions). */
export type PluginAnswers = Omit<Plugin, 'id' | 'plays' | 'words' | 'conditions'>

/** A thing of a scene as the plugin that plays it reads it (core/scenes/compile.ts). */
export interface PluginSceneThing {
  readonly id: string
  /** Its kind (PluginSceneKind.id): a component, a kept setting of the scene, or a kind of its own. */
  readonly is: string
  readonly label?: string
  /** Where it stands: longitude and latitude; none for a thing that has no place on the map. */
  readonly at?: readonly [number, number]
  /** What its plugin calls it (Plugin.plays). */
  readonly as: string
  /** Its own settings, as the scene writes them; without its kind's words when it is a kind of its own. */
  readonly set: Settings
  /** Every setting in force (packages/components, inForce): its own and its kept settings' over its component's. */
  readonly inForce: Settings
  /** The thing it stands in, when it is a part of another: a building in its plant. */
  readonly in?: string
  /** An event brings it: it is not there at the beginning. */
  readonly added?: true
}

/** A kind of thing a plugin plays in a scene: a kept setting of the scene, a component one of its things names, or the kind
 *  of one thing that sets words of its kind itself (PluginRole.own). */
export interface PluginSceneKind {
  /** As the scene names it, which is its one name: a plugin's engine calls it so too. A thing's own kind is called
   *  after what the thing is, with a number after it (call:2); that of a thing with no words of its own, as the thing is. */
  readonly id: string
  /** Its component. */
  readonly is: string
  /** Its label: its own, else its component's. */
  readonly label?: string
  readonly as: string
  /** Its own settings: a kept setting's, or its kind's words a thing sets, as the scene writes them; none for a component. */
  readonly set: Settings
  /** Every setting in force, as for a thing (inForce). */
  readonly inForce: Settings
}

/** A plugin's share of a scene, which its configuration is read from (PluginSceneSupport.config). */
export interface PluginSceneShare {
  /** Its things, in the scene's order, each one's parts after it. */
  readonly things: ReadonlyArray<PluginSceneThing>
  /** Its kept settings, in the scene's order. */
  readonly kept: ReadonlyArray<PluginSceneKind>
  /** The components it plays that its things, or the things its events add, name without a kept setting, in the order
   *  they are first named, and those things' own kinds. */
  readonly named: ReadonlyArray<PluginSceneKind>
  /** Which sides fight which (Side.hostile): given to a plugin that takes it. */
  readonly hostility: Readonly<Record<string, ReadonlyArray<string>>>
  /** Its page words in this scene (told.wording): given to a plugin that takes them. */
  readonly wording?: Value
}

/** A capability World's timeline invokes. */
export interface PluginSceneAction {
  readonly capabilityId: string
  readonly input: Readonly<Record<string, unknown>>
}

export interface PluginSceneSupport {
  /** The objects a thing of this plugin begins as; none for a thing that is part of its configuration. A thing is made
   *  after the things it points at and stands in. */
  readonly make?: (thing: PluginSceneThing, context: PluginSceneExpansionContext) => PluginSceneItemContribution | Promise<PluginSceneItemContribution>
  /**
   * Its configuration in a scene, beside the conditions it owns (which are its configuration's words as they are):
   * what its kept settings, its configuring things, and what it takes of the scene (`takes`) say.
   */
  readonly config?: (share: PluginSceneShare) => Readonly<Record<string, unknown>>
  /** What of a scene beyond its things, kept settings and conditions it takes: which sides fight which, its page words. */
  readonly takes?: ReadonlyArray<'hostility' | 'wording'>
  /**
   * What an event does to one of its things, or tells the plugin itself, as the capability World's timeline invokes:
   * `thing` is the thing added, altered or told; none when the plugin is told itself (`by`). Undefined: it has no
   * capability that does it, and the scene is refused; a string: refused, with that reason. An act that changes several
   * settings may need one each. A removal is World's own act; of it only a reason to refuse counts.
   */
  readonly act?: (act: Act, thing: PluginSceneThing | undefined) => PluginSceneAction | ReadonlyArray<PluginSceneAction> | string | undefined
  /** The role a scene's role takes on when it plays this thing (Role.plays): a group's own role. Undefined: the thing's id. */
  readonly role?: (thing: PluginSceneThing) => string | undefined
  readonly validateInitialObjects?: (
    objects: ReadonlyArray<OperationalObject>,
    config: unknown,
    at: IsoTimestamp,
    /** As PluginSceneExpansionContext.sides. */
    sides: ReadonlyArray<SceneSide>,
    /** Canonical resolved initial topology; validation must not construct or advance a runtime. */
    connections?: ReadonlyArray<ElectricalConnectionDefinition>,
  ) => void
}

export interface PluginRuntimeContribution {
  readonly runtimes: ReadonlyArray<PluginRuntime>
  readonly defaultRuntimeId: string
}

export interface PluginRecordingContribution {
  readonly profiles: ReadonlyArray<RecordingProfileDescriptor>
  /** Initial series only; dynamic assets/optional observations may change this count. */
  readonly estimateSeries?: (objects: ReadonlyArray<OperationalObject>, profileId: string) => number
}

export interface PluginKnowledgeContribution {
  readonly wikiRefs: ReadonlyArray<PluginWikiRef>
  /** One line (≤ 200 characters) the scene context shows fenced as this plugin's guidance. */
  readonly guidance?: string
  /**
   * The current identities (a model's or an automation's ref and digest) that this plugin's published procedures pin.
   * Publication refuses a procedure that pins one of these refs with another digest, or pins a ref no plugin names:
   * any change to the model, its library defaults or its automation repins the procedures (component library step 8).
   */
  readonly pinnedIdentities?: () => ReadonlyArray<{ readonly ref: string; readonly digest: string }>
}

/**
 * Data only: which objects declare observations and the ids of this plugin's
 * system-audience query Capabilities (core/observation/capabilities.ts) that
 * declare, read and draw them. World reads them as the caller, lazily.
 */
export interface PluginObservationContribution {
  /** Presentation categories whose objects declare observations. */
  readonly categories: ReadonlyArray<string>
  readonly declarations: string
  readonly read: string
  readonly topology?: { readonly family: 'flow' | 'network'; readonly capability: string }
}

export interface PluginReferenceDataContribution {
  readonly builders: ReadonlyArray<PluginReferenceDatasetBuilder>
  readonly datasetIds: ReadonlyArray<DatasetId>
}

export interface PluginContextualFieldQuery extends PluginMapFeatureQuery {
  readonly toFields: (result: unknown) => ReadonlyArray<PluginObjectField>
}
export interface PluginPresentationContribution {
  readonly contextualFieldQueries?: (object: OperationalObject) => ReadonlyArray<PluginContextualFieldQuery>
  readonly categories: ReadonlyArray<PluginObjectCategory>
  readonly presentObject: (
    object: OperationalObject,
    context: PluginObjectPresentationContext,
  ) => PluginObjectPresentation
  readonly contextualFields?: (
    object: OperationalObject,
    context: PluginObjectPresentationContext,
  ) => ReadonlyArray<PluginObjectField>
  readonly mapFeatures?: (
    context: PluginObjectPresentationContext,
  ) => ReadonlyArray<PluginMapFeature>
  /**
   * The plugin's map feature hooks receive `selectedObjectId`, and the map
   * redraws on selection changes. Queries that keep the same inputs keep
   * their last results on a selection change.
   */
  readonly mapFeaturesFollowSelection?: true
  readonly mapFeatureLayers?: ReadonlyArray<MapLayerId>
  /**
   * Object plugin ids whose object revisions can invalidate map-area features.
   * Defaults to the contributing plugin id when omitted. Use ['*'] only for
   * genuinely cross-plugin area features that depend on every object revision.
   */
  readonly mapFeatureSourcePluginIds?: ReadonlyArray<string>
  readonly mapFeatureQueries?: (
    context: PluginObjectPresentationContext,
  ) => ReadonlyArray<PluginMapFeatureQuery>
  readonly mapLayerGroups?: ReadonlyArray<PluginMapLayerGroup>
  /** One style for each dataset in this plugin's `referenceData.datasetIds`. */
  readonly referenceStyles?: ReadonlyArray<PluginReferenceDatasetStyle>
  /** Keys the layers panel renders for this plugin's map encodings. */
  readonly mapLegends?: ReadonlyArray<PluginMapLegend>
  readonly liveMapLayers?: ReadonlyArray<PluginLiveMapLayer>
  /** Its runtime tells marks that move (moving-marks.ts): the group that shows and hides them, and the panel that opens with one chosen
   *  (its selected item is `mark:` and the mark's id), where the scene has that panel. */
  readonly movingMarks?: { readonly layerGroup: PluginMapLayerGroup; readonly panelId?: string; /** The query that takes `marksWatchSchema`. */ readonly watchCapabilityId?: string }
  /** Credits for licensed data this plugin's `mapFeatures` draw. */
  readonly mapFeatureAttribution?: string
}

export interface PluginCreationContribution {
  readonly createObjectTypes: ReadonlyArray<PluginCreateObjectType>
  readonly defaultObjectLabel: (
    typeId: string,
    context: PluginObjectCreationContext,
  ) => string
  readonly buildCreateObjectCommand: (
    typeId: string,
    label: string,
    geometry: PluginCreationGeometry,
    parameters?: unknown,
  ) => PluginCommandRequest
}

/** What a map click names for the selected controller: an object, or a point on open ground. */
export type PluginMapTarget =
  | { readonly kind: 'object'; readonly objectId: ObjectId }
  | { readonly kind: 'point'; readonly point: GeoJsonPoint }

/** One plain line previewing what a target click would do, in the plugin's words. */
export interface PluginTargetPreview {
  /** The verb and target, e.g. "Send A3 to C-12", or why the order would be refused. */
  readonly text: string
  /** True when the line states a refusal. */
  readonly refused: boolean
}

/** Opt-in: a click on open map ground targets that point for the selected controller. */
export interface PluginPointTargeting {
  readonly isTarget: (controller: OperationalObject, point: GeoJsonPoint, context: PluginTargetContext) => boolean
  readonly buildSetTargetCommand: (controller: OperationalObject, point: GeoJsonPoint, context: PluginTargetContext) => PluginCommandRequest
}

export interface PluginTargetingContribution {
  /** Whether this screen may select the object to give it map orders; `context.viewer` is its role view. */
  readonly isController: (object: OperationalObject, context: PluginTargetContext) => boolean
  /**
   * Opt-in preview shown on the hovered target and used as the feedback line
   * of a generic send; null when the plugin has nothing to say for that target.
   * An open map-target panel's own preview, when it connects one, answers
   * instead for that panel's controllers.
   */
  readonly describeTarget?: (controller: OperationalObject, target: PluginMapTarget, context: PluginTargetContext) => PluginTargetPreview | null
  readonly pointTargets?: PluginPointTargeting
  /**
   * Opt-in: whether the screen sees the object but may not order it, e.g. a
   * unit another role commands; the map draws such an object muted.
   */
  readonly mutedOnMap?: (object: OperationalObject, context: PluginTargetContext) => boolean
  readonly isTarget: (
    controller: OperationalObject,
    candidate: OperationalObject,
    context: PluginTargetContext,
  ) => boolean
  readonly buildSetTargetCommand: (
    controller: OperationalObject,
    target: OperationalObject,
    context: PluginTargetContext,
  ) => PluginCommandRequest
  readonly buildCancelTargetCommand: (
    controller: OperationalObject,
    context: PluginTargetContext,
  ) => PluginCommandRequest
}

export interface PluginInteractionContribution {
  readonly handlers: ReadonlyArray<InteractionHandler>
}

/** Browser-only panel contributed by a plugin. The host owns placement and lifecycle;
 * the plugin owns the lazily loaded panel implementation. */
export interface PluginSurfacePanelContribution {
  readonly id: string
  readonly label: string
  readonly defaultOpen: boolean
  /**
   * The panel lies over the whole map. Beside a panel that takes map targets
   * and starts open it starts closed, so that the map is seen; it is opened
   * from Tools or by the scene's guide.
   */
  readonly overMap?: true
  /** The panel, mounted with the props the World surface passes to every surface panel. */
  readonly load: () => Promise<{ readonly default: Component<SurfacePanelProps> }>
  /**
   * Opt-in: while this panel is open, every map target click for a controller
   * of the panel's own plugin goes to the `onMapTarget` it connects, and the
   * generic surface never sends one itself; other plugins' controllers keep
   * their generic targeting. The panel may also connect `previewMapTarget`,
   * which then answers the hover preview for its controllers.
   */
  readonly mapTargets?: true
  /**
   * Opt-in: while this panel is open, the World key router delivers keys to
   * the `onKey` it connects, whatever element inside the World has focus.
   */
  readonly keymap?: true
}

/** Map gestures a plugin switches off, never inferred; every other gesture stays on. */
export interface PluginMapInteraction {
  readonly doubleClickZoom?: false
  /** Keyboard panning and zooming of the map canvas. */
  readonly keyboard?: false
  readonly boxZoom?: false
}

/** Start-state hints for the World surface; the operator may change the layout afterwards. */
export interface PluginSurfaceLayout {
  readonly railCollapsed?: true
}

/**
 * What a plugin contributes to the embed bundle alone (panels drawn with OpenBridge): each plugin exports it from
 * plugins/<plugin>/ui/embed.ts and ui/embed/plugin-embed-loader.ts loads it, so nothing the main app loads reaches it.
 */
export interface PluginEmbedContribution {
  /** The panel a display's element faceplate shows for this plugin's elements (proposal, controls, resets); World places it, the plugin implements it. */
  readonly elementActions?: () => Promise<{ readonly default: Component<PluginElementActionsProps> }>
  /** Reads what a drawing in the display window marks on an object's items; the drawing asks every few seconds while shown. */
  readonly elementMarks?: () => Promise<{ readonly read: (sceneId: SceneId, objectId: ObjectId) => Promise<PluginElementMarks> }>
}

/** What a plugin's element-actions panel is mounted with: the element a display's faceplate shows. */
export interface PluginElementActionsProps {
  /** The scene its panel calls (controls, validation, writes, resets, proposals, signal reads). */
  readonly sceneId: SceneId
  readonly objectId: ObjectId
  /** The declared element id (a topology node's `element`, or its id). */
  readonly elementId: string
  /** The display's samples are FROZEN (none for over 5 s, or failing): every control is disabled meanwhile (W8.1). */
  readonly frozen: boolean
  /** Pinned as an overlay: a monitoring overlay offers no command at a glance, its controls fold (W3.3). */
  readonly pinned: boolean
  /** The faceplate at rest is short of room: while no proposal waits its controls fold too, so its readings show (W3.2). */
  readonly short: boolean
}

/**
 * What a drawing marks on its items for a plugin's object (W3.6): the elements with a pending proposal, the one that
 * lapses first first, each carrying OpenBridge's command request badge (`ai`: an AI agent proposed it) and its
 * magnifier at rest.
 */
export interface PluginElementMarks {
  readonly pending: ReadonlyArray<{ readonly element: string; readonly ai: boolean }>
}

/** What a plugin's display-window tools are mounted with: the scene and the object whose display the window shows. */
export interface PluginWindowToolsProps {
  readonly sceneId: SceneId
  /** The object whose display the window shows, as the page holds it now. */
  readonly object: OperationalObject
  /** Opens a subject's World default (displays/default) after the window's current display; Back returns to it. */
  readonly openDisplay: (subject: string) => void
  /** This screen plays the scene's controller (a controller-class role, or a scene that declares no roles): only then do tools that order the scene show. */
  readonly controller: boolean
  /** Opens the scene's Assistant room beside the page; null where the Host offers none on this page. */
  readonly openAssistant: (() => void) | null
  /** The procedures the object's active runs run. */
  readonly runningProcedures: ReadonlyArray<ProcedureId>
  /** Opens one of the object's procedures in the procedure window, in front of the display window. */
  readonly openProcedure: (procedureId: ProcedureId) => void
  /**
   * The room the header gives the tools: all they need ('wide'); short of it ('short'), where their labels give way
   * to their icons; or none ('folded', the window's narrow widths), where they keep their chips and give the rest to
   * the window's More menu.
   */
  readonly room: 'wide' | 'short' | 'folded'
  /** Gives the window the items its More menu lists while the tools are folded, null takes them back; each item calls `done` first, which closes the menu. */
  readonly menu: (items: Snippet<[done: () => void]> | null) => void
  /** The page is out of sight (an external screen at rate 0): the tools ask the scene nothing until it is false again. */
  readonly paused: boolean
  /** Something the display opened covers its picture (a component's 3D model): what the tools lay over the picture gives way until it is false again. */
  readonly covered: boolean
}

/** Whether somebody rides along in a vehicle or sits down to drive it. */
export type InsideAs = 'ride' | 'drive'
/** What the view from inside a vehicle is mounted with, on a page that shows nothing else (ui/surface-route.ts). */
export interface PluginInsideViewProps {
  readonly sceneId: SceneId
  /** The vehicle, as the page holds it now. */
  readonly object: OperationalObject
  readonly as: InsideAs
  /** The newest `plugin.data.changed` revision of the plugin. */
  readonly dataRevision: number
}

export interface PluginUiContribution {
  readonly surfacePanels: ReadonlyArray<PluginSurfacePanelContribution>
  readonly mapInteraction?: PluginMapInteraction
  readonly surfaceLayout?: PluginSurfaceLayout
  /**
   * Tools the generic display window shows in its header beside a display of this plugin's object (actions, logs,
   * pending proposals, status): main-app components, so never OpenBridge (that is PluginEmbedContribution's).
   */
  readonly windowTools?: () => Promise<{ readonly default: Component<PluginWindowToolsProps> }>
  /** The view from inside this plugin's vehicles, filling a page of its own: the addresses `ride:<id>` and `drive:<id>`. */
  readonly insideView?: {
    readonly offers: (object: OperationalObject) => boolean
    readonly load: () => Promise<{ readonly default: Component<PluginInsideViewProps> }>
  }
  /** A press on one of this plugin's objects (its map icon or rail row) that orders nothing opens its display in the display window, where the scene observes it. */
  readonly displayOnPress?: true
  /**
   * This plugin's alerts sound as a control room's annunciator sounds them, while they are unacknowledged news
   * (features/displays/alerts/audible.ts): every page that shows the scene knows it, one page of a browser sounds it, and
   * each shows a toggle that mutes it in that browser. A plugin without it sounds nothing.
   */
  readonly audibleAlarms?: true
}

/** Plugin-owned inputs to shared procedure observation queries. The generic UI
 * discovers these operations through the target object's owning plugin. */
export interface PluginProcedureContribution {
  /** The procedure source written for this plugin's units: their window asks for it, and a start for one of them or a read in their scene that names no source means it. */
  readonly sourceId: string
  readonly scopeIdForObject: (object: OperationalObject) => string | null
  /** The declared Capability must return PluginProcedureSignalReadResult. */
  readonly signalReadQuery: (scopeId: string, tags: ReadonlyArray<ProcedureTag>) => PluginProcedureQuery
  /** The declared Capability must return PluginProcedureTagValidationResult. */
  readonly tagValidationQuery: (scopeId: string, tags: ReadonlyArray<ProcedureTag>) => PluginProcedureQuery
  /** The declared Capability must return PluginProcedureAssessmentResult. */
  readonly assessmentsQuery: (scopeId: string, assessmentIds: ReadonlyArray<string>) => PluginProcedureQuery
}

export interface PluginProcedureQuery {
  readonly capabilityId: string
  readonly input: unknown
}

/** Shared wire observations, validated by the generic procedure client. Plugin
 * Capabilities may add engineering evidence, but must retain these semantics. */
export interface PluginProcedureSignalObservation {
  readonly signal: { readonly unit: string; readonly tagId?: string; readonly label?: string; readonly path?: string }
  readonly variable: { readonly value: number | boolean; readonly unit?: string; readonly path?: string }
  readonly quality?: { readonly status: string }
  readonly valueView?: {
    readonly status: 'native' | 'converted' | 'unavailable'
    readonly value: number | boolean
    readonly unit: string
    readonly requestedUnit: string
    readonly reason?: string
  }
  readonly comparison?: { readonly operator: string; readonly value: number | boolean; readonly matches?: boolean }
}

export interface PluginProcedureSignalReadResult {
  /** One acquisition frame applies to every signal row in this same-scope batch. */
  readonly evidence?: {
    readonly evidenceKind: 'instrument' | 'engineering-diagnostic'
    readonly simulationTime: string
    readonly provenance: string
    readonly modelRef?: string
    readonly modelDigest?: string
    readonly automationRef?: string
    readonly automationDigest?: string
  }
  readonly signals: ReadonlyArray<PluginProcedureSignalObservation>
}

export interface PluginProcedureTagValidation {
  readonly id: string
  readonly status: 'resolved' | 'resolved-with-warnings' | 'missing'
  readonly signal?: Record<string, unknown>
  /** The declared element (its observation declaration's id) a resolved tag is measured on, where it names one: the tag opens its default. */
  readonly measuredOn?: string
  readonly warnings: ReadonlyArray<string>
}

export interface PluginProcedureTagValidationResult {
  readonly tags: ReadonlyArray<PluginProcedureTagValidation>
}

export interface PluginProcedureAssessmentResult {
  readonly assessments: ReadonlyArray<{
    readonly id: string
    readonly title: string
    readonly status: 'satisfied' | 'challenged' | 'unknown'
    readonly reason?: string
    readonly basis?: { readonly qualification: string }
    readonly signalsRead: ReadonlyArray<PluginProcedureSignalObservation>
    readonly simTimeMs?: number
    readonly modelRef?: string
    readonly modelDigest?: string
  }>
}

/** Role wording a role-aware plugin may supply: one plain line saying what a
 * role commands in this plugin's configuration, e.g. "commands 4 units". The
 * role bar's add menu shows it. */
export interface PluginRoleContribution {
  readonly commandsLine: (roleId: string, pluginConfig: unknown) => string | null
}

/** The browser-safe projection of a World plugin. It contains only contributions
 * used by the generic World UI and may be loaded without runtime, compilation,
 * persistence, or build-time dependencies. */
export interface WorldPluginView {
  readonly descriptor: WorldPluginDescriptor
  readonly runtime?: PluginRuntimeContribution
  readonly referenceData?: Pick<PluginReferenceDataContribution, 'datasetIds'>
  readonly presentation: PluginPresentationContribution
  readonly creation?: PluginCreationContribution
  readonly targeting?: PluginTargetingContribution
  readonly ui?: PluginUiContribution
  readonly procedures?: PluginProcedureContribution
  readonly roles?: PluginRoleContribution
  readonly physicalScenes?: {
    /** The object as a scene page's reads carry it (pageObjectsOf): what
     * `describe` needs, without retained material that only `load` reads. */
    readonly pageObject: (object: OperationalObject) => OperationalObject
    /** Describe a page-form object among the page's objects, without the retained material. */
    readonly describe: (object: OperationalObject, objects: ReadonlyArray<OperationalObject>) => PluginPhysicalSceneDescriptor | null
    /** Admit external/retained input and return a validated scene: `retained`
     * reads the object as the scene holds it. Generic rendering and its private
     * workers consume this projection as owned data. */
    readonly load: (object: OperationalObject, retained: () => Promise<OperationalObject>) => Promise<PluginPhysicalScene>
  }
}

/** Compile-time operational correspondence, owned by the target plugin. */
export interface PluginPhysicalTargetDescription {
  readonly objectId: string
  readonly modelRef: string
  /** A physical layout is admitted by the digest of what it reads here (physical-targets.ts), not by the model's whole digest. */
  /** kind: what the subject is in its owner's model (a process component's kind, a grid bus or branch, ...). */
  readonly subjects: ReadonlyArray<{ readonly id: string; readonly label: string; readonly kind: string; readonly location?: readonly [number, number] }>
  /** Exact graph edges, independently selectable by a physical Design. The
   * owning plugin supplies endpoint identities; layouts cannot invent links. */
  readonly connections?: ReadonlyArray<{
    readonly id: string; readonly label: string; readonly kind: string
    readonly from: { readonly subjectId: string; readonly port: string }
    readonly to: { readonly subjectId: string; readonly port: string }
  }>
}

/** Complete server-side plugin definition. World plugin views are projections of
 * this contract, never partial World plugins with fabricated schemas. */
export interface WorldPlugin extends WorldPluginView {
  /** Owner-declared object references in a complete canonical object (not arbitrary text). */
  readonly inspectionReferences: (object: OperationalObject) => ReadonlyArray<string>
  /** Refuses unsupported plugin data before a retained scene can connect or publish a snapshot. */
  readonly validateRetainedObjects?: (objects: ReadonlyArray<OperationalObject>) => void
  readonly sceneConfigSchema: z.ZodType
  /** The folders of components this plugin brings to the program's component library (packages/components, `read`). */
  readonly components?: ReadonlyArray<string>
  /** The roles it plays (packages/components, `Plugin.plays`), each stated once: what it calls a thing of it, and the
   *  schema it checks a thing's settings with (PluginRole). A part of a scene whose component has one of these roles is a
   *  thing of this plugin. A part no plugin plays is refused. */
  readonly plays?: Readonly<Record<string, PluginRole>>
  /** The schema it checks the conditions of a scene it owns with, in the form's words: each field is one (weather, the
   *  priorities of calls). Its conditions (`Plugin.conditions`) and what describe gives of each are read from it. */
  readonly conditions?: z.ZodType
  /** What else it answers about a scene. */
  readonly answers?: PluginAnswers
  /** Exact owner operations available before a scene, including plugins with no runtime. */
  readonly workspaceCapabilities?: ReadonlyArray<PluginWorkspaceCapability>
  readonly physicalTargets?: (object: OperationalObject) => PluginPhysicalTargetDescription | Promise<PluginPhysicalTargetDescription>
  /**
   * Opts this plugin into scenes whose scene declares roles; compiling a role
   * scene with any other plugin is refused (`role_scene_plugin_not_role_aware`).
   * A role-aware plugin accepts these obligations:
   * - its Capabilities are called only by a person holding a role, or by the
   *   Scene timeline; AI callers are refused before they reach it;
   * - its UI calls the scene through the World-direct client, which carries the
   *   screen's role set, never through the Host broker, which carries none;
   * - its scene-scoped UI state belongs to one perspective and is discarded when
   *   the screen's role set changes;
   * - it needs no other plugin that calls the scene without a role.
   * In a scene that declares sides, readers holding a role receive their role's
   * view of the one projection: objects and events filtered by audience,
   * scene state redacted, and runtime realtime messages limited to
   * `plugin.data.changed`. Plugin runtimes, interaction handlers, persistence and
   * the journal keep complete truth. A role-aware plugin therefore:
   * - writes an audience on every object it upserts;
   * - answers queries and refusals only within the stamped viewer's picture
   *   (`PluginRuntimeQuery.viewer`, `PluginCommandContext.viewer`), which core
   *   stamps from the caller's connection, never from input;
   * - keeps sided ids out of public objects;
   * - sets no `causedByCommandId` on an object or event whose audience is
   *   wider than the commanding side's view, since core sends a plugin's
   *   provenance as it is and a command id is that side's own;
   * - emits side-visible realtime messages only for public authoring changes.
   * Core refuses a plugin's emission whose object breaks the audience rules as
   * a whole, and reports it on that plugin Runtime's health, never to a caller.
   */
  readonly roleAware?: true
  /**
   * Checks this plugin's parsed scene configuration against the scene's
   * roles and sides (both empty when it declares none). Run when a scene
   * compiles; each issue is refused at its path within the configuration.
   */
  readonly validateSceneConfig?: (config: unknown, context: PluginSceneConfigContext) => ReadonlyArray<PluginSceneConfigIssue>
  /**
   * Operator roles this role-aware plugin derives from its parsed scene
   * configuration, such as one role per group of units. When a scene
   * declares roles, compile adds them after the declared ones; a scene
   * without roles is open mode and gets none. Controller roles stay
   * declared: compile refuses a derived controller role
   * (`derived_role_not_operator`), an id that repeats a declared role or
   * another derived one (`duplicate_role`), and a role that breaks the role
   * schema or, after `validateSceneConfig`, the rules of what a role sees
   * (`derived_role_invalid`), each at the plugin's configuration. Derived roles
   * then count as declared everywhere: `validateSceneConfig` receives
   * them, a declared preset may bundle them, the role dialog lists them,
   * screens hold them and core stamps them on viewers. To be bundled in a
   * preset, a derived role must be a thing a person may play (a dispatch
   * group): a scene's preset plays its roles or such things, no other.
   */
  readonly sceneRoles?: (config: unknown, context: PluginSceneRolesContext) => ReadonlyArray<SceneRole>
  readonly guide?: PluginSceneGuide
  readonly recording?: PluginRecordingContribution
  readonly knowledge?: PluginKnowledgeContribution
  readonly referenceData?: PluginReferenceDataContribution
  readonly scene?: PluginSceneSupport
  readonly interactions?: PluginInteractionContribution
  readonly observation?: PluginObservationContribution
}

/** What a plugin derives its roles against: the scene's sides, empty when it declares none. */
export interface PluginSceneRolesContext {
  readonly sides: ReadonlyArray<SceneSide>
}

/** The declarations a plugin's configuration is checked against. */
export interface PluginSceneConfigContext {
  /** The declared roles, then the roles every active plugin derives (`WorldPlugin.sceneRoles`). */
  readonly roles: ReadonlyArray<SceneRole>
  readonly sides: ReadonlyArray<SceneSide>
}

export interface PluginSceneConfigIssue {
  /** Within the plugin's configuration. */
  readonly path: ReadonlyArray<string | number>
  readonly message: string
  /** A refusal code callers can tell apart, when the issue has one. */
  readonly code?: string
}

export const emptyPluginSceneConfigSchema = z.object({}).strict()

export const createWorldPluginDescriptor = (config: {
  readonly id: string
  readonly version: string
  readonly name: string
  readonly description: string
  readonly contributions: ReadonlyArray<string>
}): WorldPluginDescriptor => pluginDescriptorSchema.parse({
  schemaVersion: '1.0.0',
  id: config.id,
  moduleId: 'world',
  version: config.version,
  name: config.name,
  description: config.description,
  platformVersionRange: '^1.0.0',
  dependencies: [],
  contributions: config.contributions.map(kind => ({ kind })),
}) as WorldPluginDescriptor
