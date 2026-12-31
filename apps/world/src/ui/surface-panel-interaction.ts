import type { ObjectId, OperationalObject } from '../core/model/index.ts'
import type { ActivePluginViews } from '../core/plugins/active-views.ts'
import type { PluginSurfacePanelContribution, PluginTargetContext, WorldPluginView } from '../core/plugins/protocol.ts'
import type { MapCover, MapPrompt, MapTargeting, SurfacePanelInteraction } from '../core/plugins/surface-panel.ts'
import type { CameraInteraction } from './map/map-camera.ts'

/** A panel's prompt, refused unless it has one or two options, each with a label. */
export const assertMapPrompt = (panelId: string, prompt: MapPrompt): MapPrompt => {
  if (prompt.options.length < 1 || prompt.options.length > 2) throw new Error(`Surface panel ${panelId} showed a map prompt with ${prompt.options.length} options; a prompt has one or two`)
  const unlabelled = prompt.options.findIndex(option => option.label.trim().length === 0)
  if (unlabelled >= 0) throw new Error(`Surface panel ${panelId} showed a map prompt whose option ${unlabelled + 1} has no label`)
  return prompt
}

/** The most tags one map targeting shows; a panel tags the nearest few of its targets. */
export const mapTargetingMaxTags = 8

/** A panel's targeting, refused beyond eight tags, with a target twice or as `from`, with an empty tag, or with a refused target untagged. */
export const assertMapTargeting = (panelId: string, targeting: MapTargeting): MapTargeting => {
  const refuse = (reason: string): never => { throw new Error(`Surface panel ${panelId} showed a map targeting from ${targeting.from} ${reason}`) }
  const tags = targeting.targets.filter(target => target.tag !== undefined).length
  if (tags > mapTargetingMaxTags) refuse(`with ${tags} tags; at most ${mapTargetingMaxTags} are shown`)
  const ids = new Set<ObjectId>()
  for (const target of targeting.targets) {
    if (target.id === targeting.from) refuse('that targets its own object')
    if (ids.has(target.id)) refuse(`that marks ${target.id} twice`)
    if (target.tag !== undefined && target.tag.trim().length === 0) refuse(`whose target ${target.id} has an empty tag`)
    if (target.tone === 'refused' && target.tag === undefined) refuse(`whose refused target ${target.id} has no tag`)
    ids.add(target.id)
  }
  return targeting
}

export const noMapCover: MapCover = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 })

const coverEdges = ['top', 'right', 'bottom', 'left'] as const

/** A panel's report, refused when an edge is not a finite, non-negative length. */
export const assertMapCover = (panelId: string, cover: MapCover): MapCover => {
  const wrong = coverEdges.filter(edge => !Number.isFinite(cover[edge]) || cover[edge] < 0)
  if (wrong.length > 0) throw new Error(`Surface panel ${panelId} reported a map cover that is no length: ${wrong.map(edge => `${edge} ${cover[edge]}`).join(', ')}`)
  return cover
}

/**
 * The map camera's padding: per edge, the farthest any open panel reaches
 * over the map, so the camera centres and fits within the part left clear.
 */
export const cameraPaddingFor = (covers: ReadonlyArray<MapCover>): MapCover => ({
  top: Math.max(0, ...covers.map(cover => cover.top)),
  right: Math.max(0, ...covers.map(cover => cover.right)),
  bottom: Math.max(0, ...covers.map(cover => cover.bottom)),
  left: Math.max(0, ...covers.map(cover => cover.left)),
})

/** A panel connects the handlers its contribution declares, and only those. */
export const assertPanelInteraction = (panel: PluginSurfacePanelContribution, interaction: SurfacePanelInteraction): void => {
  if ((panel.mapTargets === true) !== (interaction.onMapTarget !== undefined)) {
    throw new Error(`Surface panel ${panel.id} ${panel.mapTargets ? 'declares map targets but connects no onMapTarget' : 'connects onMapTarget without declaring map targets'}`)
  }
  if (interaction.previewMapTarget !== undefined && panel.mapTargets !== true) {
    throw new Error(`Surface panel ${panel.id} connects previewMapTarget without declaring map targets`)
  }
  if ((panel.keymap === true) !== (interaction.onKey !== undefined)) {
    throw new Error(`Surface panel ${panel.id} ${panel.keymap ? 'declares a keymap but connects no onKey' : 'connects onKey without declaring a keymap'}`)
  }
}

/**
 * The plugin panels a scene page offers. The scene page offers them all, and
 * one that lies over the whole map (`overMap`) starts closed there while a
 * panel that takes map targets starts open: that one is played on the map. The
 * map shown alone (a screen's map surface, `surface-route.ts`) offers none.
 *
 * One exception: the map alone on another site's screen, while a person
 * operates it (`external-screen/greeting.ts`, `use`). That map is the only
 * place its site shows the scene's map, so a click on a plugin's map feature (a
 * power line, a generator) opens the feature's panel there as it does on the
 * scene page. Each panel starts closed, whatever its `defaultOpen`: the screen
 * stays the map until such a click, and is the map alone again when the
 * person stops. A panel that takes map targets stays out, because the map
 * alone routes no orders (`map-target-routing.ts`, `mapAloneClicks`).
 */
export const surfacePanelsOffered = (
  panels: ReadonlyArray<PluginSurfacePanelContribution>,
  page: { readonly mapAlone: boolean; readonly operatedScreen: boolean },
): ReadonlyArray<PluginSurfacePanelContribution> => {
  if (!page.mapAlone) {
    if (!panels.some(panel => panel.mapTargets === true && panel.defaultOpen) || !panels.some(panel => panel.overMap === true && panel.defaultOpen)) return panels
    return panels.map(panel => panel.overMap === true ? { ...panel, defaultOpen: false } : panel)
  }
  if (!page.operatedScreen) return []
  return panels.filter(panel => panel.mapTargets !== true).map(panel => ({ ...panel, defaultOpen: false }))
}

/** The open panel that declares the hook, if any; active plugin views admit at most one per hook. */
export const openPanelDeclaring = (
  panels: ReadonlyArray<PluginSurfacePanelContribution>,
  isOpen: (panel: PluginSurfacePanelContribution) => boolean,
  hook: 'mapTargets' | 'keymap',
): PluginSurfacePanelContribution | null =>
  panels.find(panel => panel[hook] === true && isOpen(panel)) ?? null

/**
 * The plugin that contributes a surface panel, found by the panel's id: the
 * route holds its active plugin views in deep state, whose proxies differ per
 * path, so the same panel reached through two paths is never the same object.
 */
export const surfacePanelPluginId = (plugins: ReadonlyArray<WorldPluginView>, panel: PluginSurfacePanelContribution): string => {
  const owner = plugins.find(plugin => plugin.ui?.surfacePanels.some(candidate => candidate.id === panel.id) === true)
  if (!owner) throw new Error(`Surface panel ${panel.id} belongs to no active plugin`)
  return owner.descriptor.id
}

/**
 * The controller a screen starts with selected, at join and after a role
 * switch: the first one it may command, unless an open panel takes map
 * targets. That panel owns the selection, which then starts empty and moves
 * only by the operator or the panel.
 */
export const startingControllerId = (
  objects: ReadonlyArray<OperationalObject>,
  plugin: Pick<ActivePluginViews, 'targeting' | 'surfacePanels'>,
  context: PluginTargetContext,
  isOpen: (panel: PluginSurfacePanelContribution) => boolean,
): ObjectId | null => {
  if (openPanelDeclaring(plugin.surfacePanels, isOpen, 'mapTargets') !== null) return null
  return objects.find(object => plugin.targeting?.isController(object, context) === true)?.id ?? null
}

/** The camera gestures the map keeps on: each is off only when an active plugin switches it off. */
export const mapCameraInteractionFor = (plugins: ReadonlyArray<WorldPluginView>): CameraInteraction => {
  const declared = plugins.flatMap(plugin => plugin.ui?.mapInteraction ? [plugin.ui.mapInteraction] : [])
  return {
    doubleClickZoom: !declared.some(interaction => interaction.doubleClickZoom === false),
    keyboard: !declared.some(interaction => interaction.keyboard === false),
    boxZoom: !declared.some(interaction => interaction.boxZoom === false),
  }
}

/** Whether the surface starts with the control rail collapsed. */
export const railStartsCollapsed = (plugins: ReadonlyArray<WorldPluginView>): boolean =>
  plugins.some(plugin => plugin.ui?.surfaceLayout?.railCollapsed === true)

/**
 * Whether a surface panel is open: what this tab chose for it, else the
 * panel's declared `defaultOpen`. A panel the tab never touched opens as its
 * Plugin declares, so a plugin whose only list and map-target handler is its
 * panel (Fieldwork) is usable without first finding it under the rail's Tools.
 */
export const surfacePanelIsOpen = (panel: Pick<PluginSurfacePanelContribution, 'id' | 'defaultOpen'>, chosen: Readonly<Record<string, boolean>>): boolean =>
  chosen[panel.id] ?? panel.defaultOpen

/**
 * Whether a press on a panel's toggle must leave the panel open: the open
 * map-target panel stays while it arms an order, which it shows by its
 * targeting. Hidden, it would leave the order armed with nothing to show or
 * cancel it.
 */
export const armedPanelStays = (
  panelId: string,
  openMapTargetPanel: Pick<PluginSurfacePanelContribution, 'id'> | null,
  targetings: Readonly<Record<string, MapTargeting | null>>,
): boolean => openMapTargetPanel?.id === panelId && targetings[panelId] != null
