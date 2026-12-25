import { describe, expect, test } from 'bun:test'
import {
  capabilityIdSchema,
  moduleCapabilityDescriptorSchema,
  moduleIdSchema,
  moduleCapabilityInvocationSchema,
  resourceTypeSchema,
  definitionTypeSchema,
  type ModuleCapabilityInvocation,
} from '@leitbild/contracts'
import { createModuleCapabilityRegistry, isCapabilityScopeMismatch } from './index.ts'

const descriptor = moduleCapabilityDescriptorSchema.parse({
  id: 'world.scene.read',
  moduleId: 'world',
  kind: 'query',
  scope: { kind: 'resource', resourceType: 'world.scene' },
  title: 'Read scene',
  description: 'Reads one scene.',
  risk: 'read',
  idempotent: true,
  inputSchema: { type: 'object', additionalProperties: false },
  outputSchema: { type: 'object' },
})

const workspaceId = '11111111-1111-4111-8111-111111111111'

const definitionDescriptor = moduleCapabilityDescriptorSchema.parse({
  id: 'world.example.start',
  moduleId: 'world',
  kind: 'command',
  scope: { kind: 'definition', definitionType: 'world.prepared-scene' },
  title: 'Start scene',
  description: 'Starts an exact scene Revision.',
  risk: 'write',
  idempotent: false,
  inputSchema: { type: 'object', additionalProperties: false },
  outputSchema: { type: 'object' },
})

const invocation = (resourceType = 'world.scene'): ModuleCapabilityInvocation => moduleCapabilityInvocationSchema.parse({
  workspaceId,
  capabilityId: descriptor.id,
  resource: {
    workspaceId,
    moduleId: 'world',
    type: resourceType,
    id: 'scene-1',
  },
  input: {},
  access: {
    workspaceId,
    requestId: '22222222-2222-4222-8222-222222222222',
    actor: { kind: 'system', id: 'test' },
  },
})

describe('Module Capability Registry', () => {
  test('lists and invokes registered Capabilities', async () => {
    const registry = createModuleCapabilityRegistry(moduleIdSchema.parse('world'), [{
      descriptor,
      invoke: async (_context: { marker: string }, input) => `${input.resource?.id}:ok`,
    }])

    expect(registry.descriptors).toEqual([descriptor])
    expect(registry.idsForResourceType(resourceTypeSchema.parse('world.scene'))).toEqual([descriptor.id])
    expect(await registry.invoke(descriptor.id, { marker: 'ok' }, invocation())).toBe('scene-1:ok')
    expect(await registry.invoke(capabilityIdSchema.parse('world.unknown'), { marker: 'ok' }, invocation())).toBeUndefined()
  })

  test('rejects duplicate registrations and invalid Resource scope', async () => {
    expect(() => createModuleCapabilityRegistry(moduleIdSchema.parse('world'), [
      { descriptor, invoke: async () => 'one' },
      { descriptor, invoke: async () => 'two' },
    ])).toThrow('Duplicate Capability registration')

    const registry = createModuleCapabilityRegistry(moduleIdSchema.parse('world'), [{ descriptor, invoke: async () => 'ok' }])
    expect(registry.invoke(descriptor.id, {}, invocation('world.prepared-scene')))
      .rejects.toThrow('requires a world.scene Resource')
  })

  test('a call that names the wrong target, or none, is refused with a code: the caller\'s mistake', async () => {
    const registry = createModuleCapabilityRegistry(moduleIdSchema.parse('world'), [{ descriptor, invoke: async () => 'ok' }])
    const { resource: _, ...noResource } = invocation()
    for (const wrong of [noResource, invocation('world.prepared-scene')]) {
      const refused = await registry.invoke(descriptor.id, {}, wrong).then(() => null, (error: unknown) => error)
      expect(refused).toMatchObject({ code: 'capability_scope_mismatch' })
      expect(isCapabilityScopeMismatch(refused)).toBe(true)
    }
    expect(isCapabilityScopeMismatch(new Error('requires a Resource'))).toBe(false)
  })

  test('indexes and validates Definition-scoped Capabilities', async () => {
    const registry = createModuleCapabilityRegistry(moduleIdSchema.parse('world'), [{
      descriptor: definitionDescriptor,
      invoke: async (_context: object, input) => input.definition?.revisionId,
    }])
    expect(registry.idsForDefinitionType(definitionTypeSchema.parse('world.prepared-scene'))).toEqual([definitionDescriptor.id])
    const definitionInvocation = moduleCapabilityInvocationSchema.parse({
      workspaceId,
      capabilityId: definitionDescriptor.id,
      definition: {
        workspaceId,
        moduleId: 'world',
        type: 'world.prepared-scene',
        id: 'halden',
        revisionId: 'revision-0123456789abcdef0123456789abcdef',
      },
      input: {},
      access: {
        workspaceId,
        requestId: '22222222-2222-4222-8222-222222222222',
        actor: { kind: 'system', id: 'test' },
      },
    })
    expect(String(await registry.invoke(definitionDescriptor.id, {}, definitionInvocation)))
      .toBe('revision-0123456789abcdef0123456789abcdef')
    const resourceInvocation = moduleCapabilityInvocationSchema.parse({
      ...invocation(),
      capabilityId: definitionDescriptor.id,
    })
    expect(registry.invoke(definitionDescriptor.id, {}, resourceInvocation))
      .rejects.toThrow('requires a Definition')
  })
})
