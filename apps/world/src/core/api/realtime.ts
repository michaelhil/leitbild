import type { SceneRegistry } from '../scenes/registry.ts'
import type { SceneEventNotification } from '../scenes/runtime.ts'
import type { SceneStateSnapshot } from '../scenes/state-store.ts'
import { eventVisibleTo } from '../scenes/event-audience.ts'
import { pageEventsOf, pageObjectsOf } from '../plugins/page-objects.ts'
import { sideViewOfCompiledScene, sideViewOfSnapshot } from '../scenes/side-view.ts'
import { isSideView, seesForRoleSet, type CompiledScene, type ObjectAudience, type ObjectId, type RoleSees, type SceneRoles, type SceneId, type SimulationClockState } from '../model/index.ts'
import type { PluginRuntimeRealtimeMessage } from '../../simulation/protocol.ts'
import type { WorkspaceId } from '@leitbild/contracts'

type RealtimeMessageContext = Omit<RealtimeReadyMessage, 'type' | 'clock' | 'epoch' | 'roleIds' | 'snapshot' | 'compiledScene'>

/**
 * A role-scene connection's perspective: the role set it holds and the epoch
 * that set began. Every message it receives carries that epoch, so a screen
 * can tell messages of its current role set from late ones of an older set.
 * A connection to a scene without roles has no perspective epoch.
 */
export interface ClientPerspective {
  readonly roleIds: ReadonlyArray<string>
  readonly epoch: number
}

interface RealtimeSubscription {
  readonly runtime: NonNullable<ReturnType<SceneRegistry['get']>>
  readonly unsubscribe: () => void
  context: RealtimeMessageContext
}

interface SubscriptionReconciliation {
  readonly runtime: NonNullable<ReturnType<SceneRegistry['get']>> | null
  readonly changed: boolean
}

export interface RealtimeStatus {
  readonly websocketClientCount: number
  readonly subscribedSceneCount: number
  readonly scenes: ReadonlyArray<{
    readonly id: SceneId
    readonly websocketClientCount: number
  }>
}

export interface RealtimeReadyMessage {
  readonly type: 'realtime.ready'
  readonly workspaceId: WorkspaceId
  readonly sceneId: SceneId
  readonly preparedId?: string
  readonly snapshotSeq: number
  readonly clock?: SimulationClockState
  /**
   * Role scenes only: the perspective epoch, its role set, and a fresh snapshot
   * and Compiled scene that replace every scene store the screen keeps.
   */
  readonly epoch?: number
  readonly roleIds?: ReadonlyArray<string>
  readonly snapshot?: SceneStateSnapshot
  readonly compiledScene?: CompiledScene
}

export interface RealtimeEventBatchMessage {
  readonly type: 'events'
  readonly workspaceId: WorkspaceId
  readonly sceneId: SceneId
  readonly preparedId?: string
  readonly snapshotSeq: number
  readonly events: SceneEventNotification['events']
  readonly epoch?: number
}

export interface RealtimeRuntimeMessageBatch {
  readonly type: 'runtime.realtime'
  readonly workspaceId: WorkspaceId
  readonly sceneId: SceneId
  readonly preparedId?: string
  readonly snapshotSeq: number
  readonly messages: ReadonlyArray<PluginRuntimeRealtimeMessage>
  readonly epoch?: number
}

export type RealtimeOutboundMessage = RealtimeEventBatchMessage | RealtimeRuntimeMessageBatch

export interface SceneRealtimeManager<Client> {
  readonly addClient: (sceneId: SceneId, client: Client) => void
  readonly removeClient: (sceneId: SceneId, client: Client) => void
  /** Answers a connection whose perspective just changed with a fresh ready snapshot in its new epoch. */
  readonly sendReady: (sceneId: SceneId, client: Client) => void
  /**
   * A connection whose screens are all out of sight rests: what the scene does meanwhile is folded (createRestFold)
   * instead of sent, and waking sends the fold at once. A fold that outgrows REST_FOLD_MAX wakes the connection.
   */
  readonly rest: (sceneId: SceneId, client: Client, resting: boolean) => void
  /** How many connections hold each role, for the public presence route. */
  readonly roleHolders: (sceneId: SceneId) => Readonly<Record<string, number>>
  readonly reconcile: () => void
  readonly status: () => RealtimeStatus
  readonly stop: () => void
}

export const emptyRealtimeStatus = (): RealtimeStatus => ({
  websocketClientCount: 0,
  subscribedSceneCount: 0,
  scenes: [],
})

const realtimeStatusFromClients = <Client>(
  clientsByScene: ReadonlyMap<SceneId, ReadonlySet<Client>>,
  subscribedSceneCount: number,
): RealtimeStatus => {
  const scenes = [...clientsByScene.entries()]
    .map(([id, clients]) => ({ id, websocketClientCount: clients.size }))
    .sort((left, right) => left.id.localeCompare(right.id))
  return {
    websocketClientCount: scenes.reduce((count, item) => count + item.websocketClientCount, 0),
    subscribedSceneCount,
    scenes,
  }
}

/** The entries a resting connection's fold holds at most before it wakes by itself. */
export const REST_FOLD_MAX = 2_000

/**
 * What a resting connection missed, in the order it would have heard it, folded: an object's last upsert or its
 * deletion stands for every change of it before (each upsert carries the whole object), the last clock for every
 * clock before, and a runtime message for every earlier one of its type and plugin; every other event is kept.
 */
export const createRestFold = () => {
  type Event = SceneEventNotification['events'][number]
  const events = new Map<string, Event>()
  const messages = new Map<string, PluginRuntimeRealtimeMessage>()
  let kept = 0
  const put = <Value>(map: Map<string, Value>, key: string, value: Value): void => {
    map.delete(key)
    map.set(key, value)
  }
  const eventKey = (event: Event): string => {
    if (event.type === 'object.upserted') return `object:${event.object.id}`
    if (event.type === 'object.deleted') return `object:${event.objectId}`
    if (event.type === 'clock.updated') return 'clock'
    kept += 1
    return `event:${kept}`
  }
  const messageKey = (message: PluginRuntimeRealtimeMessage): string => {
    const payload = message.payload as { readonly pluginId?: unknown } | null
    return `${message.type}:${typeof payload === 'object' && payload !== null && typeof payload.pluginId === 'string' ? payload.pluginId : ''}`
  }
  return {
    addEvents: (batch: ReadonlyArray<Event>): void => { for (const event of batch) put(events, eventKey(event), event) },
    addMessages: (batch: ReadonlyArray<PluginRuntimeRealtimeMessage>): void => { for (const message of batch) put(messages, messageKey(message), message) },
    size: (): number => events.size + messages.size,
    events: (): ReadonlyArray<Event> => [...events.values()],
    messages: (): ReadonlyArray<PluginRuntimeRealtimeMessage> => [...messages.values()],
  }
}

type RestFold = ReturnType<typeof createRestFold>

/**
 * One batch's wire text, encoded once for each epoch it is sent in: every connection that receives this batch in the
 * same epoch (or without one) gets the same string. Text only differs where the epoch stamped on it does.
 */
const createBatchText = (message: RealtimeOutboundMessage): ((epoch: number | null) => string) => {
  const texts = new Map<number | null, string>()
  return epoch => {
    const known = texts.get(epoch)
    if (known !== undefined) return known
    const text = JSON.stringify(epoch === null ? message : { ...message, epoch })
    texts.set(epoch, text)
    return text
  }
}

type BatchText = ReturnType<typeof createBatchText>

export const createSceneRealtimeManager = <Client>(config: {
  readonly registry: SceneRegistry
  /** Sends a connection a batch's wire text; connections that receive the same batch in the same epoch share one string. */
  readonly send: (client: Client, text: string) => void
  readonly sendReady: (client: Client, message: RealtimeReadyMessage, runtime: RealtimeSubscription['runtime']) => void
  readonly perspectiveOf: (client: Client) => ClientPerspective | null
}): SceneRealtimeManager<Client> => {
  const clientsByScene = new Map<SceneId, Set<Client>>()
  const subscriptionsByScene = new Map<SceneId, RealtimeSubscription>()
  const releasesByClient = new Map<Client, { readonly sceneId: SceneId; readonly release: () => void }>()
  // The connections at rest, with what each missed so far.
  const restingClients = new Map<Client, { readonly sceneId: SceneId; fold: RestFold }>()
  // What each scene's registry was last told of its screens (`watching`), with the loaded scene it was told for.
  const watchTold = new Map<SceneId, { readonly runtime: RealtimeSubscription['runtime'] | null; readonly watched: boolean }>()

  /**
   * The registry hears whether a scene is in sight: while any connection to it is awake. A connection rests when every
   * page it carries is out of sight (shared-run-socket.ts), so a scene nobody looks at holds its clock (registry
   * `watching`, shared-screens scenes only). It is told again for each scene it loads, as a scene not loaded is not held.
   */
  const noteWatch = (sceneId: SceneId): void => {
    const clients = clientsByScene.get(sceneId)
    const watched = clients !== undefined && [...clients].some(client => !restingClients.has(client))
    const runtime = subscriptionsByScene.get(sceneId)?.runtime ?? null
    const told = watchTold.get(sceneId)
    if (clients === undefined) {
      // Its last connection left: out of sight, unless it was so already.
      watchTold.delete(sceneId)
      if (told?.watched !== false) config.registry.watching(sceneId, false)
      return
    }
    if (told !== undefined && told.watched === watched && told.runtime === runtime) return
    watchTold.set(sceneId, { runtime, watched })
    config.registry.watching(sceneId, watched)
  }

  const releaseClientLease = (client: Client): void => {
    const lease = releasesByClient.get(client)
    if (!lease) return
    lease.release()
    releasesByClient.delete(client)
  }

  const ensureClientLease = (sceneId: SceneId, client: Client): void => {
    const lease = releasesByClient.get(client)
    if (lease?.sceneId === sceneId) return
    lease?.release()
    releasesByClient.set(client, {
      sceneId,
      release: config.registry.acquireLease(sceneId, 'realtime'),
    })
  }

  const messageContextForRuntime = (
    sceneId: SceneId,
    runtime: NonNullable<ReturnType<SceneRegistry['get']>>,
  ): RealtimeMessageContext => {
    const snapshot = runtime.snapshot()
    return {
      workspaceId: config.registry.workspaceId,
      sceneId,
      ...(snapshot.scene?.preparedId === undefined ? {} : { preparedId: snapshot.scene.preparedId }),
      snapshotSeq: snapshot.seq,
    }
  }

  const epochOf = (client: Client): number | null => config.perspectiveOf(client)?.epoch ?? null

  /** What a connection missed at rest, sent when it wakes: the folded events, then the folded runtime messages. */
  const sendFold = (sceneId: SceneId, client: Client, fold: RestFold): void => {
    const runtime = subscriptionsByScene.get(sceneId)?.runtime
    if (runtime === undefined) return
    const context = messageContextForRuntime(sceneId, runtime)
    const events = fold.events(), messages = fold.messages()
    if (events.length > 0) config.send(client, createBatchText({ type: 'events', ...context, events })(epochOf(client)))
    if (messages.length > 0) config.send(client, createBatchText({ type: 'runtime.realtime', ...context, messages })(epochOf(client)))
  }

  /** A message to one connection: its batch's text sent, or the message folded while it rests. */
  const deliver = (client: Client, message: RealtimeOutboundMessage, text: BatchText): void => {
    const resting = restingClients.get(client)
    if (resting === undefined) {
      config.send(client, text(epochOf(client)))
      return
    }
    if (message.type === 'events') resting.fold.addEvents(message.events)
    else resting.fold.addMessages(message.messages)
    if (resting.fold.size() <= REST_FOLD_MAX) return
    restingClients.delete(client)
    sendFold(resting.sceneId, client, resting.fold)
  }

  /** What a connection holds of a scene's roles as they now are: one that joined before the scene had them holds none. */
  const perspectiveIn = (declaration: SceneRoles | null, client: Client): ClientPerspective | null => {
    const held = config.perspectiveOf(client)
    return held === null || declaration === null || held.roleIds.some(id => declaration.roles.some(role => role.id === id)) ? held : null
  }

  /**
   * What a connection to a sided scene sees: its role set's union. A sided scene
   * admits connections only with a role set; one without would see nothing.
   */
  const seesOf = (declaration: SceneRoles, client: Client): RoleSees => {
    const perspective = config.perspectiveOf(client)
    return perspective === null ? [] : seesForRoleSet(declaration, perspective.roleIds)
  }

  /** The audience of an object an event names: from this batch first, then the committed projection. */
  const audienceResolver = (
    runtime: NonNullable<ReturnType<SceneRegistry['get']>>,
    events: SceneEventNotification['events'],
  ): ((objectId: ObjectId) => ObjectAudience | undefined) => {
    let committed: ReadonlyMap<ObjectId, ObjectAudience | undefined> | null = null
    const inBatch = new Map<ObjectId, ObjectAudience | undefined>()
    for (const event of events) if (event.type === 'object.upserted') inBatch.set(event.object.id, event.object.audience)
    return objectId => {
      if (inBatch.has(objectId)) return inBatch.get(objectId)
      committed ??= new Map(runtime.snapshot().objects.map(object => [object.id, object.audience]))
      return committed.get(objectId)
    }
  }

  /**
   * A sided scene sends each distinct view its own batch, filtered once per
   * view and encoded once per epoch within it: truth views everything, side
   * views the events their sides see and no runtime realtime messages. An
   * empty batch is not sent.
   */
  const broadcastBySide = (
    declaration: SceneRoles,
    runtime: NonNullable<ReturnType<SceneRegistry['get']>>,
    clients: ReadonlySet<Client>,
    messageContext: RealtimeMessageContext,
    notification: SceneEventNotification,
  ): void => {
    const groups = new Map<string, { readonly sees: RoleSees; readonly clients: Client[] }>()
    for (const client of clients) {
      const sees = seesOf(declaration, client)
      const key = sees === 'all' ? '*' : sees.join(',')
      const group = groups.get(key) ?? { sees, clients: [] }
      group.clients.push(client)
      groups.set(key, group)
    }
    const audienceOf = audienceResolver(runtime, notification.events)
    for (const { sees, clients: members } of groups.values()) {
      const events = sees === 'all' ? notification.events : notification.events.filter(event => eventVisibleTo(event, sees, audienceOf))
      if (events.length > 0) {
        const message: RealtimeEventBatchMessage = { type: 'events', ...messageContext, events }
        const text = createBatchText(message)
        for (const client of members) deliver(client, message, text)
      }
      if (isSideView(sees) || !notification.realtimeMessages || notification.realtimeMessages.length === 0) continue
      const message: RealtimeRuntimeMessageBatch = { type: 'runtime.realtime', ...messageContext, messages: notification.realtimeMessages }
      const text = createBatchText(message)
      for (const client of members) deliver(client, message, text)
    }
  }

  const broadcastToScene = (
    sceneId: SceneId,
    runtime: NonNullable<ReturnType<SceneRegistry['get']>>,
    sceneNotification: SceneEventNotification,
  ): void => {
    const subscription = subscriptionsByScene.get(sceneId)
    if (subscription?.runtime !== runtime) return
    const connected = clientsByScene.get(sceneId)
    if (!connected) return
    const declaration = runtime.roles()
    // A scene with roles tells only who holds one.
    const clients = declaration === null ? connected : new Set([...connected].filter(client => perspectiveIn(declaration, client) !== null))
    // Pages receive each upserted object in its page form, as their scene read carries it.
    const notification = { ...sceneNotification, events: pageEventsOf(runtime.plugins(), sceneNotification.events) }
    const messageContext = notification.events.length > 0
      ? messageContextForRuntime(sceneId, runtime)
      : subscription.context
    subscription.context = messageContext
    if (declaration?.sides !== undefined) {
      broadcastBySide(declaration, runtime, clients, messageContext, notification)
      return
    }
    if (notification.events.length > 0) {
      const message: RealtimeEventBatchMessage = {
        type: 'events',
        ...messageContext,
        events: notification.events,
      }
      const text = createBatchText(message)
      for (const client of clients) deliver(client, message, text)
    }
    if (notification.realtimeMessages && notification.realtimeMessages.length > 0) {
      const message: RealtimeRuntimeMessageBatch = {
        type: 'runtime.realtime',
        ...messageContext,
        messages: notification.realtimeMessages,
      }
      const text = createBatchText(message)
      for (const client of clients) deliver(client, message, text)
    }
  }

  const pageSnapshot = (runtime: NonNullable<ReturnType<SceneRegistry['get']>>, view: SceneStateSnapshot): SceneStateSnapshot =>
    ({ ...view, objects: pageObjectsOf(runtime.plugins(), view.objects) })

  const readyMessageForRuntime = (
    sceneId: SceneId,
    runtime: NonNullable<ReturnType<SceneRegistry['get']>>,
    client: Client,
  ): RealtimeReadyMessage => {
    const snapshot = runtime.snapshot()
    const declaration = runtime.roles()
    const perspective = perspectiveIn(declaration, client)
    // A side view's ready carries only its allow-listed picture.
    const sees = declaration === null || perspective === null ? 'all' : seesForRoleSet(declaration, perspective.roleIds)
    const compiledScene = perspective === null ? null : config.registry.loadedCompiledScene(sceneId)
    return {
      type: 'realtime.ready',
      ...messageContextForRuntime(sceneId, runtime),
      ...(snapshot.clock === undefined ? {} : { clock: snapshot.clock }),
      ...(perspective === null || compiledScene === null ? {} : {
        epoch: perspective.epoch,
        roleIds: perspective.roleIds,
        snapshot: pageSnapshot(runtime, isSideView(sees) ? sideViewOfSnapshot(snapshot, sees) : snapshot),
        compiledScene: isSideView(sees) ? sideViewOfCompiledScene(compiledScene, sees) : compiledScene,
      }),
    }
  }

  const sendReadyToScene = (
    sceneId: SceneId,
    runtime: NonNullable<ReturnType<SceneRegistry['get']>>,
  ): void => {
    const clients = clientsByScene.get(sceneId)
    if (!clients) return
    for (const client of clients) sendReadyToClient(sceneId, runtime, client)
  }

  const sendReadyToClient = (
    sceneId: SceneId,
    runtime: NonNullable<ReturnType<SceneRegistry['get']>>,
    client: Client,
  ): void => {
    // A ready starts the connection afresh: what it missed at rest before is superseded.
    const resting = restingClients.get(client)
    if (resting !== undefined) resting.fold = createRestFold()
    config.sendReady(client, readyMessageForRuntime(sceneId, runtime, client), runtime)
  }

  /**
   * A screen holding roles is attached: a new scene that waits for its first
   * one starts playing (`registry.screenJoined`). A failure to start it is
   * logged and the scene stays paused, still waiting: the next screen that joins
   * retries, and the Host can play it.
   */
  const noteScreens = (sceneId: SceneId, clients: ReadonlySet<Client>): void => {
    if (![...clients].some(client => (config.perspectiveOf(client)?.roleIds.length ?? 0) > 0)) return
    const start = async (): Promise<void> => {
      try {
        await config.registry.screenJoined(sceneId)
      } catch (error) {
        console.error(`Scene ${sceneId} could not start for its first screen`, error)
      }
    }
    void start()
  }

  const reconcileSceneSubscription = (sceneId: SceneId): SubscriptionReconciliation => {
    const clients = clientsByScene.get(sceneId)
    const existing = subscriptionsByScene.get(sceneId)
    if (!clients || clients.size === 0) {
      existing?.unsubscribe()
      subscriptionsByScene.delete(sceneId)
      return { runtime: null, changed: existing !== undefined }
    }
    const runtime = config.registry.get(sceneId)
    if (!runtime) {
      existing?.unsubscribe()
      subscriptionsByScene.delete(sceneId)
      return { runtime: null, changed: existing !== undefined }
    }
    for (const client of clients) ensureClientLease(sceneId, client)
    noteScreens(sceneId, clients)
    if (existing?.runtime === runtime) return { runtime, changed: false }
    existing?.unsubscribe()
    const unsubscribe = runtime.subscribe(event => broadcastToScene(sceneId, runtime, event))
    subscriptionsByScene.set(sceneId, {
      runtime,
      unsubscribe,
      context: messageContextForRuntime(sceneId, runtime),
    })
    return { runtime, changed: true }
  }

  return {
    addClient: (sceneId, client): void => {
      const clients = clientsByScene.get(sceneId) ?? new Set<Client>()
      clients.add(client)
      clientsByScene.set(sceneId, clients)
      const { runtime } = reconcileSceneSubscription(sceneId)
      if (runtime) sendReadyToClient(sceneId, runtime, client)
      noteWatch(sceneId)
    },
    sendReady: (sceneId, client): void => {
      if (!clientsByScene.get(sceneId)?.has(client)) throw new Error(`realtime client is not attached to ${sceneId}`)
      const { runtime, changed } = reconcileSceneSubscription(sceneId)
      if (!runtime) throw new Error(`Scene is not loaded: ${sceneId}`)
      if (changed) sendReadyToScene(sceneId, runtime)
      else sendReadyToClient(sceneId, runtime, client)
      noteWatch(sceneId)
    },
    rest: (sceneId, client, resting): void => {
      if (!clientsByScene.get(sceneId)?.has(client)) return
      const held = restingClients.get(client)
      if (resting) {
        if (held === undefined) restingClients.set(client, { sceneId, fold: createRestFold() })
      } else if (held !== undefined) {
        restingClients.delete(client)
        sendFold(sceneId, client, held.fold)
      }
      noteWatch(sceneId)
    },
    roleHolders: (sceneId) => {
      const holders: Record<string, number> = {}
      for (const client of clientsByScene.get(sceneId) ?? []) {
        for (const roleId of config.perspectiveOf(client)?.roleIds ?? []) holders[roleId] = (holders[roleId] ?? 0) + 1
      }
      return holders
    },
    removeClient: (sceneId, client): void => {
      const clients = clientsByScene.get(sceneId)
      if (!clients) return
      clients.delete(client)
      restingClients.delete(client)
      releaseClientLease(client)
      if (clients.size === 0) clientsByScene.delete(sceneId)
      reconcileSceneSubscription(sceneId)
      noteWatch(sceneId)
    },
    reconcile: (): void => {
      for (const sceneId of clientsByScene.keys()) {
        const { runtime, changed } = reconcileSceneSubscription(sceneId)
        if (runtime && changed) sendReadyToScene(sceneId, runtime)
        noteWatch(sceneId)
      }
    },
    status: () => realtimeStatusFromClients(clientsByScene, subscriptionsByScene.size),
    stop: (): void => {
      for (const { unsubscribe } of subscriptionsByScene.values()) unsubscribe()
      for (const client of [...releasesByClient.keys()]) releaseClientLease(client)
      subscriptionsByScene.clear()
      clientsByScene.clear()
      restingClients.clear()
      watchTold.clear()
    },
  }
}
