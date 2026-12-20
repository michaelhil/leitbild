import { sceneIdSchema, type SceneId } from '../core/model/index.ts'
import { workspaceIdSchema, type WorkspaceId } from '@leitbild/contracts'

export interface SceneRoute {
  readonly mode: 'scene'
  readonly workspaceId: WorkspaceId
  readonly sceneId: SceneId
  readonly canonicalPath: string
}

export type ControlSurfaceRoute =
  | { readonly mode: 'workspace-home'; readonly workspaceId: WorkspaceId; readonly canonicalPath: string }
  | SceneRoute

export const pathForWorkspace = (workspaceId: WorkspaceId): string =>
  `/workspaces/${encodeURIComponent(workspaceId)}/world`

export const pathForScene = (workspaceId: WorkspaceId, sceneId: SceneId): string =>
  `${pathForWorkspace(workspaceId)}/scenes/${encodeURIComponent(sceneId)}`

export const parseControlSurfaceRoute = (pathname: string): ControlSurfaceRoute => {
  const workspaceMatch = pathname.match(/^\/workspaces\/([^/]+)\/world\/?$/)
  if (workspaceMatch) {
    const workspaceId = workspaceIdSchema.parse(decodeURIComponent(workspaceMatch[1] ?? ''))
    return { mode: 'workspace-home', workspaceId, canonicalPath: pathForWorkspace(workspaceId) }
  }
  const sceneMatch = pathname.match(/^\/workspaces\/([^/]+)\/world\/scenes\/([^/]+)\/?$/)
  if (!sceneMatch) throw new Error('route must identify a Workspace or scene')
  const workspaceId = workspaceIdSchema.parse(decodeURIComponent(sceneMatch[1] ?? ''))
  const sceneId = sceneIdSchema.parse(decodeURIComponent(sceneMatch[2] ?? ''))
  return {
    mode: 'scene',
    workspaceId,
    sceneId,
    canonicalPath: pathForScene(workspaceId, sceneId),
  }
}
