import { describe, expect, test } from 'bun:test'
import { workspaceIdSchema } from '@leitbild/contracts'
import { sceneIdSchema } from '../src/core/model/index.ts'
import {
  pathForScene,
  pathForWorkspace,
  parseControlSurfaceRoute,
} from '../src/ui/scene-route.ts'

const workspaceId = workspaceIdSchema.parse('11111111-1111-4111-8111-111111111111')

describe('Scene route model', () => {
  test('uses Workspace-scoped opaque scene URLs', () => {
    const sceneId = sceneIdSchema.parse('scene-abc123')
    expect(pathForScene(workspaceId, sceneId))
      .toBe(`/workspaces/${workspaceId}/world/scenes/scene-abc123`)

    const route = parseControlSurfaceRoute(`/workspaces/${workspaceId}/world/scenes/scene-abc123`)
    expect(route).toEqual({
      mode: 'scene',
      workspaceId,
      sceneId,
      canonicalPath: `/workspaces/${workspaceId}/world/scenes/scene-abc123`,
    })
  })

  test('keeps the empty World route distinct from scenes', () => {
    expect(parseControlSurfaceRoute(`/workspaces/${workspaceId}/world`)).toEqual({
      mode: 'workspace-home',
      workspaceId,
      canonicalPath: `/workspaces/${workspaceId}/world`,
    })
    expect(pathForWorkspace(workspaceId)).toBe(`/workspaces/${workspaceId}/world`)
    expect(() => parseControlSurfaceRoute(`/workspaces/${workspaceId}/world/scenes/halden/new`)).toThrow()
  })

  test('rejects invalid Workspace, scene id, and route shapes', () => {
    expect(() => parseControlSurfaceRoute('/')).toThrow()
    expect(() => parseControlSurfaceRoute('/workspaces/not-a-workspace')).toThrow()
    expect(() => parseControlSurfaceRoute(`/workspaces/${workspaceId}/world/scenes/sandbox`)).toThrow()
    expect(() => parseControlSurfaceRoute(`/workspaces/${workspaceId}/world/scenes/scene-abc123/extra`))
      .toThrow('Workspace or scene')
  })
})
