import type { CommandEnvelope,CommandResult,OperationalObject,SceneEvent } from '../core/model/index.ts'
import { nowIso } from '../core/model/index.ts'
import { capabilityIds } from './capabilities.ts'
import { isExpectedCapabilityRejection } from './capability-rejection.ts'
import type { PluginCommandContext,PluginRuntimeAdapter,PluginRuntimeConnection,PluginRuntimeConnectionConfig,PluginRuntimeEmission,PluginRuntimeEventHandler,PluginRuntimeHealth,PluginRuntimeQuery,PluginRuntimeRealtimeInput,PluginRuntimeSnapshot,PluginSceneRuntimeConfig } from './protocol.ts'

const duplicateObjectIds = (objects: ReadonlyArray<OperationalObject>): ReadonlyArray<string> => {
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const object of objects) {
    if (seen.has(object.id)) duplicates.add(object.id)
    seen.add(object.id)
  }
  return [...duplicates].sort()
}

const assertUniqueRoutes = (
  adapters: ReadonlyArray<PluginRuntimeAdapter>,
  routesFor: (adapter: PluginRuntimeAdapter) => ReadonlyArray<string>,
  routeType: string,
): void => {
  const owners = new Map<string, string>()
  for (const adapter of adapters) {
    for (const route of routesFor(adapter)) {
      const owner = owners.get(route)
      if (owner) throw new Error(`duplicate ${routeType} route ${route}: ${owner}, ${adapter.id}`)
      owners.set(route, adapter.id)
    }
  }
}

const restoredObjectsFor = (
  adapter: PluginRuntimeAdapter,
  objects: ReadonlyArray<OperationalObject> | undefined,
): ReadonlyArray<OperationalObject> | undefined => {
  if (!objects) return undefined
  return objects.filter(object => object.pluginId === adapter.pluginId)
}

const sceneFor = (
  adapter: PluginRuntimeAdapter,
  scene: PluginRuntimeConnectionConfig['scene'],
): PluginSceneRuntimeConfig => {
  return {
    preparedId: scene.preparedId,
    runtimeIds: scene.runtimeIds,
    world: scene.world,
    initialObjects: scene.initialObjects.filter(object => object.pluginId === adapter.pluginId),
    connections: scene.connections,
    runtimeConfig: scene.runtimeConfigByRuntimeId?.[adapter.id] ?? scene.runtimeConfig,
    ...(scene.roles === undefined ? {} : { roles: scene.roles }),
    ...(scene.sides === undefined ? {} : { sides: scene.sides }),
  }
}

export const createRuntimeHub = (adapters: ReadonlyArray<PluginRuntimeAdapter>): PluginRuntimeAdapter => {
  if (adapters.length === 0) throw new Error('RuntimeHub requires at least one plugin runtime adapter')
  const adapterIds = new Set<string>()
  for (const adapter of adapters) {
    if (adapterIds.has(adapter.id)) throw new Error(`duplicate plugin runtime adapter id: ${adapter.id}`)
    adapterIds.add(adapter.id)
  }

  return {
    id: 'runtime-hub',
    version: '1.0.0',
    pluginId: 'runtime-hub',
    clock: adapters.some(adapter => adapter.clock === 'live')
      ? 'live'
      : adapters.some(adapter => adapter.clock === 'simulation') ? 'simulation' : 'none',
    capabilities: adapters.flatMap(adapter => adapter.capabilities),
    realtimeInputTypes: adapters.flatMap(adapter => adapter.realtimeInputTypes ?? []),
    connect: async (config: PluginRuntimeConnectionConfig): Promise<PluginRuntimeConnection> => {
      const missingRuntimeIds = config.scene.runtimeIds.filter(runtimeId => !adapterIds.has(runtimeId))
      if (missingRuntimeIds.length > 0) throw new Error(`missing plugin runtimes: ${missingRuntimeIds.join(', ')}`)
      const activeRuntimeIds = new Set(config.scene.runtimeIds)
      const activeAdapters = adapters.filter(adapter => activeRuntimeIds.has(adapter.id))
      const committedObjects = new Map((config.initialObjects ?? config.scene.initialObjects).map(object => [object.id, object]))
      // A static plugin owns admitted objects without inventing a simulator. On
      // restore this is canonical retained state, never a fresh scene seed.
      const runtimePluginIds = new Set(activeAdapters.map(adapter => adapter.pluginId))
      const staticObjects = (): ReadonlyArray<OperationalObject> => [...committedObjects.values()].filter(object => !runtimePluginIds.has(object.pluginId))
      const pendingUpserts = new Map<string, OperationalObject>()
      const providerAvailable = new Map<string, () => boolean>()
      // An observation may have partially applied. Retrying a later batch cannot
      // prove catch-up; reconnect from canonical state before serving this plugin.
      const unavailableObservers = new Set<string>()
      const assertAvailable = (runtimeId: string): void => {
        if (unavailableObservers.has(runtimeId)) throw Object.assign(
          new Error(`Plugin Runtime ${runtimeId} missed committed state; recover the scene state before using it`),
          { code: 'runtime_observer_unavailable' },
        )
      }
      assertUniqueRoutes(activeAdapters, adapter => capabilityIds(adapter.capabilities, 'command'), 'command')
      assertUniqueRoutes(activeAdapters, adapter => adapter.realtimeInputTypes ?? [], 'realtime input')
      assertUniqueRoutes(activeAdapters, adapter => capabilityIds(adapter.capabilities, 'query'), 'query')
      const readers = new Map<
        string,
        { runtimeId: string; connection: PluginRuntimeConnection; capability: PluginRuntimeAdapter['capabilities'][number] }
      >()
      const availableQueries = new Set(
        activeAdapters.flatMap((adapter) => capabilityIds(adapter.capabilities, 'query')),
      )
      const queries = {
        has: (id: string) => availableQueries.has(id),
        invoke: async (query: Omit<PluginRuntimeQuery, 'viewer'>): Promise<unknown> => {
          const reader = readers.get(query.capabilityId)
          if (!reader) throw new Error('Active query provider is not ready: ' + query.capabilityId)
          assertAvailable(reader.runtimeId)
          const input = reader.capability.input.parse(query.input)
          // Forward exactly the Capability and its input, so a plugin cannot pass a viewer of its own.
          return reader.capability.output.parse(await reader.connection.invokeQuery({ capabilityId: query.capabilityId, input }))
        },
      }
      const connectionResults = await Promise.allSettled(
        activeAdapters.map(async (adapter) => {
          const initialObjects = restoredObjectsFor(adapter, config.initialObjects)
          const scene = sceneFor(adapter, config.scene)
          return {
            adapter,
            connection: await adapter.connect({
              isObjectProviderAvailable: objectId => {
                const owner = committedObjects.get(objectId)?.pluginId
                if (!owner) return false
                // During connect the peer has not yet installed its health reader.
                return providerAvailable.get(owner)?.() ?? true
              },
              objectById: config.objectById ?? (objectId => committedObjects.get(objectId)),
              sceneId: config.sceneId,
              ...(config.workspace ? { workspace: config.workspace } : {}),
              ...(config.sceneClock ? { sceneClock: config.sceneClock } : {}),
              queries,
              scene,
              initialWorldObjects: [...committedObjects.values()],
              ...(initialObjects === undefined ? {} : { initialObjects }),
              ...(config.runtimeStateStores?.[adapter.id] === undefined
              ? {}
              : { runtimeStateStore: config.runtimeStateStores[adapter.id] }),
              ...(config.recordingByRuntimeId?.[adapter.id] === undefined
              ? {}
              : { recording: config.recordingByRuntimeId[adapter.id] }),
              ...(config.recordedHistoryByRuntimeId?.[adapter.id] === undefined
              ? {}
              : { recordedHistory: config.recordedHistoryByRuntimeId[adapter.id] }),
            }),
          }
        }),
      )
      const failedConnection = connectionResults.find(result => result.status === 'rejected')
      if (failedConnection) {
        await Promise.allSettled(connectionResults.flatMap(result =>
          result.status === 'fulfilled' ? [result.value.connection.close()] : []))
        throw failedConnection.reason
      }
      const connections = connectionResults.map(result => {
        if (result.status === 'rejected') throw result.reason
        return result.value
      })
      const unsubscribes: Array<() => void> = []
      try {
      for (const { adapter, connection } of connections) providerAvailable.set(adapter.pluginId,
        () => !unavailableObservers.has(adapter.id) && !connection.health?.().some(health => health.state === 'failed'))
      for (const target of connections)
        for (const capability of target.adapter.capabilities) {
          if (capability.kind === 'query') readers.set(capability.id, { runtimeId: target.adapter.id, connection: target.connection, capability })
        }
      const healthByRuntime = new Map<string, PluginRuntimeHealth>(connections.map(({ adapter }) => [adapter.id, {
        runtimeId: adapter.id,
        state: 'ready',
        failureCount: 0,
        lastSuccessfulInteractionAt: nowIso(),
      }]))
      const failedOperations = new Map<string, Set<string>>()
      const markHealthy = (runtimeId: string, operation: string): void => {
        const current = healthByRuntime.get(runtimeId)
        if (!current) return
        failedOperations.get(runtimeId)?.delete(operation)
        healthByRuntime.set(runtimeId, {
          ...current,
          state: unavailableObservers.has(runtimeId) ? 'failed' : failedOperations.get(runtimeId)?.size ? 'degraded' : 'ready',
          lastSuccessfulInteractionAt: nowIso(),
        })
      }
      const markFailure = (runtimeId: string, operation: string, error: unknown): void => {
        const current = healthByRuntime.get(runtimeId)
        if (!current) return
        // Guard rejections are consequences of the same missed observation,
        // not a replacement cause. Keep the recovery requirement stable while
        // another plugin finishes reconciling this batch.
        if (unavailableObservers.has(runtimeId) && current.state === 'failed') return
        const operations = failedOperations.get(runtimeId) ?? new Set<string>()
        operations.add(operation)
        failedOperations.set(runtimeId, operations)
        const at = nowIso()
        healthByRuntime.set(runtimeId, {
          ...current,
          state: unavailableObservers.has(runtimeId) ? 'failed' : 'degraded',
          failureCount: current.failureCount + 1,
          lastFailure: {
            at,
            operation,
            message: error instanceof Error ? error.message : String(error),
          },
        })
      }
      const initialSnapshots = await Promise.all(connections.map(({ connection }) => connection.getSnapshot()))
      const initialSnapshotObjects = [...staticObjects(), ...initialSnapshots.flatMap(snapshot => snapshot.objects)]
      for (const object of initialSnapshotObjects) committedObjects.set(object.id, object)
      const initialDuplicates = duplicateObjectIds(initialSnapshotObjects)
      if (initialDuplicates.length > 0) {
        throw new Error(`duplicate runtime object ids from runtimes: ${initialDuplicates.join(', ')}`)
      }
        await Promise.all(connections.flatMap(({ connection }) =>
          connection.observeInitialSnapshot ? [connection.observeInitialSnapshot(initialSnapshotObjects)] : []))
      const commandTargets = new Map(connections.flatMap(target =>
        capabilityIds(target.adapter.capabilities, 'command').map(route => [route, target] as const)))
      const realtimeInputTargets = new Map(connections.flatMap(target =>
        (target.adapter.realtimeInputTypes ?? []).map(route => [route, target] as const)))
      const queryTargets = new Map(connections.flatMap(target =>
        capabilityIds(target.adapter.capabilities, 'query').map(route => [route, target] as const)))
      const handlers = new Set<PluginRuntimeEventHandler>()
      for (const { adapter, connection } of connections) unsubscribes.push(connection.subscribe((emission: PluginRuntimeEmission) => {
        try {
          assertAvailable(adapter.id)
          if (emission.runtimeId !== adapter.id) throw new Error(`claimed runtime ${emission.runtimeId}`)
          const candidates = new Map<string, string | undefined>()
          for (const event of emission.events) {
            // Cross-plugin interactions are validated by the scene's interaction path.
            if (event.type === 'interaction.signal') continue
            const id = event.type === 'object.upserted' ? event.object.id : event.objectId
            const owner = candidates.has(id) ? candidates.get(id) : committedObjects.get(id)?.pluginId ?? pendingUpserts.get(id)?.pluginId
            if (owner !== undefined && owner !== adapter.pluginId) throw new Error(`object ${id} belongs to plugin ${owner}`)
            if (event.type === 'object.upserted') {
              if (event.object.pluginId !== adapter.pluginId) throw new Error(`object ${id} claims plugin ${event.object.pluginId}`)
              candidates.set(id, adapter.pluginId)
            } else {
              if (owner === undefined) throw new Error(`unknown object target ${id}`)
              if (event.type === 'object.deleted') candidates.set(id, undefined)
            }
          }
        } catch (error) {
          markFailure(adapter.id, 'emission', error)
          console.error(`dropped plugin Runtime emission from ${adapter.id}:`, error)
          return
        }
        for (const event of emission.events) if (event.type === 'object.upserted') pendingUpserts.set(event.object.id, event.object)
        markHealthy(adapter.id, 'emission')
        for (const handler of handlers) handler(emission)
      }))

      const getSnapshot = async (): Promise<PluginRuntimeSnapshot> => {
        for (const { adapter } of connections) assertAvailable(adapter.id)
        const results = await Promise.allSettled(connections.map(({ connection }) => connection.getSnapshot()))
        results.forEach((result, index) => {
          if (result.status === 'rejected') markFailure(connections[index]!.adapter.id, 'get-snapshot', result.reason)
          else markHealthy(connections[index]!.adapter.id, 'get-snapshot')
        })
        const failure = results.find((result): result is PromiseRejectedResult => result.status === 'rejected')
        if (failure) throw failure.reason
        const snapshots = results.map(result => {
          if (result.status === 'rejected') throw result.reason
          return result.value
        })
        const objects = [...staticObjects(), ...snapshots.flatMap(snapshot => snapshot.objects)]
        const duplicates = duplicateObjectIds(objects)
        if (duplicates.length > 0) {
          throw new Error(`duplicate runtime object ids from runtimes: ${duplicates.join(', ')}`)
        }
        return {
          sceneId: config.sceneId,
          objects,
          capturedAt: nowIso(),
        }
      }

      const sendCommand = async (command: CommandEnvelope, context: PluginCommandContext): Promise<CommandResult> => {
        const target = commandTargets.get(command.kind)
        if (!target) {
          return {
            ok: false,
            commandId: command.id,
            rejectedAt: nowIso(),
            reason: `no plugin runtime accepts command kind: ${command.kind}`,
          }
        }
        try {
          assertAvailable(target.adapter.id)
          const result = await target.connection.sendCommand(command, context)
          markHealthy(target.adapter.id, command.kind)
          return result
        } catch (error) {
          markFailure(target.adapter.id, command.kind, error)
          throw error
        }
      }

      const receiveRealtimeInput = async (input: PluginRuntimeRealtimeInput): Promise<void> => {
        const target = realtimeInputTargets.get(input.type)
        if (!target) throw new Error(`no plugin runtime accepts realtime input type: ${input.type}`)
        if (!target.connection.receiveRealtimeInput) throw new Error(`plugin runtime cannot receive realtime input type: ${input.type}`)
        try {
          assertAvailable(target.adapter.id)
          await target.connection.receiveRealtimeInput(input)
          markHealthy(target.adapter.id, input.type)
        } catch (error) {
          if (!isExpectedCapabilityRejection(error)) markFailure(target.adapter.id, input.type, error)
          throw error
        }
      }

      const commandEventHistory = (command: CommandEnvelope) => {
        const target = commandTargets.get(command.kind)
        return target?.adapter.commandEventHistory?.[command.kind] ?? 'record'
      }

      const invokeQuery = async (query: PluginRuntimeQuery): Promise<unknown> => {
        const target = queryTargets.get(query.capabilityId)
        if (!target) {
          throw new Error(`no active plugin Runtime declares query Capability: ${query.capabilityId}`)
        }
        try {
          assertAvailable(target.adapter.id)
          const result = await target.connection.invokeQuery(query)
          markHealthy(target.adapter.id, query.capabilityId)
          return result
        } catch (error) {
          if (!isExpectedCapabilityRejection(error)) markFailure(target.adapter.id, query.capabilityId, error)
          throw error
        }
      }

      return {
        getSnapshot,
        subscribe: (handler: PluginRuntimeEventHandler): (() => void) => {
          handlers.add(handler)
          return () => {
            handlers.delete(handler)
          }
        },
        sendCommand,
        receiveRealtimeInput,
        commandEventHistory,
        invokeQuery,
        validateObjectDeletion: (objectId, objects): void => {
          for (const { connection } of connections) connection.validateObjectDeletion?.(objectId, objects)
        },
        observeCommittedEvents: async (events: ReadonlyArray<SceneEvent>): Promise<void> => {
          for (const event of events) {
            if (event.type === 'object.upserted') {
              committedObjects.set(event.object.id, event.object)
              if (pendingUpserts.get(event.object.id) === event.object) pendingUpserts.delete(event.object.id)
            }
            if (event.type === 'object.deleted') committedObjects.delete(event.objectId)
          }
          const observers = connections.filter(({ adapter }) => !unavailableObservers.has(adapter.id))
          const observations = await Promise.allSettled(observers.map(async ({ connection }) => await connection.observeCommittedEvents(events)))
          observations.forEach((result, index) => {
            if (result.status === 'rejected') {
              unavailableObservers.add(observers[index]!.adapter.id)
              markFailure(observers[index]!.adapter.id, 'observe-committed-events', result.reason)
              console.error(`plugin runtime ${observers[index]!.adapter.id} failed to observe committed events:`, result.reason)
            } else {
              markHealthy(observers[index]!.adapter.id, 'observe-committed-events')
            }
          })
          const reconcilers = observers.filter(({ adapter }) => !unavailableObservers.has(adapter.id))
          const reconciliations = await Promise.allSettled(reconcilers.map(async ({ connection }) => await connection.afterCommittedEvents?.(events)))
          reconciliations.forEach((result, index) => {
            if (result.status === 'rejected') {
              unavailableObservers.add(reconcilers[index]!.adapter.id)
              markFailure(reconcilers[index]!.adapter.id, 'after-committed-events', result.reason)
              console.error(`plugin runtime ${reconcilers[index]!.adapter.id} failed to reconcile committed events:`, result.reason)
            } else markHealthy(reconcilers[index]!.adapter.id, 'after-committed-events')
          })
        },
        validateClock: async (clock): Promise<void> => {
          for (const { adapter } of connections) assertAvailable(adapter.id)
          await Promise.all(connections.map(({ connection }) => connection.validateClock?.(clock)))
        },
        setClock: async (clock): Promise<void> => {
          for (const { adapter } of connections) assertAvailable(adapter.id)
          await Promise.all(connections.map(({ connection }) => connection.validateClock?.(clock)))
          const results = await Promise.allSettled(connections.map(({ connection }) => connection.setClock(clock)))
          results.forEach((result, index) => {
            if (result.status === 'rejected') markFailure(connections[index]!.adapter.id, 'set-clock', result.reason)
            else markHealthy(connections[index]!.adapter.id, 'set-clock')
          })
          const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected')
          if (failures.length > 0) throw new AggregateError(failures.map(failure => failure.reason), 'one or more plugin Runtimes rejected the simulation clock')
        },
        advanceTo: async (clock): Promise<void> => {
          for (const { adapter } of connections) assertAvailable(adapter.id)
          const simulated = connections.filter(({ adapter }) => adapter.clock === 'simulation')
          const unsupported = simulated.filter(({ connection }) => connection.advanceTo === undefined)
          if (unsupported.length > 0) throw new Error(`Plugin Runtimes do not support exact advancement: ${unsupported.map(({ adapter }) => adapter.id).join(', ')}`)
          await Promise.all(connections.map(({ connection }) => connection.validateClock?.(clock)))
          // One boundary is presented to every plugin before consequences are
          // committed by the scene. This preserves symmetric peer coupling.
          const results = await Promise.allSettled(simulated.map(({ connection }) => connection.advanceTo!(clock)))
          results.forEach((result, index) => {
            if (result.status === 'rejected') markFailure(simulated[index]!.adapter.id, 'advance-to', result.reason)
            else markHealthy(simulated[index]!.adapter.id, 'advance-to')
          })
          const failures = results.flatMap((result, index) => result.status === 'rejected'
            ? [{ runtimeId: simulated[index]!.adapter.id, reason: result.reason }]
            : [])
          if (failures.length > 0) {
            const detail = failures.map(({ runtimeId, reason }) => `${runtimeId}: ${reason instanceof Error ? reason.message : String(reason)}`).join('; ')
            throw new AggregateError(failures.map(failure => failure.reason), `Plugin Runtime exact advancement failed — ${detail}`)
          }
        },
        checkpoint: async (): Promise<void> => {
          for (const { adapter } of connections) assertAvailable(adapter.id)
          const simulated = connections.filter(({ adapter }) => adapter.clock === 'simulation')
          const unsupported = simulated.filter(({ connection }) => connection.checkpoint === undefined)
          if (unsupported.length > 0) throw new Error(`Plugin Runtimes do not support checkpoints: ${unsupported.map(({ adapter }) => adapter.id).join(', ')}`)
          await Promise.all(simulated.map(({ connection }) => connection.checkpoint!()))
        },
        health: (): ReadonlyArray<PluginRuntimeHealth> =>
          [...healthByRuntime.values()]
            .map((health) => {
              const local = connections
                .find((target) => target.adapter.id === health.runtimeId)
                ?.connection.health?.()
                .find((entry) => entry.runtimeId === health.runtimeId)
              return health.state === 'failed' ? health : local && local.state !== 'ready' ? local : health
            })
            .sort((left, right) => left.runtimeId.localeCompare(right.runtimeId)),
        close: async (): Promise<void> => {
          for (const unsubscribe of unsubscribes) unsubscribe()
          handlers.clear()
          const results = await Promise.allSettled(connections.map(({ connection }) => connection.close()))
          const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected')
          if (failures.length > 0) throw new AggregateError(failures.map(failure => failure.reason), 'one or more plugin Runtimes failed to close')
        },
      }
      } catch (error) {
        for (const unsubscribe of unsubscribes) unsubscribe()
        await Promise.allSettled(connections.map(({ connection }) => connection.close()))
        throw error
      }
    },
  }
}
