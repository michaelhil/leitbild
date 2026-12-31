import type { GeoJsonPoint, IsoTimestamp, ObjectId, OperationalObject, SceneId, SceneRoles } from '../model/index.ts'
import type { MarksMoved } from './moving-marks.ts'
import type { PluginMapTarget, PluginTargetPreview } from './protocol.ts'

// What a plugin's surface panel is written against. Types only, and none names a browser type, so plugin code that lays
// a panel out, answers its keys or reads its roles can be typechecked and run without a page. The pages take them from here.

/** The part of the map a page shows. */
export interface MapView {
  /** The camera's centre: the centre of the part of the map its padding leaves clear. */
  readonly center: readonly [number, number]
  readonly bounds: readonly [number, number, number, number]
  readonly zoom: number
  /** Degrees clockwise from north up. */
  readonly bearing: number
}
/** Where a panel or display asks the map camera to go: a point to centre on, or [south-west, north-east] corners to fit. */
export type MapFocusTarget =
  | { readonly kind: 'point'; readonly center: readonly [number, number] }
  | { readonly kind: 'bounds'; readonly bounds: readonly [readonly [number, number], readonly [number, number]] }
  | { readonly kind: 'view'; readonly center: readonly [number, number]; readonly zoom: number; readonly bearing: number }

/**
 * A key as the World key router hands it to the open surface panel. It names
 * no browser type, so plugin code that answers keys can be typechecked and run
 * without a DOM.
 */
export interface PanelKey {
  /** `KeyboardEvent.key`, e.g. "Enter", "ArrowDown", "n", "E". */
  readonly key: string
  /** `KeyboardEvent.code`, the physical key, e.g. "KeyN", "Digit1", "BracketLeft". */
  readonly code: string
  readonly shift: boolean
}

/** How far a panel reaches over the map from each edge, in CSS pixels. */
export interface MapCover {
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly left: number
}

/** The role set a screen plays in a scene that declares roles, with the scene's declaration. */
export interface PanelRoleSet {
  readonly declaration: SceneRoles
  readonly roleIds: ReadonlyArray<string>
}

/**
 * What a mounted surface panel lends the World surface. A panel connects
 * exactly the handlers its contribution declares: `onMapTarget` with
 * `mapTargets`, `onKey` with `keymap`; `previewMapTarget` is optional and
 * only with `mapTargets`.
 */
export interface SurfacePanelInteraction {
  /**
   * Every map target click while a controller of the panel's own plugin is
   * selected; the surface never sends one itself. A controller of another
   * Plugin keeps that plugin's generic targeting and never reaches the panel.
   */
  readonly onMapTarget?: (controllerId: ObjectId, target: PluginMapTarget) => void
  /**
   * The hover preview of a target for such a controller: verb and ETA, or
   * the refusal, answered synchronously from what the panel already holds
   * (its recommendation cache). It replaces the plugin's describeTarget for
   * those controllers; null shows no preview.
   */
  readonly previewMapTarget?: (controllerId: ObjectId, target: PluginMapTarget) => PluginTargetPreview | null
  /** A key the World key router let through; true when the panel handled it. */
  readonly onKey?: (key: PanelKey) => boolean
}

/** One button of a map prompt; a warning one names work it drops, e.g. "Now (drops C-3 · P3)". */
export interface MapPromptOption {
  readonly label: string
  readonly tone?: 'default' | 'warning'
  readonly onConfirm: () => void
}

/**
 * A prompt a map-target panel shows at a point on the map, such as "Move
 * here" after a tap on open ground, or "After current job" and "Now (drops
 * …)" for a busy unit: one or two buttons, in the order given. The map draws
 * them offset above or beside the point, never under it, so the finger or
 * pointer that made the tap does not land on one; a tap on a button confirms
 * it. A tap anywhere else on the map, the prompt's × or Esc dismisses it
 * without confirming: the surface drops the prompt and calls `onDismiss`
 * once, and the panel forgets it, so it never shows that prompt again. A
 * prompt the panel replaces or clears itself is not dismissed.
 */
export interface MapPrompt {
  readonly point: GeoJsonPoint
  readonly options: ReadonlyArray<MapPromptOption>
  readonly onDismiss: () => void
}

/**
 * One target a selected controller marks. A valid target gets a green
 * halo, an assigned target gets a red one, and both remain pickable.
 * A refused target gets a neutral ring and a tag explaining the refusal.
 */
export type MapTargetingTone = 'valid' | 'assigned' | 'refused'

export interface MapTargetingTarget {
  readonly id: ObjectId
  /** Worded when given; a refused target always has one, a valid one only among the nearest. */
  readonly tag?: string
  readonly tone?: MapTargetingTone
}

/**
 * What a map-target panel shows on the map while it arms an order for one
 * of its objects, `from`: each target gets a halo, tagged or not
 * (`MapTargetingTarget`), and a line runs from `from` to a mouse pointer
 * (never to a finger, which has none between taps). Once `complete`,
 * `targets` lists the valid and assigned targets, and every other object is
 * dimmed. Until then (the panel is
 * still reading them) nothing is dimmed. The map only draws it; clicks route
 * as always (`map-target-routing.ts`), a tap on a tag is a tap on its
 * target except where the tag lies over another icon, which then takes the
 * tap, and a tap on a stack of icons offers its valid and assigned targets.
 */
export interface MapTargeting {
  readonly from: ObjectId
  readonly targets: ReadonlyArray<MapTargetingTarget>
  readonly complete: boolean
}

/** The props the World surface passes to every surface panel. */
export interface SurfacePanelProps {
  readonly sceneId: SceneId
  /** The screen's projection: for a role, its own view of the scene. */
  readonly objects: ReadonlyArray<OperationalObject>
  readonly mapView: MapView | null
  /** The newest `plugin.data.changed` revision of the panel's plugin (the panel id's first segment). */
  readonly dataRevision: number
  readonly selectedItemId: string | null
  readonly onSelectItem: (itemId: string | null) => void
  readonly onClose: () => void
  readonly onFocusMap: (target: MapFocusTarget) => void
  /** Simulation time now, read on demand; it stands still while the scene is paused. */
  readonly currentTime: () => IsoTimestamp | undefined
  /** The one selection the panel shares with the map. */
  readonly selectedObjectId: ObjectId | null
  /** Selects an object, on the map and for its orders, or clears the selection. */
  readonly onSelectObject: (objectId: ObjectId | null) => void
  /** Lends the declared handlers while the panel is mounted; returns their release. */
  readonly connectInteraction: (interaction: SurfacePanelInteraction) => () => void
  /** False while the World window lacks focus, so no key can reach the panel. */
  readonly keysActive: boolean
  /** The role set this screen plays; null in a scene that declares no roles. A role switch remounts the panel. */
  readonly roleSet: PanelRoleSet | null
  /**
   * Reports how far the panel reaches over the map, from its observed size;
   * the map camera then centres and fits clear of it. Only open panels'
   * latest reports count.
   */
  readonly onMapCover: (cover: MapCover) => void
  /**
   * In a role scene, the roles this screen shows (the role dialog's See boxes;
   * every held role is shown); null in open mode. A display filter only: the
   * panel may hide its own plugin's objects of roles not shown, never anything
   * the scene's per-side visibility decides.
   */
  readonly seenRoleIds: ReadonlyArray<string> | null
  /**
   * Shows a prompt at a point on the map, or clears it with null. Only the
   * open map-target panel's latest prompt is shown; a panel clears its own
   * when it unmounts. When the operator dismisses it, the surface drops it
   * and calls its `onDismiss`.
   */
  readonly onMapPrompt: (prompt: MapPrompt | null) => void
  /**
   * Shows an armed order's targets on the map (`MapTargeting`), or clears
   * them with null. Only the open map-target panel's latest targeting is
   * drawn; a panel clears its own when it unmounts.
   */
  readonly onMapTargeting: (targeting: MapTargeting | null) => void
  /** Where the marks that move are, as last told (core/plugins/moving-marks.ts); null in a scene that has none. */
  readonly movingMarks: MarksMoved | null
  /** Where the panel shows the marks from near by (longitude, latitude), or null: none comes or goes there meanwhile. */
  readonly onWatchMarks: (at: readonly [number, number] | null) => void
}
