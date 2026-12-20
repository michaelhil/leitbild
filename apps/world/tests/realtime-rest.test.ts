import { describe, expect, test } from 'bun:test'
import { createRestFold, createSceneRealtimeManager, REST_FOLD_MAX, type RealtimeOutboundMessage } from '../src/core/api/realtime.ts'
import type { SceneRegistry } from '../src/core/scenes/registry.ts'
import type { SceneEventNotification } from '../src/core/scenes/runtime.ts'
import type { SceneId } from '../src/core/model/index.ts'
import type { PluginRuntimeRealtimeMessage } from '../src/simulation/protocol.ts'

// Six screens of one scene out of sight still received its every event batch (60 kB/s for the off-site power item:
// four plant objects upserted whole every second). A connection whose screens are all out of sight rests: the scene
// folds what happens and sends the fold when one is in sight again.

type Event = SceneEventNotification['events'][number]
const upsert = (id: string, revision: number): Event => ({ type: 'object.upserted', object: { id, revision } }) as unknown as Event
const deleted = (id: string): Event => ({ type: 'object.deleted', objectId: id }) as unknown as Event
const clock = (at: string): Event => ({ type: 'clock.updated', clock: { at } }) as unknown as Event
const signal = (n: number): Event => ({ type: 'interaction.signal.received', signal: { n } }) as unknown as Event
const sceneId = 'scene-rest' as SceneId
const pluginChanged = (revision: number): PluginRuntimeRealtimeMessage => ({ type: 'plugin.data.changed', at: 't2', payload: { pluginId: 'p', revision } }) as unknown as PluginRuntimeRealtimeMessage

const run = () => {
  let handler: ((notification: SceneEventNotification) => void) | null = null
  let loaded = true
  const watches: Array<readonly [SceneId, boolean]> = []
  let seq = 1
  const runtime = {
    subscribe: (next: typeof handler) => { handler = next; return () => { handler = null } },
    snapshot: () => ({ seq, scene: { preparedId: 'scene-rest' }, objects: [] }),
    roles: () => null,
    plugins: () => [],
  }
  const registry = {
    workspaceId: 'workspace-rest',
    get: (id: SceneId) => (id === sceneId && loaded ? runtime : undefined),
    acquireLease: () => () => {},
    screenJoined: async () => {},
    watching: (id: SceneId, watched: boolean) => { watches.push([id, watched]) },
    loadedCompiledScene: () => null,
  } as unknown as SceneRegistry
  const sent = new Map<string, RealtimeOutboundMessage[]>()
  const realtime = createSceneRealtimeManager<string>({
    registry,
    send: (client, text) => { sent.set(client, [...(sent.get(client) ?? []), JSON.parse(text) as RealtimeOutboundMessage]) },
    sendReady: () => {},
    perspectiveOf: () => null,
  })
  const emit = (events: Event[], realtimeMessages?: SceneEventNotification['realtimeMessages']): void => {
    seq += 1
    handler!({ type: 'event.notification', events, ...(realtimeMessages === undefined ? {} : { realtimeMessages }) })
  }
  return { realtime, emit, sent: (client: string) => sent.get(client) ?? [], seq: () => seq, watches, setLoaded: (next: boolean) => { loaded = next } }
}

describe('a resting connection hears what it missed, folded, when it wakes', () => {
  test('nothing is sent at rest; waking sends each object\'s last state, the last clock and every other event in order', () => {
    const { realtime, emit, sent, seq } = run()
    realtime.addClient(sceneId, 'resting')
    realtime.addClient(sceneId, 'awake')
    realtime.rest(sceneId, 'resting', true)
    emit([upsert('plant-a', 1), upsert('plant-b', 1), clock('t1')])
    emit([signal(1), upsert('plant-a', 2), clock('t2')])
    emit([deleted('plant-b'), upsert('plant-c', 1)], [pluginChanged(1), pluginChanged(2)])
    expect(sent('resting')).toEqual([])
    expect(sent('awake')).toHaveLength(4)
    realtime.rest(sceneId, 'resting', false)
    const [events, messages] = sent('resting')
    expect(events).toMatchObject({ type: 'events', sceneId: sceneId, snapshotSeq: seq(), events: [signal(1), upsert('plant-a', 2), clock('t2'), deleted('plant-b'), upsert('plant-c', 1)] })
    expect(messages).toMatchObject({ type: 'runtime.realtime', messages: [{ type: 'plugin.data.changed', payload: { pluginId: 'p', revision: 2 } }] })
    // awake again, it hears every batch as it comes
    emit([upsert('plant-a', 3)])
    expect(sent('resting')).toHaveLength(3)
  })

  test('a rest with nothing missed sends nothing on waking; waking awake, or resting when not attached, changes nothing', () => {
    const { realtime, emit, sent } = run()
    realtime.addClient(sceneId, 'screen')
    realtime.rest(sceneId, 'screen', false)
    realtime.rest(sceneId, 'stranger', true)
    realtime.rest(sceneId, 'screen', true)
    realtime.rest(sceneId, 'screen', false)
    expect(sent('screen')).toEqual([])
    emit([upsert('plant-a', 1)])
    expect(sent('screen')).toHaveLength(1)
  })

  test('a fold that outgrows its bound wakes the connection by itself', () => {
    const { realtime, emit, sent } = run()
    realtime.addClient(sceneId, 'screen')
    realtime.rest(sceneId, 'screen', true)
    for (let n = 0; n < REST_FOLD_MAX; n++) emit([signal(n)])
    expect(sent('screen')).toEqual([])
    emit([signal(REST_FOLD_MAX)])
    expect(sent('screen')).toHaveLength(1)
    expect((sent('screen')[0] as unknown as { readonly events: Event[] }).events).toHaveLength(REST_FOLD_MAX + 1)
    emit([signal(-1)])
    expect(sent('screen')).toHaveLength(2)
  })

  test('a connection that leaves at rest leaves its fold', () => {
    const { realtime, emit, sent } = run()
    realtime.addClient(sceneId, 'screen')
    realtime.rest(sceneId, 'screen', true)
    emit([upsert('plant-a', 1)])
    realtime.removeClient(sceneId, 'screen')
    realtime.addClient(sceneId, 'screen')
    realtime.rest(sceneId, 'screen', false)
    expect(sent('screen')).toEqual([])
  })
})

describe('the scene hears whether any screen of it is in sight', () => {
  test('in sight while any connection is awake; told on each change only, and again for each scene it loads', () => {
    const { realtime, watches, setLoaded } = run()
    realtime.addClient(sceneId, 'a')
    realtime.addClient(sceneId, 'b')
    realtime.rest(sceneId, 'a', true)
    expect(watches).toEqual([[sceneId, true]])
    realtime.rest(sceneId, 'b', true)
    realtime.rest(sceneId, 'b', true)
    expect(watches).toEqual([[sceneId, true], [sceneId, false]])
    realtime.rest(sceneId, 'a', false)
    expect(watches.at(-1)).toEqual([sceneId, true])
    // The last awake connection leaves: none in sight.
    realtime.removeClient(sceneId, 'a')
    expect(watches.at(-1)).toEqual([sceneId, false])
    realtime.removeClient(sceneId, 'b')
    expect(watches).toHaveLength(4)
    // A scene closed and loaded again under its connections is told afresh.
    realtime.addClient(sceneId, 'c')
    expect(watches.at(-1)).toEqual([sceneId, true])
    setLoaded(false)
    realtime.reconcile()
    setLoaded(true)
    realtime.reconcile()
    expect(watches.slice(-2)).toEqual([[sceneId, true], [sceneId, true]])
  })
})

describe('the fold', () => {
  test('an object deleted and upserted again stands at its last place', () => {
    const fold = createRestFold()
    fold.addEvents([upsert('a', 1), upsert('b', 1), deleted('a'), signal(1), upsert('a', 2)])
    expect(fold.events()).toEqual([upsert('b', 1), signal(1), upsert('a', 2)])
    expect(fold.size()).toBe(3)
  })
})
