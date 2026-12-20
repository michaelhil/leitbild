import { describe, expect, test } from 'bun:test'
import { RESERVED_WORKSPACE, newWorkspaceId } from '@leitbild/contracts'
import { EXTERNAL_SCENE_ID_PATTERN, SCREEN_PARENT_SOURCES, frameAncestorsFor, isScreenParentOrigin } from '../src/core/external-screens.ts'

const reserved = `/workspaces/${RESERVED_WORKSPACE.id}/world`
const scene = `scene-ext-${'a2'.repeat(13)}`
const open = "frame-ancestors 'self' https://synergon.mightwork.ai http://127.0.0.1:* http://localhost:*"

describe('framing of external screens', () => {
  test('only the reserved Workspace\'s external scene pages and their display pages may be framed by the listed sites', () => {
    expect(frameAncestorsFor(`${reserved}/scenes/${scene}`)).toBe(open)
    expect(frameAncestorsFor(`${reserved}/embed/vignette`)).toBe(open)
    expect(frameAncestorsFor(`${reserved}/embed/dashboard`)).toBe(open)
    for (const pathname of [
      `${reserved}/scenes/scene-${crypto.randomUUID()}`,
      `${reserved}/scenes/scene-ext-${'a'.repeat(25)}`,
      `${reserved}/scenes/scene-ext-${'a'.repeat(27)}`,
      `${reserved}/scenes/scene-ext-${'A'.repeat(26)}`,
      `${reserved}/scenes/${scene}/`,
      `${reserved}`,
      `/workspaces/${newWorkspaceId()}/world/scenes/${scene}`,
      `/workspaces/${newWorkspaceId()}/world/embed/vignette`,
      `/api/workspaces/${RESERVED_WORKSPACE.id}/world/live-surfaces`,
      '/workspaces', '/', '/map/style.json',
    ]) expect(frameAncestorsFor(pathname)).toBe("frame-ancestors 'self'")
  })

  test('a parent is greeted only when its origin matches a listed source', () => {
    expect(SCREEN_PARENT_SOURCES).toEqual(['https://synergon.mightwork.ai', 'http://127.0.0.1:*', 'http://localhost:*'])
    for (const origin of ['https://synergon.mightwork.ai', 'http://127.0.0.1:4173', 'http://localhost:4173', 'http://localhost:43100', 'http://127.0.0.1']) {
      expect(isScreenParentOrigin(origin)).toBe(true)
    }
    for (const origin of [
      'http://synergon.mightwork.ai', 'https://synergon.mightwork.ai:8443', 'https://evil.synergon.mightwork.ai', 'https://synergon.mightwork.ai.evil.example',
      'https://127.0.0.1:4173', 'http://[::1]:4173', 'http://127.0.0.2:4173', 'https://leitbild.app', 'null', '', '*',
      'https://synergon.mightwork.ai/', 'http://localhost:4173/path',
    ]) expect(isScreenParentOrigin(origin)).toBe(false)
  })

  test('an external scene id is scene-ext- and 26 base32 characters', () => {
    expect(EXTERNAL_SCENE_ID_PATTERN.test(scene)).toBe(true)
    expect(EXTERNAL_SCENE_ID_PATTERN.test('scene-ext-o4rixhaipecaxyubndzqtwzkax')).toBe(true)
    for (const id of [`scene-ext-${'a'.repeat(25)}`, `scene-ext-${'1'.repeat(26)}`, `scene-ext-${'a'.repeat(26)}x`, `xrun-ext-${'a'.repeat(26)}`]) expect(EXTERNAL_SCENE_ID_PATTERN.test(id)).toBe(false)
  })
})
