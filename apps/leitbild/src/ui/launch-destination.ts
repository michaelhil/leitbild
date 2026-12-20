// Canonical Workspace URLs. Identity is in the path; the query only selects
// what the Workspace shell shows (`world` scene, `agents` conversation), which
// `surface` of the scene fills its pane, and whether the window is a `screen`.

// The contract's surface parameter (`WORKSPACE_SURFACE_PARAMETER`). It is named
// here because the landing page builds its URLs with this file and loads no
// contract code; the test holds the two names together.
export const WORKSPACE_URL_SURFACE_PARAMETER = 'surface'
/** Marks the window as screen `<id>` of this browser's screen setup (screens/screen-setup.ts). */
export const WORKSPACE_SCREEN_PARAMETER = 'screen'

export interface CreatedResourceRef {
  readonly moduleId: string
  readonly type: string
  readonly id: string
}

export interface WorkspaceSelection {
  readonly world?: string | null
  /** One surface of the scene's page, a string its Module owns; written only beside the scene it is relative to. */
  readonly surface?: string | null
  readonly agents?: string | null
  readonly planning?: string | null
  readonly screen?: string | null
}

export const workspacePath = (workspaceId: string): string => `/workspaces/${encodeURIComponent(workspaceId)}`

export const workspaceUrl = (workspaceId: string, selection: WorkspaceSelection = {}): string => {
  const params = new URLSearchParams()
  if (selection.world) params.set('world', selection.world)
  if (selection.world && selection.surface) params.set(WORKSPACE_URL_SURFACE_PARAMETER, selection.surface)
  if (selection.agents) params.set('agents', selection.agents)
  if (selection.planning) params.set('planning', selection.planning)
  if (selection.screen) params.set(WORKSPACE_SCREEN_PARAMETER, selection.screen)
  return `${workspacePath(workspaceId)}${params.size > 0 ? `?${params}` : ''}`
}

/**
 * Where to go after a Capability created Resources: a created scene opens in the
 * World pane, a created conversation in the Agents pane, a created plan in
 * Planning. Without a created scene
 * the current scene stays; the current conversation stays only when no scene was
 * created (a new scene must not inherit another scene's conversation).
 */
export const launchDestination = (
  workspaceId: string,
  created: ReadonlyArray<CreatedResourceRef>,
  current: WorkspaceSelection = {},
): string => {
  const world = created.find(resource => resource.moduleId === 'world' && resource.type === 'world.scene')
  const agents = created.find(resource => resource.moduleId === 'agents' && resource.type === 'agents.room')
  const plan = created.find(resource => resource.moduleId === 'planning' && resource.type === 'planning.plan')
  return workspaceUrl(workspaceId, {
    world: plan ? null : world?.id ?? current.world ?? null,
    agents: agents?.id ?? (world || plan ? null : current.agents ?? null),
    planning: plan?.id ?? (world ? null : current.planning ?? null),
  })
}
