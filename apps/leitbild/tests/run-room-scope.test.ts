import { describe, expect, test } from 'bun:test'
import { moduleResourceDescriptorSchema, newWorkspaceId, workspaceResourceReferenceSchema } from '@leitbild/contracts'
import { roomScopeKind, roomScopedToRun, roomSelectsRun, roomServesRun, runDeclaresRoles, sameResource } from '../src/ui/run-room-scope.ts'

const workspaceId = newWorkspaceId()
const observedAt = new Date().toISOString()
const runRef = workspaceResourceReferenceSchema.parse({ workspaceId, moduleId: 'world', type: 'world.simulation-run', id: 'shared-id' })
const run = moduleResourceDescriptorSchema.parse({
  ref: runRef,
  title: 'Original',
  links: [],
  capabilityIds: [], summary: [], observedAt,
})
const room = (subjectLinks: unknown[], inWorkspace: string = workspaceId) => moduleResourceDescriptorSchema.parse({
  ref: { workspaceId: inWorkspace, moduleId: 'agents', type: 'agents.room', id: crypto.randomUUID() },
  title: 'Assistant', links: subjectLinks, capabilityIds: [], summary: [], observedAt,
})
const agentLink = { rel: 'member', ref: { workspaceId, moduleId: 'agents', type: 'agents.agent', id: 'assistant' } }

describe('Run Room scope', () => {
  test('a Workspace-scoped Room selects every Run of its Workspace, not of another', () => {
    const workspaceRoom = room([agentLink])
    expect(roomScopeKind(workspaceRoom)).toBe('workspace')
    expect(roomSelectsRun(workspaceRoom, run)).toBe(true)
    expect(roomScopedToRun(workspaceRoom, run)).toBe(false)
    const unrelated = moduleResourceDescriptorSchema.parse({ ...run, ref: { ...run.ref, id: 'unrelated' } })
    expect(roomSelectsRun(workspaceRoom, unrelated)).toBe(true)
    expect(roomSelectsRun(room([], newWorkspaceId()), run)).toBe(false)
  })

  test('a Resource-scoped Room selects exactly the Run it names', () => {
    const runRoom = room([{ rel: 'scope-resource', ref: runRef }, agentLink])
    expect(roomScopeKind(runRoom)).toBe('resource')
    expect(roomSelectsRun(runRoom, run)).toBe(true)
    expect(roomScopedToRun(runRoom, run)).toBe(true)
    const sibling = moduleResourceDescriptorSchema.parse({ ...run, ref: { ...run.ref, id: 'sibling' } })
    expect(roomSelectsRun(runRoom, sibling)).toBe(false)
    // Another Resource sharing the Run's id is not the Run.
    const sameId = workspaceResourceReferenceSchema.parse({ ...runRef, type: 'world.other' })
    expect(sameResource(run.ref, sameId)).toBe(false)
    expect(roomSelectsRun(room([{ rel: 'scope-resource', ref: sameId }]), run)).toBe(false)
  })

  test('scope links it does not understand select no Run', () => {
    expect(roomSelectsRun(room([{ rel: 'scope-member', ref: runRef }]), run)).toBe(false)
  })
})

describe('Run Assistant', () => {
  test('a Run whose summary publishes roles offers no Run Assistant; a Run without roles does', () => {
    const roleRun = moduleResourceDescriptorSchema.parse({ ...run, summary: [{ key: 'roles', label: 'Roles', kind: 'count', value: 6 }] })
    expect(runDeclaresRoles(roleRun)).toBe(true)
    // A Controller and four groups: World counts the roles derived from groups (fieldwork-registration.test.ts).
    const groupRun = moduleResourceDescriptorSchema.parse({ ...run, summary: [{ key: 'viewer-count', label: 'Viewers', kind: 'count', value: 0 }, { key: 'roles', label: 'Roles', kind: 'count', value: 5 }] })
    expect(runDeclaresRoles(groupRun)).toBe(true)
    expect(runDeclaresRoles(run)).toBe(false)
    const viewers = moduleResourceDescriptorSchema.parse({ ...run, summary: [{ key: 'viewer-count', label: 'Viewers', kind: 'count', value: 2 }] })
    expect(runDeclaresRoles(viewers)).toBe(false)
  })

  test('no Room stays beside a role Run, not even a Workspace-scoped Room that selects every Run', () => {
    const roleRun = moduleResourceDescriptorSchema.parse({ ...run, summary: [{ key: 'roles', label: 'Roles', kind: 'count', value: 5 }] })
    // The Workspace Assistant, or ?agents=<room> in the URL, names a Room whose scope is the Workspace.
    const workspaceRoom = room([agentLink])
    expect(roomScopeKind(workspaceRoom)).toBe('workspace')
    expect(roomSelectsRun(workspaceRoom, roleRun)).toBe(true)
    expect(roomServesRun(workspaceRoom, roleRun)).toBe(false)
    expect(roomServesRun(room([{ rel: 'scope-resource', ref: runRef }, agentLink]), roleRun)).toBe(false)
    // A Run without roles keeps the Rooms whose scope contains it, and only those.
    expect(roomServesRun(workspaceRoom, run)).toBe(true)
    const sibling = workspaceResourceReferenceSchema.parse({ ...runRef, id: 'sibling' })
    expect(roomServesRun(room([{ rel: 'scope-resource', ref: sibling }]), run)).toBe(false)
  })
})
