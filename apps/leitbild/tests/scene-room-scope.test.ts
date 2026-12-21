import { describe, expect, test } from 'bun:test'
import { moduleResourceDescriptorSchema, newWorkspaceId, workspaceResourceReferenceSchema } from '@leitbild/contracts'
import { roomSelectsScene, roomServesScene, sceneDeclaresRoles, sameResource } from '../src/ui/scene-room-scope.ts'

const workspaceId = newWorkspaceId()
const observedAt = new Date().toISOString()
const sceneRef = workspaceResourceReferenceSchema.parse({ workspaceId, moduleId: 'world', type: 'world.scene', id: 'shared-id' })
const scene = moduleResourceDescriptorSchema.parse({
  ref: sceneRef,
  title: 'Original',
  links: [],
  capabilityIds: [], summary: [], observedAt,
})
const room = (subjectLinks: unknown[]) => moduleResourceDescriptorSchema.parse({
  ref: { workspaceId, moduleId: 'agents', type: 'agents.room', id: crypto.randomUUID() },
  title: 'Assistant', links: subjectLinks, capabilityIds: [], summary: [], observedAt,
})
const agentLink = { rel: 'member', ref: { workspaceId, moduleId: 'agents', type: 'agents.agent', id: 'assistant' } }

describe('Scene Room scope', () => {
  test('a Workspace-scoped Room serves no session: every session lives in the one Workspace', () => {
    expect(roomSelectsScene(room([agentLink]), scene)).toBe(false)
  })

  test('a Room scoped to a session serves exactly that session', () => {
    const sceneRoom = room([{ rel: 'scope-resource', ref: sceneRef }, agentLink])
    expect(roomSelectsScene(sceneRoom, scene)).toBe(true)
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

  test('no Room stays beside a role scene', () => {
    const roleScene = moduleResourceDescriptorSchema.parse({ ...scene, summary: [{ key: 'roles', label: 'Roles', kind: 'count', value: 5 }] })
    const sceneRoom = room([{ rel: 'scope-resource', ref: sceneRef }, agentLink])
    expect(roomServesScene(sceneRoom, roleScene)).toBe(false)
    expect(roomServesScene(sceneRoom, scene)).toBe(true)
    expect(roomServesScene(room([agentLink]), scene)).toBe(false)
    const sibling = workspaceResourceReferenceSchema.parse({ ...sceneRef, id: 'sibling' })
    expect(roomServesScene(room([{ rel: 'scope-resource', ref: sibling }]), scene)).toBe(false)
  })
})
