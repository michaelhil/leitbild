import { afterEach, describe, expect, test } from 'bun:test'
import type { ObjectId, SceneId } from '../src/core/model/index.ts'
import { workspaceIdSchema } from '@leitbild/contracts'
import { configureActiveWorkspace } from '../src/ui/workspace-context.ts'
import {
  deleteScene,
  joinScene,
  resetScene,
  invokeSceneCapability,
  querySceneCapability,
  fetchSceneExecution,
  readSceneObject,
  syncSceneSnapshot,
} from '../src/ui/scene-client.ts'

const originalFetch = globalThis.fetch
const workspaceId = workspaceIdSchema.parse('11111111-1111-4111-8111-111111111111')
const apiPrefix = `/api/workspaces/${workspaceId}/world`

configureActiveWorkspace(workspaceId)

const installFetch = (
  handler: (input: string | URL | Request, init: RequestInit | undefined) => Response,
): void => {
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit): Promise<Response> =>
    handler(input, init)) as typeof fetch
}

afterEach(() => {
  globalThis.fetch = originalFetch
})

describe('scene client', () => {
  test('uses the scene API paths for join, snapshot, and delete', async () => {
    const calls: string[] = []
    installFetch((input, init) => {
      const path = String(input)
      calls.push(`${init?.method ?? 'GET'} ${path}`)
      if (init?.method === 'DELETE') {
        return new Response(JSON.stringify({ id: 'scene-test', deleted: true }), { status: 200 })
      }
      return new Response(JSON.stringify({ id: 'scene-test', snapshot: { objects: [], seq: 0 } }), { status: 200 })
    })

    await joinScene('scene-test' as SceneId)
    await syncSceneSnapshot('scene-test' as SceneId)
    await deleteScene('scene-test' as SceneId)

    expect(calls).toEqual([
      `GET ${apiPrefix}/scenes/scene-test?scene=declarations`,
      `GET ${apiPrefix}/scenes/scene-test/snapshot?scene=declarations`,
      `DELETE ${apiPrefix}/scenes/scene-test`,
    ])
  })

  test('sends typed inputs through the scene Capability endpoint', async () => {
    let recordedBody = ''
    installFetch((input, init) => {
      expect(String(input)).toBe(`${apiPrefix}/scenes/scene-test/capabilities/world.fixture.assign/invoke`)
      expect(init?.method).toBe('POST')
      recordedBody = String(init?.body ?? '')
      return new Response(JSON.stringify({ kind: 'command', result: { ok: true }, replayed: false }), { status: 200 })
    })

    const response = await invokeSceneCapability('scene-test' as SceneId, {
      capabilityId: 'world.fixture.assign',
      input: { value: 1 },
    })

    expect(response.kind).toBe('command')
    expect(JSON.parse(recordedBody)).toEqual({
      input: { value: 1 },
    })
  })

  test('returns the direct result of a query Capability without rebuilding a plugin envelope', async () => {
    let recordedBody = ''
    installFetch((input, init) => {
      expect(String(input)).toBe(`${apiPrefix}/scenes/scene-test/capabilities/world.weather.map-features/invoke`)
      recordedBody = String(init?.body ?? '')
      return new Response(JSON.stringify({ kind: 'query', result: { features: [{ id: 'weather-test' }] } }), { status: 200 })
    })

    const result = await querySceneCapability<{ readonly features: ReadonlyArray<{ readonly id: string }> }>(
      'scene-test' as SceneId,
      'world.weather.map-features',
      { zoom: 10 },
    )

    expect(result.features[0]?.id).toBe('weather-test')
    expect(JSON.parse(recordedBody)).toEqual({ input: { zoom: 10 } })
  })

  test('reads execution through the discoverable Workspace capability', async () => {
    installFetch((input, init) => {
      expect(String(input)).toBe(`/api/workspaces/${workspaceId}/capabilities/world.scene.execution.read/invoke`)
      expect(init?.method).toBe('POST')
      expect(JSON.parse(String(init?.body))).toEqual({
        resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: 'scene-test' },
        input: {}, actor: { kind: 'human' },
      })
      return new Response(JSON.stringify({
        result: { playback: 'paused', pace: 'realtime', currentSimulationTime: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-01T10:00:00.000Z', maximumPace: { available: true }, acceleration: null },
      }), { status: 200 })
    })

    const response = await fetchSceneExecution('scene-test' as SceneId)

    expect(response).toMatchObject({ playback: 'paused', pace: 'realtime' })
  })

  test('reads one object as the scene holds it through the read-object Capability, validated', async () => {
    const object = { id: 'layout-one', label: 'Layout', kind: 'facility', pluginId: 'physical-layout', lifecycle: 'active', revision: 0, spatial: { frame: { kind: 'wgs84' } },
      operational: { status: 'available', priority: 'normal', mode: 'simulated' }, alerts: [], provenance: { source: 'import' },
      timestamps: { createdAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-01T10:00:00.000Z' }, pluginData: { retained: true } }
    let answer: unknown = object
    const calls: Array<{ readonly path: string; readonly body: unknown }> = []
    installFetch((input, init) => {
      calls.push({ path: String(input), body: JSON.parse(String(init?.body)) })
      return new Response(JSON.stringify({ result: answer }), { status: 200 })
    })

    expect(await readSceneObject('scene-test' as SceneId, 'layout-one' as ObjectId)).toEqual(object as never)
    expect(calls).toEqual([{ path: `/api/workspaces/${workspaceId}/capabilities/world.scene.read-object/invoke`, body: {
      resource: { workspaceId, moduleId: 'world', type: 'world.scene', id: 'scene-test' }, input: { objectId: 'layout-one' }, actor: { kind: 'human' },
    } }])
    answer = { ...object, id: 'layout-two' }
    await expect(readSceneObject('scene-test' as SceneId, 'layout-one' as ObjectId)).rejects.toThrow('answered object layout-two')
    answer = { id: 'layout-one' }
    await expect(readSceneObject('scene-test' as SceneId, 'layout-one' as ObjectId)).rejects.toThrow()
  })

  test('does not accept scene replacement on join or reset', async () => {
    const calls: Array<{ readonly path: string; readonly method: string; readonly body: string }> = []
    installFetch((input, init) => {
      calls.push({ path: String(input), method: init?.method ?? 'GET', body: String(init?.body ?? '') })
      return new Response(JSON.stringify({ id: 'scene-test', snapshot: { objects: [], seq: 0 } }), { status: 200 })
    })

    await joinScene('scene-test' as SceneId)
    await resetScene('scene-test' as SceneId)

    expect(calls).toEqual([
      { path: `${apiPrefix}/scenes/scene-test?scene=declarations`, method: 'GET', body: '' },
      { path: `${apiPrefix}/scenes/scene-test/reset?scene=declarations`, method: 'POST', body: '' },
    ])
  })

  test('throws visible errors for failed API responses', async () => {
    installFetch(() => new Response('nope', { status: 503 }))

    await expect(joinScene('scene-test' as SceneId)).rejects.toThrow('scene join failed: 503')
  })
})
