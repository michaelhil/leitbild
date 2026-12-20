import { describe, expect, test } from 'bun:test'
import { WORKSPACE_SURFACE_PARAMETER } from '@leitbild/contracts'
import { launchDestination, WORKSPACE_URL_SURFACE_PARAMETER, workspacePath, workspaceUrl } from './launch-destination.ts'

const scene = { moduleId: 'world', type: 'world.scene', id: 'scene-1' }
const room = { moduleId: 'agents', type: 'agents.room', id: 'room-1' }

describe('launch destination', () => {
  test('opens a created scene in the World pane of its Workspace', () => {
    expect(launchDestination('ws', [scene])).toBe('/workspaces/ws?world=scene-1')
    expect(launchDestination('ws', [scene, room])).toBe('/workspaces/ws?world=scene-1&agents=room-1')
  })

  test('keeps the current scene for a created conversation, but never carries a conversation into a new scene', () => {
    expect(launchDestination('ws', [room], { world: 'open-scene', agents: 'old-room' })).toBe('/workspaces/ws?world=open-scene&agents=room-1')
    expect(launchDestination('ws', [scene], { world: 'open-scene', agents: 'old-room' })).toBe('/workspaces/ws?world=scene-1')
    expect(launchDestination('ws', [], { world: 'open-scene', agents: 'old-room' })).toBe('/workspaces/ws?world=open-scene&agents=old-room')
    expect(launchDestination('ws', [])).toBe('/workspaces/ws')
  })

  test('ignores unrelated created resources and encodes identities', () => {
    expect(launchDestination('ws', [{ moduleId: 'world', type: 'world.prepared-scene', id: 's' }])).toBe('/workspaces/ws')
    expect(workspacePath('a/b c')).toBe('/workspaces/a%2Fb%20c')
    expect(new URL(workspaceUrl('ws', { agents: 'room/id & test' }), 'https://leitbild.app').searchParams.get('agents')).toBe('room/id & test')
  })

  test('a scene can be addressed on one surface and a window as a screen', () => {
    expect(WORKSPACE_URL_SURFACE_PARAMETER).toBe(WORKSPACE_SURFACE_PARAMETER)
    expect(workspaceUrl('ws', { world: 'scene-1', surface: 'display:unit-1' })).toBe('/workspaces/ws?world=scene-1&surface=display%3Aunit-1')
    expect(workspaceUrl('ws', { world: 'scene-1', surface: 'procedures:unit-1', agents: 'room-1', screen: 'B' }))
      .toBe('/workspaces/ws?world=scene-1&surface=procedures%3Aunit-1&agents=room-1&screen=B')
    expect(workspaceUrl('ws', { world: 'scene-1', screen: 'D' })).toBe('/workspaces/ws?world=scene-1&screen=D')
    expect(workspaceUrl('ws', { screen: 'A' })).toBe('/workspaces/ws?screen=A')
    expect(new URL(workspaceUrl('ws', { world: 'scene-1', surface: 'display:a b&c' }), 'https://leitbild.app').searchParams.get('surface')).toBe('display:a b&c')
  })

  test('a surface is relative to a scene, so it is never written without one', () => {
    expect(workspaceUrl('ws', { surface: 'display:unit-1' })).toBe('/workspaces/ws')
    expect(workspaceUrl('ws', { surface: 'display:unit-1', agents: 'room-1' })).toBe('/workspaces/ws?agents=room-1')
    expect(launchDestination('ws', [scene], { world: 'open-scene', surface: 'display:unit-1', screen: 'B' })).toBe('/workspaces/ws?world=scene-1')
  })

  test('a created plan opens Planning even when its use case also creates a scene', () => {
    const plan = { moduleId: 'planning', type: 'planning.plan', id: 'plan-1' }
    expect(launchDestination('ws', [plan])).toBe('/workspaces/ws?planning=plan-1')
    expect(launchDestination('ws', [scene, plan], { world: 'old-scene', agents: 'old-room' })).toBe('/workspaces/ws?planning=plan-1')
    expect(launchDestination('ws', [room], { planning: 'plan-1' })).toBe('/workspaces/ws?agents=room-1&planning=plan-1')
    expect(launchDestination('ws', [scene], { planning: 'plan-1' })).toBe('/workspaces/ws?world=scene-1')
    expect(launchDestination('ws', [{ moduleId: 'planning', type: 'planning.study', id: 'old' }])).toBe('/workspaces/ws')
  })
})
