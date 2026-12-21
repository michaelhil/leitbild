import { sceneIdSchema, type SceneId } from '../core/model/index.ts'
import { workspaceIdSchema, type WorkspaceId } from '@leitbild/contracts'

export interface SceneRoute {
  readonly mode: 'scene'
  readonly workspaceId: WorkspaceId
  readonly sceneId: SceneId
  readonly canonicalPath: string
}

export type ControlSurfaceRoute = SceneRoute

export const pathForScene = (workspaceId: WorkspaceId, sceneId: SceneId): string =>
  `/workspaces/${encodeURIComponent(workspaceId)}/world/scenes/${encodeURIComponent(sceneId)}`

/** World's page is a session's page only: the Host's scene page (`/?scene=`) is where a person chooses a scene. */
export const parseControlSurfaceRoute = (pathname: string): ControlSurfaceRoute => {
  const sceneMatch = pathname.match(/^\/workspaces\/([^/]+)\/world\/scenes\/([^/]+)\/?$/)
  if (!sceneMatch) throw new Error('route must identify a session')
  const workspaceId = workspaceIdSchema.parse(decodeURIComponent(sceneMatch[1] ?? ''))
  const sceneId = sceneIdSchema.parse(decodeURIComponent(sceneMatch[2] ?? ''))
  return {
    mode: 'scene',
    workspaceId,
    sceneId,
    canonicalPath: pathForScene(workspaceId, sceneId),
  }
}
