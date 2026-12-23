import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { workspaceIdSchema } from '@leitbild/contracts'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  assertValidWorkspaceId,
  isValidWorkspaceId,
  leitbildHome,
  sharedPaths,
  workspaceModulePaths,
} from './paths.ts'

const workspaceId = workspaceIdSchema.parse('9d2bd146-dc4a-4cbf-9754-f966884c5ca9')
let originalHome: string | undefined

beforeEach(() => { originalHome = process.env.LEITBILD_HOME })
afterEach(() => {
  if (originalHome === undefined) delete process.env.LEITBILD_HOME
  else process.env.LEITBILD_HOME = originalHome
})

describe('Leitbild path policy', () => {
  it('defaults to ~/.leitbild and accepts an explicit home', () => {
    delete process.env.LEITBILD_HOME
    expect(leitbildHome()).toBe(join(homedir(), '.leitbild'))
    process.env.LEITBILD_HOME = '/var/lib/leitbild'
    expect(leitbildHome()).toBe('/var/lib/leitbild')
  })

  it('keeps deployment and Workspace roots separate', () => {
    process.env.LEITBILD_HOME = '/tmp/x'
    expect(sharedPaths.providers()).toBe(join('/tmp/x/providers.json'))
    expect(sharedPaths.plugins()).toBe(join('/tmp/x/plugins'))
    expect(sharedPaths.tools()).toBe(join('/tmp/x/authoring/tools'))
    expect(sharedPaths.skills()).toBe(join('/tmp/x/authoring/skills'))
    expect(sharedPaths.scripts()).toBe(join('/tmp/x/authoring/scripts'))
    expect(sharedPaths.geodata()).toBe(join('/tmp/x/authoring/geodata'))
    expect(sharedPaths.workspacesRoot()).toBe(join('/tmp/x/workspaces'))
  })

  it('places Leitbild state in the Workspace-owned module shard', () => {
    process.env.LEITBILD_HOME = '/tmp/x'
    const paths = workspaceModulePaths(workspaceId)
    expect(paths.root).toBe(join(`/tmp/x/workspaces/${workspaceId}`))
    expect(paths.rooms.snapshot).toBe(join(`/tmp/x/workspaces/${workspaceId}/agents/rooms/snapshot.json`))
    expect(paths.rooms.documents).toBe(join(`/tmp/x/workspaces/${workspaceId}/agents/rooms/documents`))
    expect(paths.agents.snapshot).toBe(join(`/tmp/x/workspaces/${workspaceId}/agents/snapshot.json`))
    expect(paths.agents.memory).toBe(join(`/tmp/x/workspaces/${workspaceId}/agents/memory`))
    expect(paths.agents.vectors).toBe(join(`/tmp/x/workspaces/${workspaceId}/agents/vectors.jsonl`))
    expect(paths.agents.people).toBe(join(`/tmp/x/workspaces/${workspaceId}/agents/people.sqlite`))
  })

  it('rejects non-UUID and traversal-shaped identifiers', () => {
    expect(isValidWorkspaceId(workspaceId)).toBe(true)
    expect(isValidWorkspaceId('../etc')).toBe(false)
    expect(() => assertValidWorkspaceId('../etc')).toThrow()
  })
})
