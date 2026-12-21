// What a scene's page shows in its left pane: the simulation, or the scene's plans
// (the "Simulation | Plans" switch in the scene's bar). The plans open on the
// Library for this scene. A switch changes only `planning` in the address, so
// the scene, its focus and surface and the Assistant stay, and the World frame
// keeps its document behind the plans.

export type SceneView = 'simulation' | 'plans'

/** The view a scene's page shows while `planning` holds what the address opens in Planning. */
export const sceneViewOf = (planning: string | null): SceneView => planning === null ? 'simulation' : 'plans'

/** The address of the scene's page at `href` showing `view`. */
export const sceneViewAddress = (href: string, view: SceneView): URL => {
  const url = new URL(href)
  if (view === 'plans') url.searchParams.set('planning', 'library')
  else url.searchParams.delete('planning')
  return url
}

/** The scene's More menu item at phone width, where the switch itself does not show: it switches to the other view. */
export const sceneViewMenuLabel = (shown: SceneView): string => shown === 'plans' ? 'Show the simulation' : 'Show plans'

/** At this width and below the scene's bar shows the More menu item instead of the switch (as ScenePage.svelte's stylesheet). */
export const SCENE_VIEW_SWITCH_NARROW = '(max-width: 760px)'
