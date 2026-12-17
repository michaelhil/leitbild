import { join } from 'node:path'
import { workspaceIdSchema, type WorkspaceId } from '@leitbild/contracts'

export interface WorldWorkspacePaths {
  readonly workspaceRoot: string
  readonly root: string
  readonly marker: string
  /** The stored scenes, one folder each (core/scenes/stored.ts). */
  readonly scenes: string
}

export const worldWorkspacePaths = (
  dataDir: string,
  workspaceId: WorkspaceId,
): WorldWorkspacePaths => {
  const parsedId = workspaceIdSchema.parse(workspaceId)
  const workspaceRoot = join(dataDir, 'workspaces', parsedId)
  const root = join(workspaceRoot, 'world')
  return {
    workspaceRoot,
    root,
    marker: join(root, 'workspace.json'),
    scenes: join(root, 'scenes'),
  }
}
