import { describe, expect, test } from 'bun:test'
import { z } from 'zod'
import type { ObservationCapabilityKind } from '../src/core/observation/capabilities.ts'
import { validateWorldAssembly } from '../src/core/plugins/assembly.ts'
import { createWorldPluginDescriptor, type WorldPlugin } from '../src/core/plugins/protocol.ts'
import type { PluginRuntimeAdapter, SimulationCapability } from '../src/simulation/protocol.ts'
import { fixtureObservationIds, fixturePlugin } from './fixtures/fixture-plugin.ts'
import { createTestPluginRuntimeAdapters, testPlugins } from './helpers.ts'

describe('World plugin assembly contract', () => {
  test('accepts the complete built-in plugin set', () => {
    const assembly = validateWorldAssembly({
      plugins: testPlugins,
      runtimeAdapters: createTestPluginRuntimeAdapters(),
    })
    expect(assembly.plugins.map(plugin => plugin.descriptor.id)).toEqual(testPlugins.map(plugin => plugin.descriptor.id))
  })

  test('rejects plugins without discovery descriptions', () => {
    const source = testPlugins[0]
    const { description: _description, ...descriptor } = source.descriptor
    const plugin = { ...source, descriptor } as unknown as WorldPlugin
    expect(() => validateWorldAssembly({ plugins: [plugin], runtimeAdapters: [] }))
      .toThrow('has no discovery description')
  })

  test('rejects capabilities outside their owning plugin namespace', () => {
    const adapters = createTestPluginRuntimeAdapters()
    const source = adapters[0]!
    const capability = source.capabilities[0]!
    const adapter: PluginRuntimeAdapter = {
      ...source,
      capabilities: [{ ...capability, id: 'world.foreign.invalid' }, ...source.capabilities.slice(1)],
    }
    expect(() => validateWorldAssembly({ plugins: testPlugins, runtimeAdapters: [adapter, ...adapters.slice(1)] }))
      .toThrow('exposes foreign Capability')
  })
})

// T25, assembly half (plan v3.1 Appendix F, R10): a plugin's observation Capabilities are the core's exact shapes,
// system-audience read queries; anything else is refused when World assembles.
describe('observation contributions', () => {
  const ids = fixtureObservationIds
  const withoutObservation = (): WorldPlugin => {
    const { observation: _observation, ...plugin } = fixturePlugin
    return { ...plugin, descriptor: createWorldPluginDescriptor({ ...fixturePlugin.descriptor, contributions: fixturePlugin.descriptor.contributions.map(entry => entry.kind).filter(kind => kind !== 'observation') }) }
  }
  const assemble = (plugin: WorldPlugin, replace: (capabilities: ReadonlyArray<SimulationCapability>) => ReadonlyArray<SimulationCapability> = list => list) => {
    const adapters = createTestPluginRuntimeAdapters().map(adapter => adapter.pluginId !== 'fixture' ? adapter : { ...adapter, capabilities: replace(adapter.capabilities) })
    return validateWorldAssembly({ plugins: testPlugins.map(candidate => candidate === fixturePlugin ? plugin : candidate), runtimeAdapters: adapters })
  }
  const swap = (kind: ObservationCapabilityKind, change: (capability: SimulationCapability) => SimulationCapability) =>
    (list: ReadonlyArray<SimulationCapability>) => list.map(entry => entry.id === ids[kind] ? change(entry) : entry)

  test('accepts the core shapes', () => {
    expect(assemble(fixturePlugin).plugins.find(plugin => plugin.descriptor.id === 'fixture')?.observation?.read).toBe(ids.read)
  })

  test('refuses a named Capability the plugin Runtime lacks', () => {
    expect(() => assemble(fixturePlugin, list => list.filter(entry => entry.id !== ids.read))).toThrow('lacks observation read Capability')
  })

  test('refuses a Capability that is not system-audience', () => {
    expect(() => assemble(fixturePlugin, swap('declarations', ({ audience: _audience, ...open }) => open))).toThrow('must be a system-audience read query')
  })

  test('refuses a wrong output or input schema', () => {
    expect(() => assemble(fixturePlugin, swap('topology', entry => ({ ...entry, output: z.object({ nodes: z.array(z.string()) }).strict() })))).toThrow('differs from the core topology shape')
    expect(() => assemble(fixturePlugin, swap('read', entry => ({ ...entry, input: z.object({ refs: z.array(z.string()) }).strict() })))).toThrow('differs from the core read shape')
    // A Capability must use the core instances: a look-alike would drop the core's checks (unique refs, own object).
    const lax = z.object({ declarations: z.array(z.unknown()) }).strict()
    expect(() => assemble(fixturePlugin, swap('declarations', entry => ({ ...entry, output: lax })))).toThrow('differs from the core declarations shape')
    expect(() => assemble(fixturePlugin, swap('declarations', entry => ({ ...entry, inspectObjectIds: () => [] })))).toThrow('differs from the core declarations shape')
  })

  test('refuses observations for a category the plugin does not present', () => {
    expect(() => assemble({ ...fixturePlugin, observation: { categories: ['reactors'], declarations: ids.declarations, read: ids.read } })).toThrow('unknown category reactors')
  })

  test('refuses an observation contribution its descriptor does not declare', () => {
    expect(() => assemble({ ...withoutObservation(), observation: { categories: ['units'], declarations: ids.declarations, read: ids.read } })).toThrow('contribution descriptor mismatch')
    expect(() => assemble({ ...fixturePlugin, descriptor: withoutObservation().descriptor })).toThrow('contribution descriptor mismatch')
  })

  test('refuses plugin guidance longer than one line of 200 characters', () => {
    const plant = testPlugins.find(plugin => plugin.descriptor.id === 'process-plant')!
    const guided = (guidance: string) => validateWorldAssembly({
      plugins: testPlugins.map(plugin => plugin === plant ? { ...plant, knowledge: { ...plant.knowledge!, guidance } } : plugin),
      runtimeAdapters: createTestPluginRuntimeAdapters(),
    })
    expect(guided('Read the first-out alarm before any value.').plugins).toHaveLength(testPlugins.length)
    expect(() => guided('x'.repeat(201))).toThrow('guidance must be one line')
    expect(() => guided('Read the trip first.\nThen the rest.')).toThrow('guidance must be one line')
  })
})
