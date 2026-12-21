import { describe, expect, test } from 'bun:test'
import { RESERVED_WORKSPACE, newWorkspaceId } from '@leitbild/contracts'
import { SCREEN_PARENT_SOURCES, SESSION_ID_PATTERN, frameAncestorsFor, isScreenParentOrigin } from '../src/core/external-screens.ts'

const reserved = `/workspaces/${RESERVED_WORKSPACE.id}/world`
const session = `scene-${crypto.randomUUID()}`
const open = "frame-ancestors 'self' https://synergon.mightwork.ai http://127.0.0.1:* http://localhost:*"

describe('framing of session pages', () => {
  test('every session page of the reserved Workspace, and the display pages it frames, may be framed by the listed sites; no other page', () => {
    expect(frameAncestorsFor(`${reserved}/scenes/${session}`)).toBe(open)
    expect(frameAncestorsFor(`${reserved}/scenes/scene-${crypto.randomUUID()}`)).toBe(open)
    expect(frameAncestorsFor(`${reserved}/embed/vignette`)).toBe(open)
    expect(frameAncestorsFor(`${reserved}/embed/dashboard`)).toBe(open)
    for (const pathname of [
      `${reserved}/scenes/scene-ext-${'a'.repeat(26)}`,
      `${reserved}/scenes/scene-${crypto.randomUUID().toUpperCase()}`,
      `${reserved}/scenes/${crypto.randomUUID()}`,
      `${reserved}/scenes/supply-run`,
      `${reserved}/scenes/${session}/`,
      `${reserved}/scenes/${session}x`,
      `${reserved}`,
      `/workspaces/${newWorkspaceId()}/world/scenes/${session}`,
      `/workspaces/${newWorkspaceId()}/world/embed/vignette`,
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

  test('a session id is scene- and a lower-case v4 uuid', () => {
    expect(SESSION_ID_PATTERN.test(session)).toBe(true)
    for (const id of [`scene-ext-${'a'.repeat(26)}`, `scene-${crypto.randomUUID().toUpperCase()}`, crypto.randomUUID(), `scene-${crypto.randomUUID()}x`, 'scene-00000000-0000-1000-8000-000000000000']) {
      expect(SESSION_ID_PATTERN.test(id)).toBe(false)
    }
  })
})
