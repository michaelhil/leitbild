import { describe, expect, test } from 'bun:test'
import { moduleResourceDescriptorSchema, newWorkspaceId, workspaceResourceReferenceSchema } from '@leitbild/contracts'
import { roomScopeKind, roomScopedToScene, roomSelectsScene, roomServesScene, sceneDeclaresRoles, sameResource } from '../src/ui/scene-room-scope.ts'

const workspaceId = newWorkspaceId()
const observedAt = new Date().toISOString()
const sceneRef = workspaceResourceReferenceSchema.parse({ workspaceId, moduleId: 'world', type: 'world.scene', id: 'shared-id' })
const scene = moduleResourceDescriptorSchema.parse({
  ref: sceneRef,
  title: 'Original',
  links: [],
  capabilityIds: [], summary: [], observedAt,
})
const room = (subjectLinks: unknown[], inWorkspace: string = workspaceId) => moduleResourceDescriptorSchema.parse({
  ref: { workspaceId: inWorkspace, moduleId: 'agents', type: 'agents.room', id: crypto.randomUUID() },
  title: 'Assistant', links: subjectLinks, capabilityIds: [], summary: [], observedAt,
})
const agentLink = { rel: 'member', ref: { workspaceId, moduleId: 'agents', type: 'agents.agent', id: 'assistant' } }

describe('Scene Room scope', () => {
  test('a Workspace-scoped Room selects every scene of its Workspace, not of another', () => {
    const workspaceRoom = room([agentLink])
    expect(roomScopeKind(workspaceRoom)).toBe('workspace')
    expect(roomSelectsScene(workspaceRoom, scene)).toBe(true)
    expect(roomScopedToScene(workspaceRoom, scene)).toBe(false)
    const unrelated = moduleResourceDescriptorSchema.parse({ ...scene, ref: { ...scene.ref, id: 'unrelated' } })
    expect(roomSelectsScene(workspaceRoom, unrelated)).toBe(true)
    expect(roomSelectsScene(room([], newWorkspaceId()), scene)).toBe(false)
  })

  test('a Resource-scoped Room selects exactly the scene it names', () => {
    const sceneRoom = room([{ rel: 'scope-resource', ref: sceneRef }, agentLink])
    expect(roomScopeKind(sceneRoom)).toBe('resource')
    expect(roomSelectsScene(sceneRoom, scene)).toBe(true)
    expect(roomScopedToScene(sceneRoom, scene)).toBe(true)
    const sibling = moduleResourceDescriptorSchema.parse({ ...scene, ref: { ...scene.ref, id: 'sibling' } })
    expect(roomSelectsScene(sceneRoom, sibling)).toBe(false)
    // Another Resource sharing the scene's id is not the scene.
    const sameId = workspaceResourceReferenceSchema.parse({ ...sceneRef, type: 'world.other' })
    expect(sameResource(scene.ref, sameId)).toBe(false)
    expect(roomSelectsScene(room([{ rel: 'scope-resource', ref: sameId }]), scene)).toBe(false)
  })

  test('scope links it does not understand select no scene', () => {
    expect(roomSelectsScene(room([{ rel: 'scope-member', ref: sceneRef }]), scene)).toBe(false)
  })
})

describe('Scene Assistant', () => {
  test('a scene whose summary publishes roles offers no scene Assistant; a scene without roles does', () => {
    const roleScene = moduleResourceDescriptorSchema.parse({ ...scene, summary: [{ key: 'roles', label: 'Roles', kind: 'count', value: 6 }] })
    expect(sceneDeclaresRoles(roleScene)).toBe(true)
    // A Controller and four groups: World counts the roles derived from groups (fieldwork-registration.test.ts).
    const groupScene = moduleResourceDescriptorSchema.parse({ ...scene, summary: [{ key: 'viewer-count', label: 'Viewers', kind: 'count', value: 0 }, { key: 'roles', label: 'Roles', kind: 'count', value: 5 }] })
    expect(sceneDeclaresRoles(groupScene)).toBe(true)
    expect(sceneDeclaresRoles(scene)).toBe(false)
    const viewers = moduleResourceDescriptorSchema.parse({ ...scene, summary: [{ key: 'viewer-count', label: 'Viewers', kind: 'count', value: 2 }] })
    expect(sceneDeclaresRoles(viewers)).toBe(false)
  })

  test('no Room stays beside a role scene, not even a Workspace-scoped Room that selects every scene', () => {
    const roleScene = moduleResourceDescriptorSchema.parse({ ...scene, summary: [{ key: 'roles', label: 'Roles', kind: 'count', value: 5 }] })
    // The Workspace Assistant, or ?agents=<room> in the URL, names a Room whose scope is the Workspace.
    const workspaceRoom = room([agentLink])
    expect(roomScopeKind(workspaceRoom)).toBe('workspace')
    expect(roomSelectsScene(workspaceRoom, roleScene)).toBe(true)
    expect(roomServesScene(workspaceRoom, roleScene)).toBe(false)
    expect(roomServesScene(room([{ rel: 'scope-resource', ref: sceneRef }, agentLink]), roleScene)).toBe(false)
    // A scene without roles keeps the Rooms whose scope contains it, and only those.
    expect(roomServesScene(workspaceRoom, scene)).toBe(true)
    const sibling = workspaceResourceReferenceSchema.parse({ ...sceneRef, id: 'sibling' })
    expect(roomServesScene(room([{ rel: 'scope-resource', ref: sibling }]), scene)).toBe(false)
  })
})
