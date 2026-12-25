import { describe, expect, test } from 'bun:test'
import { newWorkspaceId } from '@leitbild/contracts'
import { mkdir, mkdtemp, symlink, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { gunzipSync } from 'node:zlib'
import { TileType } from 'pmtiles'
import { writePmtilesArchive } from '../src/map/pmtiles-writer.ts'
import { actorIdSchema, nowIso, type SceneId, type SceneEvent } from '../src/core/model/index.ts'
import type { Actor } from '../src/core/scenes/actors.ts'
import { createHealthDetails, createServer, staticContentTypeForPath } from '../src/core/api/server.ts'
import { createWorldWorkspaceRuntimeRegistry } from '../src/core/workspaces/runtime-registry.ts'
import { createWorldModuleState } from '../src/core/workspaces/module-state.ts'
import { createSceneRealtimeManager, type RealtimeEventBatchMessage, type RealtimeOutboundMessage } from '../src/core/api/realtime.ts'
import { createSceneRegistry, type SceneRegistry } from '../src/core/scenes/registry.ts'
import { createLocalWeatherPluginRuntimeAdapter } from '../src/plugins/weather/sim/adapter.ts'
import { createManualIdleTimer, createTestSceneRuntimeResolver, testSceneAuthoring } from './helpers.ts'
import { fixtureCommandIds, createFixturePluginRuntimeAdapter } from './fixtures/fixture-runtime.ts'
import { responseScene } from './fixtures/scenes.ts'

interface CapturedRealtimeClient {
  readonly events: SceneEvent[]
  readonly eventMessages: RealtimeEventBatchMessage[]
  readonly readyMessages: string[]
}

const operatorActor: Actor = {
  id: actorIdSchema.parse('actor:operator'),
  label: 'Test operator',
  role: 'operator',
}

const captureRealtimeMessage = (
  targetClient: CapturedRealtimeClient,
  text: string,
): void => {
  const message = JSON.parse(text) as RealtimeOutboundMessage
  if (message.type !== 'events') return
  targetClient.eventMessages.push(message)
  targetClient.events.push(...message.events)
}

const waitForMovingObjectEvent = async (
  client: CapturedRealtimeClient,
  objectId: string,
): Promise<void> => {
  await new Promise<void>((resolve, reject): void => {
    const timeout = setTimeout(() => {
      reject(new Error(`timed out waiting for moving object event: ${objectId}`))
    }, 10_000)

    const poll = (): void => {
      const moving = client.events.some(event =>
        event.type === 'object.upserted'
        && event.object?.id === objectId
        && (event.object.spatial?.position?.speedMps ?? 0) > 0)
      if (!moving) {
        setTimeout(poll, 25)
        return
      }
      clearTimeout(timeout)
      resolve()
    }
    poll()
  })
}

describe('server health', () => {
  test('routes both regional and overview tiles through the artifact handler', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-map-routes-'))
    const workspaces = createWorldWorkspaceRuntimeRegistry({ dataDir, moduleState: createWorldModuleState({ dataDir }), sceneRuntimeResolver: createTestSceneRuntimeResolver(), ...testSceneAuthoring(), runtimeAdapters: [] })
    const server = createServer({ workspaces, featuredDefinitions: { definitions: [], listed: [] }, port: 0, bindHost: '127.0.0.1', mapArtifacts: { rootDir: dataDir } })
    try {
      for (const source of ['current', 'overview']) {
        const response = await fetch(`http://127.0.0.1:${server.port}/map/tiles/${source}/0/0/0.mvt`)
        expect(response.status).toBe(503) // Missing artifact, not an unregistered route.
        expect(await response.json()).toMatchObject({ error: 'vector map artifact unavailable' })
      }
      await mkdir(join(dataDir, 'current'))
      const tileBytes = new Uint8Array(4_096).map((_, index) => index % 7)
      await Bun.write(join(dataDir, 'current', 'norway.pmtiles'), writePmtilesArchive({
        tiles: [{ z: 0, x: 0, y: 0, data: tileBytes }],
        tileType: TileType.Mvt,
        bounds: { minLon: -180, minLat: -85, maxLon: 180, maxLat: 85 },
        center: { lon: 0, lat: 0, zoom: 0 },
      }))
      // The HTTP server must pass the module's own gzip coding through unchanged.
      const coded = await fetch(`http://127.0.0.1:${server.port}/map/tiles/current/0/0/0.mvt`, {
        headers: { 'Accept-Encoding': 'gzip' },
        decompress: false,
      })
      expect(coded.headers.get('content-encoding')).toBe('gzip')
      expect(coded.headers.get('vary')).toBe('Accept-Encoding, Origin')
      // Synergon's pages may read the map, also where a tile is missing; no other site may, and nothing but the map.
      const allowed = async (path: string, origin: string): Promise<string | null> =>
        (await fetch(`http://127.0.0.1:${server.port}${path}`, { headers: { Origin: origin } })).headers.get('access-control-allow-origin')
      expect(await allowed('/map/style.json', 'https://synergon.mightwork.ai')).toBe('https://synergon.mightwork.ai')
      expect(await allowed('/map/tiles/current/0/0/0.mvt', 'https://synergon.mightwork.ai')).toBe('https://synergon.mightwork.ai')
      expect(await allowed('/map/tiles/current/0/0/9.mvt', 'https://synergon.mightwork.ai')).toBe('https://synergon.mightwork.ai')
      expect(await allowed('/map/style.json', 'https://example.org')).toBeNull()
      expect(await allowed('/health', 'https://synergon.mightwork.ai')).toBeNull()
      expect(new Uint8Array(gunzipSync(new Uint8Array(await coded.arrayBuffer())))).toEqual(tileBytes)
      await mkdir(join(dataDir, 'overview'))
      await Bun.write(join(dataDir, 'overview', 'current.pmtiles'), '0123456789')
      const ranged = await fetch(`http://127.0.0.1:${server.port}/map/tiles/overview.pmtiles`, { headers: { Range: 'bytes=2-5' } })
      expect(ranged.status).toBe(206)
      expect(ranged.headers.get('content-length')).toBe('4')
      expect(await ranged.text()).toBe('2345')
      const fontDir = join(dataDir, 'fonts', 'Noto Sans Regular')
      await mkdir(fontDir, { recursive: true })
      await Bun.write(join(fontDir, '0-255.pbf'), new Uint8Array([10, 0]))
      const style = await fetch(`http://127.0.0.1:${server.port}/map/style.json`).then(response => response.json()) as { glyphs: string }
      expect(style.glyphs).toMatch(/^\/map\/fonts\/\{fontstack\}\/\{range\}\.pbf\?build=\d+$/)
      const glyph = await fetch(`http://127.0.0.1:${server.port}${style.glyphs.replace('{fontstack}', 'Noto%20Sans%20Regular').replace('{range}', '0-255')}`)
      expect(glyph.headers.get('content-type')).toBe('application/x-protobuf')
      expect(new Uint8Array(await glyph.arrayBuffer())).toEqual(new Uint8Array([10, 0]))
    } finally { await server.stop(); await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
  })
  test('serves the light embed page for embedded views and the app page for other Workspace routes', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-embed-route-'))
    const uiDistPath = join(dataDir, 'ui')
    await mkdir(uiDistPath)
    await Bun.write(join(uiDistPath, 'index.html'), 'app page')
    await Bun.write(join(uiDistPath, 'embed.html'), 'embed page')
    const workspaces = createWorldWorkspaceRuntimeRegistry({ dataDir, moduleState: createWorldModuleState({ dataDir }), sceneRuntimeResolver: createTestSceneRuntimeResolver(), ...testSceneAuthoring(), runtimeAdapters: [] })
    const server = createServer({ workspaces, featuredDefinitions: { definitions: [], listed: [] }, port: 0, bindHost: '127.0.0.1', uiDistPath, mapArtifacts: { rootDir: dataDir } })
    try {
      const workspaceId = newWorkspaceId()
      const embed = await fetch(`http://127.0.0.1:${server.port}/workspaces/${workspaceId}/world/embed/process-plant.display`)
      expect(await embed.text()).toBe('embed page')
      expect(embed.headers.get('cache-control')).toBe('no-cache')
      const app = await fetch(`http://127.0.0.1:${server.port}/workspaces/${workspaceId}/world/scenes/scene-1`)
      expect(await app.text()).toBe('app page')
    } finally { await server.stop(); await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
  })

  test('lets browsers keep content-addressed assets for good and revalidate the pages that name them', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-asset-cache-'))
    const uiDistPath = join(dataDir, 'ui')
    await mkdir(join(uiDistPath, 'assets', 'world', 'scene-previews'), { recursive: true })
    await Bun.write(join(uiDistPath, 'index.html'), 'app page')
    await Bun.write(join(uiDistPath, 'embed.html'), 'embed page')
    await Bun.write(join(uiDistPath, 'assets', 'world', 'embed-Bq3x_9Zk.js'), 'chunk')
    await Bun.write(join(uiDistPath, 'assets', 'world', 'scene-previews', 'halden-960.04aeacb1.webp'), 'preview')
    await Bun.write(join(uiDistPath, 'robots.txt'), 'robots')
    const workspaces = createWorldWorkspaceRuntimeRegistry({ dataDir, moduleState: createWorldModuleState({ dataDir }), sceneRuntimeResolver: createTestSceneRuntimeResolver(), ...testSceneAuthoring(), runtimeAdapters: [] })
    const server = createServer({ workspaces, featuredDefinitions: { definitions: [], listed: [] }, port: 0, bindHost: '127.0.0.1', uiDistPath, mapArtifacts: { rootDir: dataDir } })
    const cacheControl = async (path: string): Promise<string | null> => {
      const response = await fetch(`http://127.0.0.1:${server.port}${path}`)
      expect([path, response.status]).toEqual([path, 200])
      await response.arrayBuffer()
      return response.headers.get('cache-control')
    }
    try {
      const workspaceId = newWorkspaceId()
      for (const path of ['/assets/world/embed-Bq3x_9Zk.js', '/assets/world/scene-previews/halden-960.04aeacb1.webp']) {
        expect([path, await cacheControl(path)]).toEqual([path, 'public, max-age=31536000, immutable'])
      }
      for (const path of [`/workspaces/${workspaceId}/world/embed/process-plant.display`, `/workspaces/${workspaceId}/world/scenes/scene-1`, '/embed.html']) {
        expect([path, await cacheControl(path)]).toEqual([path, 'no-cache'])
      }
      // Outside assets/world nothing is content-addressed: the browser's own rules apply.
      expect(await cacheControl('/robots.txt')).toBeNull()
    } finally { await server.stop(); await workspaces.shutdown(); await rm(dataDir, { recursive: true, force: true }) }
  })

  test('serves module worker assets with a JavaScript MIME type', () => {
    expect(staticContentTypeForPath('/assets/maplibre-gl-worker-hash.mjs')).toBe('application/javascript')
    expect(staticContentTypeForPath('/assets/OperationalMap-hash.js')).toBe('application/javascript')
    expect(staticContentTypeForPath('/assets/index-hash.css')).toBe('text/css')
    expect(staticContentTypeForPath('/assets/leitbild-symbols.svg')).toBe('image/svg+xml')
    expect(staticContentTypeForPath('/assets/unknown.bin')).toBe('application/octet-stream')
  })

  test('reports process, storage, scene, and realtime details', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-health-test-'))
    const mapRoot = await mkdtemp(join(tmpdir(), 'leitbild-map-health-test-'))
    const releaseDir = join(mapRoot, 'releases', 'leitbild-osm-norway', 'health-build')
    const glyphDir = join(mapRoot, 'fonts', 'Noto Sans Regular')
    await mkdir(releaseDir, { recursive: true })
    await mkdir(glyphDir, { recursive: true })
    await Bun.write(join(releaseDir, 'norway.pmtiles'), 'pmtiles')
    await Bun.write(join(glyphDir, '0-255.pbf'), 'glyphs')
    await symlink(releaseDir, join(mapRoot, 'current'), 'junction')
    const registry = createSceneRegistry({
      dataDir,
      workspaceId: newWorkspaceId(),
      sceneRuntimeResolver: createTestSceneRuntimeResolver(),
      ...testSceneAuthoring(),
      runtimeAdapters: [
        createFixturePluginRuntimeAdapter(),
        createLocalWeatherPluginRuntimeAdapter(),
      ],
    })
    const runtime = await registry.create({ preparedId: 'test-response' })
    try {
      const details = await createHealthDetails({ registry, mapArtifacts: { rootDir: mapRoot } })

      expect(details.ok).toBe(true)
      expect(details.process.memory.rssBytes).toBeGreaterThan(0)
      expect(details.registry.dataDir).toContain(join('workspaces', registry.workspaceId, 'world'))
      expect(details.registry.storage.totalBytes).toBeGreaterThan(0)
      expect(details.registry.scenes).toContainEqual(expect.objectContaining({
        id: runtime.id,
        loaded: true,
        objectCount: responseScene.initialObjects.length,
        snapshotSeq: runtime.snapshot().seq,
      }))
      expect(details.realtime.websocketClientCount).toBe(0)
      expect(details.realtime.subscribedSceneCount).toBe(0)
      expect(details.mapArtifacts.status).toBe('ready')
      expect(details.mapArtifacts.activeBuildId).toBe('health-build')
      expect(details.mapArtifacts.currentPmtiles.sizeBytes).toBeGreaterThan(0)
      expect(details.mapArtifacts.glyphProbe.available).toBe(true)
      expect(details.mapArtifacts.terrain.available).toBe(false)
      expect(details.mapArtifacts.terrain.tileTemplate).toBe('/map/terrain/current/{z}/{x}/{y}.png')
    } finally {
      await registry.close(runtime.id)
    }
  })

  test('resubscribes realtime clients after a scene reset recreates the runtime', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-server-realtime-test-'))
    const registry = createSceneRegistry({
      dataDir,
      workspaceId: newWorkspaceId(),
      sceneRuntimeResolver: createTestSceneRuntimeResolver(),
      ...testSceneAuthoring(),
      runtimeAdapters: [
        createFixturePluginRuntimeAdapter(),
        createLocalWeatherPluginRuntimeAdapter(),
      ],
    })
    const client: CapturedRealtimeClient = { events: [], eventMessages: [], readyMessages: [] }
    const realtime = createSceneRealtimeManager<CapturedRealtimeClient>({
      registry,
      perspectiveOf: () => null,
      send: captureRealtimeMessage,
      sendReady: (targetClient, message) => {
        targetClient.readyMessages.push(message.preparedId ?? '')
      },
    })
    let sceneId: SceneId | undefined
    try {
      const runtimeBeforeReset = await registry.create({ preparedId: 'test-response' })
      sceneId = runtimeBeforeReset.id
      realtime.addClient(sceneId, client)
      expect(realtime.status().subscribedSceneCount).toBe(1)
      expect(client.readyMessages).toContain('test-response')

      await registry.reset(sceneId)
      const resetEvent = client.events.find(event => event.type === 'scene.reset')
      expect(resetEvent).toMatchObject({
        type: 'scene.reset',
        previousPreparedId: 'test-response',
        preparedId: 'test-response',
      })
      realtime.reconcile()
      expect(client.readyMessages.filter(id => id === 'test-response')).toHaveLength(2)

      const runtime = registry.get(sceneId)
      if (!runtime) throw new Error('expected scene runtime after reset')
      const outcome = await runtime.invokeCapability(operatorActor, {
        capabilityId: fixtureCommandIds.assign,
        input: { unitId: 'a12', taskId: 'charlie' },
      })
      expect(outcome.kind).toBe('command')
      if (outcome.kind !== 'command') throw new Error('expected command Capability result')
      expect(outcome.result.ok).toBe(true)

      await registry.setExecution(sceneId, { pace: 'maximum' })
      await waitForMovingObjectEvent(client, 'a12')
      const postResetEventMessages = client.eventMessages.filter(message =>
        !message.events.some(event => event.type === 'scene.reset'),
      )
      expect(postResetEventMessages.every(message => message.preparedId === 'test-response')).toBe(true)
      await registry.setExecution(sceneId, { playback: 'paused', pace: 'realtime' })
      realtime.removeClient(sceneId, client)
      expect(realtime.status().subscribedSceneCount).toBe(0)
      expect(registry.get(sceneId)).toBe(runtime)
    } finally {
      realtime.stop()
      if (sceneId) await registry.close(sceneId)
    }
  })

  test('sends realtime ready to every client that joins an already-subscribed scene', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-server-second-client-test-'))
    const registry = createSceneRegistry({
      dataDir,
      workspaceId: newWorkspaceId(),
      sceneRuntimeResolver: createTestSceneRuntimeResolver(),
      ...testSceneAuthoring(),
      runtimeAdapters: [
        createFixturePluginRuntimeAdapter(),
        createLocalWeatherPluginRuntimeAdapter(),
      ],
    })
    const firstClient: CapturedRealtimeClient = { events: [], eventMessages: [], readyMessages: [] }
    const secondClient: CapturedRealtimeClient = { events: [], eventMessages: [], readyMessages: [] }
    const realtime = createSceneRealtimeManager<CapturedRealtimeClient>({
      registry,
      perspectiveOf: () => null,
      send: captureRealtimeMessage,
      sendReady: (targetClient, message) => {
        targetClient.readyMessages.push(message.preparedId ?? '')
      },
    })
    let sceneId: SceneId | undefined
    try {
      const runtime = await registry.create({ preparedId: 'test-response' })
      sceneId = runtime.id
      realtime.addClient(sceneId, firstClient)
      expect(firstClient.readyMessages).toEqual(['test-response'])
      expect(realtime.status().subscribedSceneCount).toBe(1)

      realtime.addClient(sceneId, secondClient)
      expect(secondClient.readyMessages).toEqual(['test-response'])
      expect(firstClient.readyMessages).toEqual(['test-response'])
      expect(realtime.status().websocketClientCount).toBe(2)
      expect(realtime.status().subscribedSceneCount).toBe(1)

      await registry.reset(sceneId)
      realtime.reconcile()
      expect(firstClient.readyMessages).toEqual(['test-response', 'test-response'])
      expect(secondClient.readyMessages).toEqual(['test-response', 'test-response'])
    } finally {
      realtime.stop()
      if (sceneId) await registry.close(sceneId)
    }
  })

  test('does not snapshot the runtime for pure realtime broadcasts', () => {
    const sceneId = 'scene-runtime-realtime-cache-test' as SceneId
    const handlers = new Set<Parameters<NonNullable<ReturnType<SceneRegistry['get']>>['subscribe']>[0]>()
    let snapshotSeq = 7
    let snapshotCalls = 0
    const runtime = {
      snapshot: () => {
        snapshotCalls += 1
        return {
          objects: [],
          seq: snapshotSeq,
          scene: { preparedId: 'scene:realtime-cache' },
        }
      },
      // A scene without roles: one batch for every connection.
      roles: () => null,
      plugins: () => [],
      events: () => [],
      subscribe: (handler: Parameters<NonNullable<ReturnType<SceneRegistry['get']>>['subscribe']>[0]) => {
        handlers.add(handler)
        return () => handlers.delete(handler)
      },
    } as unknown as NonNullable<ReturnType<SceneRegistry['get']>>
    const registry = {
      get: (id: SceneId) => id === sceneId ? runtime : null,
      acquireLease: () => () => {},
    } as unknown as SceneRegistry
    const messages: RealtimeOutboundMessage[] = []
    const realtime = createSceneRealtimeManager<{ readonly id: string }>({
      registry,
      perspectiveOf: () => null,
      send: (_client, text) => {
        messages.push(JSON.parse(text) as RealtimeOutboundMessage)
      },
      sendReady: () => {},
    })

    realtime.addClient(sceneId, { id: 'client:1' })
    const setupSnapshotCalls = snapshotCalls
    for (const handler of handlers) {
      handler({
        type: 'event.notification',
        events: [],
        realtimeMessages: [{ type: 'test.motion', at: nowIso(), payload: { x: 1 } }],
      })
    }
    expect(snapshotCalls).toBe(setupSnapshotCalls)
    expect(messages.at(-1)).toMatchObject({
      type: 'runtime.realtime',
      snapshotSeq: 7,
    })

    snapshotSeq = 8
    for (const handler of handlers) {
      handler({
        type: 'event.notification',
        events: [{ type: 'test.event', seq: 8, at: nowIso() } as unknown as SceneEvent],
      })
    }
    expect(snapshotCalls).toBe(setupSnapshotCalls + 1)
    expect(messages.at(-1)).toMatchObject({
      type: 'events',
      snapshotSeq: 8,
    })
    realtime.stop()
  })

  test('closes idle runtimes after the last realtime client leaves', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'leitbild-server-idle-client-test-'))
    const idle = createManualIdleTimer()
    const registry = createSceneRegistry({
      dataDir,
      workspaceId: newWorkspaceId(),
      sceneRuntimeResolver: createTestSceneRuntimeResolver(),
      ...testSceneAuthoring(),
      idleRuntimeCloseDelayMs: 5,
      idleRuntimeCloseTimer: idle.arm,
      runtimeAdapters: [
        createFixturePluginRuntimeAdapter(),
        createLocalWeatherPluginRuntimeAdapter(),
      ],
    })
    const client: CapturedRealtimeClient = { events: [], eventMessages: [], readyMessages: [] }
    const realtime = createSceneRealtimeManager<CapturedRealtimeClient>({
      registry,
      perspectiveOf: () => null,
      send: captureRealtimeMessage,
      sendReady: (targetClient, message) => {
        targetClient.readyMessages.push(message.preparedId ?? '')
      },
    })
    let sceneId: SceneId | undefined
    try {
      const runtime = await registry.create({ preparedId: 'test-response' })
      sceneId = runtime.id
      realtime.addClient(sceneId, client)
      expect(registry.get(sceneId)).toBe(runtime)

      await idle.advance(5)
      expect(registry.get(sceneId)).toBe(runtime)

      realtime.removeClient(sceneId, client)
      await idle.advance(5)
      expect(registry.get(sceneId)).toBeUndefined()
      expect(realtime.status().websocketClientCount).toBe(0)
      expect(realtime.status().subscribedSceneCount).toBe(0)
    } finally {
      realtime.stop()
      if (sceneId) await registry.close(sceneId)
    }
  })
})
