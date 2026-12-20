import { capabilityIds,capabilityJsonSchema } from '../../simulation/capabilities.ts'
import type { PluginRuntimeAdapter } from '../../simulation/protocol.ts'
import { observationShapes, type ObservationCapabilityKind } from '../observation/capabilities.ts'
import type { WorldPlugin } from './protocol.ts'

export interface ValidatedWorldAssembly {
  readonly plugins: ReadonlyArray<WorldPlugin>
  readonly runtimeAdapters: ReadonlyArray<PluginRuntimeAdapter>
}

const assertUnique = (ids: ReadonlyArray<string>, kind: string): void => {
  const seen = new Set<string>()
  for (const id of ids) {
    if (seen.has(id)) throw new Error(`duplicate ${kind}: ${id}`)
    seen.add(id)
  }
}

const declaredContributionIds = (plugin: WorldPlugin): ReadonlyArray<string> => [
  ...(plugin.runtime ? ['runtime'] : []),
  ...(plugin.recording ? ['recording'] : []),
  ...(plugin.knowledge ? ['knowledge'] : []),
  ...(plugin.referenceData ? ['reference-data'] : []),
  ...(plugin.scene ? ['scene'] : []),
  'presentation',
  ...(plugin.creation ? ['creation'] : []),
  ...(plugin.targeting ? ['targeting'] : []),
  ...(plugin.interactions ? ['interactions'] : []),
  ...(plugin.observation ? ['observation'] : []),
]

/** Refuses a plugin whose descriptor declares other contributions than it makes. */
export const assertContributionDescriptor = (plugin: WorldPlugin): void => {
  const declared = plugin.descriptor.contributions.map(contribution => contribution.kind).sort()
  const actual = [...declaredContributionIds(plugin)].sort()
  if (JSON.stringify(declared) !== JSON.stringify(actual)) {
    throw new Error(`Plugin ${plugin.descriptor.id} contribution descriptor mismatch: declared ${declared.join(', ')}, actual ${actual.join(', ')}`)
  }
}

const capabilityContract = (capability: PluginRuntimeAdapter['capabilities'][number]): string => JSON.stringify({
  id: capability.id,
  kind: capability.kind,
  title: capability.title,
  description: capability.description,
  risk: capability.risk,
  idempotent: capability.idempotent,
  schedulable: capability.schedulable ?? false,
  audience: capability.audience ?? null,
  inputSchema: capabilityJsonSchema(capability.input),
  outputSchema: capabilityJsonSchema(capability.output),
})

/** Refuses an observation contribution whose categories or Capabilities are not the core's (T25). */
const assertObservationContribution = (plugin: WorldPlugin, adapters: ReadonlyArray<PluginRuntimeAdapter>): void => {
  const observation = plugin.observation
  const id = plugin.descriptor.id
  const guidance = plugin.knowledge?.guidance
  if (guidance !== undefined && (guidance.trim() === '' || guidance.length > 200 || guidance.includes('\n'))) {
    throw new Error(`Plugin ${id} guidance must be one line of at most 200 characters`)
  }
  if (!observation) return
  const categories = new Set(plugin.presentation.categories.map(category => category.id))
  for (const category of observation.categories) {
    if (!categories.has(category)) throw new Error(`Plugin ${id} declares observations for unknown category ${category}`)
  }
  if (adapters.length === 0) throw new Error(`Plugin ${id} declares observations without a plugin Runtime`)
  const named: ReadonlyArray<readonly [ObservationCapabilityKind, string]> = [
    ['declarations', observation.declarations], ['read', observation.read],
    ...(observation.topology ? [['topology', observation.topology.capability] as const] : []),
  ]
  for (const adapter of adapters) {
    for (const [kind, capabilityId] of named) {
      const capability = adapter.capabilities.find(candidate => candidate.id === capabilityId)
      const shape = observationShapes[kind]
      if (!capability) throw new Error(`Plugin Runtime ${adapter.id} lacks observation ${kind} Capability ${capabilityId}`)
      if (capability.kind !== 'query' || capability.risk !== 'read' || capability.audience !== 'system') {
        throw new Error(`Observation Capability ${capabilityId} must be a system-audience read query`)
      }
      // The core's own schema and inspect rule instances, so the scene's parse is the core validation (defineObservationCapability).
      if (capability.input !== shape.input || capability.output !== shape.output || capability.inspectObjectIds !== shape.inspectObjectIds) {
        throw new Error(`Observation Capability ${capabilityId} differs from the core ${kind} shape`)
      }
    }
  }
}

export const validateWorldAssembly = (config: {
  readonly plugins: ReadonlyArray<WorldPlugin>
  readonly runtimeAdapters: ReadonlyArray<PluginRuntimeAdapter>
}): ValidatedWorldAssembly => {
  assertUnique(config.plugins.map(plugin => plugin.descriptor.id), 'Plugin id')
  assertUnique(config.runtimeAdapters.map(adapter => adapter.id), 'Plugin Runtime id')
  const workspaceCapabilities = [...config.plugins.flatMap(plugin => plugin.workspaceCapabilities ?? []), ...config.runtimeAdapters.flatMap(adapter => adapter.workspaceCapabilities ?? [])]
  assertUnique(workspaceCapabilities.map(capability => capability.id), 'Workspace Capability id across owners')
  const runtimeCapabilityIds = new Set(config.runtimeAdapters.flatMap(adapter => adapter.capabilities.map(capability => capability.id)))
  for (const capability of workspaceCapabilities) if (runtimeCapabilityIds.has(capability.id)) throw new Error('Capability exists in both Workspace and scene scope: ' + capability.id)
  for (const plugin of config.plugins) {
    for (const capability of plugin.workspaceCapabilities ?? []) {
      if (!capability.id.startsWith(`world.${plugin.descriptor.id}.`)) throw new Error('Workspace Capability is not owned by its plugin: ' + capability.id)
      if (!capability.title.trim() || !capability.description.trim()) throw new Error('Workspace Capability has incomplete metadata: ' + capability.id)
      capabilityJsonSchema(capability.input); capabilityJsonSchema(capability.output)
      if (capability.kind === 'query' && (capability.risk !== 'read' || !capability.idempotent)) throw new Error('Workspace query must be read-only and idempotent: ' + capability.id)
    }
  }

  const adaptersById = new Map(config.runtimeAdapters.map(adapter => [adapter.id, adapter]))
  const pluginsById = new Map(config.plugins.map(plugin => [plugin.descriptor.id, plugin]))
  for (const adapter of config.runtimeAdapters) {
    const plugin = pluginsById.get(adapter.pluginId)
    if (!plugin) throw new Error(`Plugin Runtime ${adapter.id} references unknown plugin ${adapter.pluginId}`)
    if (!plugin.runtime?.runtimes.some(runtime => runtime.id === adapter.id)) {
      throw new Error(`Plugin Runtime ${adapter.id} is not declared by plugin ${adapter.pluginId}`)
    }
    assertUnique(adapter.capabilities.map(capability => capability.id), `capability in plugin Runtime ${adapter.id}`)
    assertUnique([...adapter.capabilities, ...adapter.workspaceCapabilities ?? []].map(capability => capability.id), `Capability across scopes in ${adapter.id}`)
    for (const capability of adapter.workspaceCapabilities ?? []) {
      if (!capability.title.trim() || !capability.description.trim()) throw new Error('Workspace Capability has incomplete metadata: ' + capability.id)
      capabilityJsonSchema(capability.input); capabilityJsonSchema(capability.output)
      if (!capability.id.startsWith(`world.${adapter.pluginId}.`)) throw new Error('Workspace Capability is not owned by its plugin: ' + capability.id)
    }
    for (const capability of adapter.capabilities) {
      if (capability.id.trim() === '' || capability.title.trim() === '' || capability.description.trim() === '') {
        throw new Error(`Plugin Runtime ${adapter.id} has incomplete ${capability.kind} capability metadata`)
      }
      if (!capability.id.startsWith(`world.${adapter.pluginId}.`)) {
        throw new Error(`Plugin Runtime ${adapter.id} exposes foreign Capability ${capability.id}; expected world.${adapter.pluginId}.*`)
      }
    }
    assertUnique(adapter.realtimeInputTypes ?? [], `realtime input in plugin Runtime ${adapter.id}`)
    const commandIds = new Set(capabilityIds(adapter.capabilities, 'command'))
    for (const commandId of Object.keys(adapter.commandEventHistory ?? {})) {
      if (!commandIds.has(commandId)) {
        throw new Error(`Plugin Runtime ${adapter.id} configures history for undeclared command ${commandId}`)
      }
    }
  }

  const plugins = config.plugins.map(plugin => {
    if (!plugin.descriptor.description?.trim()) throw new Error(`Plugin ${plugin.descriptor.id} has no discovery description`)
    plugin.sceneConfigSchema.parse({})
    if (plugin.runtime && !plugin.runtime.runtimes.some(runtime => runtime.id === plugin.runtime!.defaultRuntimeId)) {
      throw new Error(`Plugin ${plugin.descriptor.id} default runtime is not declared: ${plugin.runtime.defaultRuntimeId}`)
    }
    const availableRuntimes = (plugin.runtime?.runtimes ?? []).filter(runtime => adaptersById.has(runtime.id))
    for (const runtime of availableRuntimes) {
      const adapter = adaptersById.get(runtime.id)!
      if (adapter.pluginId !== plugin.descriptor.id) {
        throw new Error(`Plugin Runtime ${runtime.id} belongs to ${adapter.pluginId}, not ${plugin.descriptor.id}`)
      }
      if (adapter.version !== runtime.version) {
        throw new Error(`Plugin Runtime ${runtime.id} version mismatch: catalog ${runtime.version}, adapter ${adapter.version}`)
      }
      if (adapter.clock !== runtime.clock) {
        throw new Error(`Plugin Runtime ${runtime.id} clock mismatch: catalog ${runtime.clock}, adapter ${adapter.clock}`)
      }
    }
    if (!plugin.runtime || availableRuntimes.length === plugin.runtime.runtimes.length) return plugin
    const { runtime: _runtime, ...withoutRuntime } = plugin
    if (availableRuntimes.length === 0) return withoutRuntime as WorldPlugin
    if (!availableRuntimes.some(runtime => runtime.id === plugin.runtime!.defaultRuntimeId)) {
      throw new Error(`Plugin ${plugin.descriptor.id} default runtime is unavailable: ${plugin.runtime.defaultRuntimeId}`)
    }
    return {
      ...withoutRuntime,
      runtime: { runtimes: availableRuntimes, defaultRuntimeId: plugin.runtime.defaultRuntimeId },
    } as WorldPlugin
  })

  for (const plugin of plugins) assertContributionDescriptor(plugin)
  for (const plugin of plugins) assertObservationContribution(plugin, config.runtimeAdapters.filter(adapter => adapter.pluginId === plugin.descriptor.id))
  assertUnique(plugins.flatMap(plugin => plugin.presentation.categories.map(category => category.id)), 'object category id')
  assertUnique(plugins.flatMap(plugin => plugin.creation?.createObjectTypes.map(type => type.id) ?? []), 'create object type id')
  assertUnique(plugins.flatMap(plugin => plugin.interactions?.handlers.map(handler => handler.id) ?? []), 'interaction handler id')
  for (const plugin of plugins) {
    assertUnique(plugin.recording?.profiles.map(profile => profile.id) ?? [], `recording profile id in plugin ${plugin.descriptor.id}`)
    if (plugin.recording && !plugin.runtime) throw new Error(`Plugin ${plugin.descriptor.id} contributes recording profiles without a plugin Runtime`)
  }
  const categoryIds = new Set(plugins.flatMap(plugin => plugin.presentation.categories.map(category => category.id)))
  for (const type of plugins.flatMap(plugin => plugin.creation?.createObjectTypes ?? [])) {
    if (!categoryIds.has(type.categoryId)) {
      throw new Error(`create object type ${type.id} references unknown category ${type.categoryId}`)
    }
  }

  for (const [routeType, routesFor] of [
    ['capability', (adapter: PluginRuntimeAdapter) => adapter.capabilities.map(capability => capability.id)],
    ['realtime input', (adapter: PluginRuntimeAdapter) => adapter.realtimeInputTypes ?? []],
  ] as const) {
    const owners = new Map<string, string>()
    for (const adapter of config.runtimeAdapters) {
      for (const route of routesFor(adapter)) {
        const ownerPluginId = owners.get(route)
        if (ownerPluginId && ownerPluginId !== adapter.pluginId) {
          throw new Error(`${routeType} route ${route} is claimed by plugins ${ownerPluginId} and ${adapter.pluginId}`)
        }
        owners.set(route, adapter.pluginId)
      }
    }
  }

  const capabilityContracts = new Map<string, { readonly runtimeId: string; readonly contract: string }>()
  for (const adapter of config.runtimeAdapters) {
    for (const capability of adapter.capabilities) {
      const contract = capabilityContract(capability)
      const existing = capabilityContracts.get(capability.id)
      if (existing && existing.contract !== contract) {
        throw new Error(`Plugin Runtimes ${existing.runtimeId} and ${adapter.id} disagree on Capability ${capability.id}`)
      }
      capabilityContracts.set(capability.id, { runtimeId: adapter.id, contract })
    }
  }

  return { plugins, runtimeAdapters: config.runtimeAdapters }
}
