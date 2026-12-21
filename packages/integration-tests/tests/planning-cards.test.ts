// The L2 rule through Host: a Planning plan's delete and a plan Definition's primary Capability take no required
// input, so the plans beside a session start and go with one call each (ops addendum).
import { afterAll, expect, test } from 'bun:test'
import {
  platformErrorSchema, workspaceCapabilityCatalogSchema, workspaceDefinitionCatalogSchema, workspaceResourceCatalogSchema,
  type ModuleCapabilityDescriptor,
} from '@leitbild/contracts'
import { createPlanningStack } from './planning-stack.ts'

/** The command a descriptor names, published for its type, with no required input. */
const noInputCommand = (id: string | undefined, type: string, capabilities: ReadonlyArray<ModuleCapabilityDescriptor>): ModuleCapabilityDescriptor => {
  const capability = capabilities.find(entry => entry.id === id)!
  const scoped = capability.scope.kind === 'definition' ? capability.scope.definitionType : capability.scope.kind === 'resource' ? capability.scope.resourceType : null
  expect({ kind: capability.kind, scoped: scoped === null ? null : String(scoped), required: capability.inputSchema.required ?? [] }).toEqual({ kind: 'command', scoped: type, required: [] })
  return capability
}

const stack = await createPlanningStack()
afterAll(() => stack.close())
const read = async (path: string) => (await fetch(`${stack.hostUrl}/api/workspaces/${stack.workspaceId}/${path}`)).json()

test('generic plan cards run with no input and the guided plan starts from World', async () => {
  const definitions = workspaceDefinitionCatalogSchema.parse(await read('definitions')).definitions.filter(definition => definition.ref.moduleId === 'planning')
  const capabilities = workspaceCapabilityCatalogSchema.parse(await read('capabilities')).capabilities
  expect(definitions.map(definition => String(definition.ref.id))).toEqual(['blank', 'nuclear-maintenance-planning', 'supply-run'])
  for (const definition of definitions) {
    if (definition.ref.id === 'nuclear-maintenance-planning') {
      expect(definition.primaryCapabilityId).toBeUndefined()
      const started = await fetch(`${stack.hostUrl}/api/workspaces/${stack.workspaceId}/capabilities/planning.plan.create/invoke`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ definition: { ...definition.ref, revisionId: definition.currentRevisionId }, input: {} }),
      })
      expect(started.status).toBe(400)
      expect(platformErrorSchema.parse(await started.json()).error.code).toBe('demo_scene_required')
      continue
    }
    const primary = noInputCommand(definition.primaryCapabilityId, definition.ref.type, capabilities)
    expect(String(primary.id)).toBe('planning.plan.create')
    const started = await fetch(`${stack.hostUrl}/api/workspaces/${stack.workspaceId}/capabilities/${primary.id}/invoke`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ definition: { ...definition.ref, revisionId: definition.currentRevisionId }, input: {} }),
    })
    expect(started.ok).toBe(true)
  }
  const plans = workspaceResourceCatalogSchema.parse(await read('resources')).resources.filter(resource => resource.ref.type === 'planning.plan')
  expect(plans).toHaveLength(2)
  for (const plan of plans) {
    expect(String(noInputCommand(plan.deleteCapabilityId, plan.ref.type, capabilities).id)).toBe('planning.plan.delete')
    const deleted = await fetch(`${stack.hostUrl}/api/workspaces/${stack.workspaceId}/capabilities/planning.plan.delete/invoke`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resource: plan.ref, input: {} }),
    })
    expect(await deleted.json()).toEqual({ result: { deleted: true } })
  }
  expect(workspaceResourceCatalogSchema.parse(await read('resources')).resources.filter(resource => resource.ref.type === 'planning.plan')).toEqual([])
})
