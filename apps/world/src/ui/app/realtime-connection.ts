import type { SceneId, SimulationClockState } from '../../core/model/index.ts'
import {
  parseSceneWebSocketMessage,
  type RoleRefusedMessage,
  type SceneEventBatchMessage,
  type RuntimeRealtimeMessageBatch,
} from '../scene-events.ts'
import { createPerspectiveGate, type PerspectiveGate, type RealtimePerspective } from '../roles/perspective.ts'
import { roleSetQueryParameter } from '../roles/role-session.ts'
import { activeWorkspaceId, workspaceApiPath } from '../workspace-context.ts'
import type { BegunAgain } from '../begun-again.ts'
import type { SceneSocket } from './shared-scene-socket.ts'

export interface RealtimeReadyMessage {
  readonly sceneId: SceneId
  readonly preparedId?: string
  readonly clock?: SimulationClockState
  readonly begunAgain?: BegunAgain
  /** Role scenes: the adopted epoch's role set and the snapshot that replaces every scene store. */
  readonly perspective?: RealtimePerspective
}

/** The reconnect a close the screen did not ask for starts: the attempt that runs next and its wait. */
export interface RealtimeRetry {
  readonly attempt: number
  readonly inMs: number
}

export interface RealtimeConnectionCallbacks {
  readonly onOpen: () => void
  /** The channel closed without the screen asking; it reconnects by itself (at once when the page is visible or online again). */
  readonly onClose: (retry: RealtimeRetry) => void
  readonly onError: (message: string) => void
  readonly onInvalidMessage: (message: string) => void
  /** `resumed`: the first ready of a reconnected channel, so the screen missed what happened while it was down. */
  readonly onReady: (message: RealtimeReadyMessage, resumed: boolean) => void
  readonly onEvent: (message: SceneEventBatchMessage) => void
  readonly onRuntimeRealtime: (message: RuntimeRealtimeMessageBatch) => void
  readonly onRoleRefused: (message: RoleRefusedMessage) => void
}

export interface RealtimeConnectionController {
  /** Opens the scene's channel; a role scene's connection carries the screen's role set. */
  readonly connect: (id: SceneId, callbacks: RealtimeConnectionCallbacks, roleIds: ReadonlyArray<string> | null) => void
  /**
   * Asks the scene to swap this connection's role set in place; a ready message
   * of a new epoch or a role refusal answers. One switch at a time: until it is
   * answered, a second switch is refused.
   */
  readonly setRoles: (id: SceneId, roleIds: ReadonlyArray<string>) => void
  readonly disconnect: () => void
  readonly sendRuntimeInput: (id: SceneId, input: RuntimeInputRequest) => void
  /**
   * Out of sight (true) the scene folds what happens on this channel instead of sending it, and in sight again (false)
   * it sends the fold at once (core/api/realtime.ts). Kept across reconnects: each new connection is told again.
   */
  readonly rest: (resting: boolean) => void
}

export interface RuntimeInputRequest {
  readonly type: string
  readonly payload: unknown
}

/**
 * How long a hidden page keeps its channel. Then it lets go, so a session nobody looks at closes from memory and stands
 * still (core/scenes/sessions.ts); seen again, the page takes the channel again and catches up as after a reconnect.
 */
export const LET_GO_HIDDEN_MS = 10 * 60_000

/** The wait before reconnect attempt `attempt` (from 1): 1 s, doubling, at most 30 s. */
export const reconnectDelayMs = (attempt: number): number => Math.min(30_000, 1_000 * 2 ** (attempt - 1))

interface WantedChannel {
  readonly id: SceneId
  readonly callbacks: RealtimeConnectionCallbacks
  /** The role set to join with: the one connect() named, then the one the scene last adopted. */
  roleIds: ReadonlyArray<string> | null
}

export interface RealtimeConnectionOptions {
  /** How the channel's socket is made: a WebSocket of its own, unless the screen shares its scene's (shared-scene-socket.ts). */
  readonly openSocket?: (url: string) => SceneSocket
}

export const createRealtimeConnectionController = (options: RealtimeConnectionOptions = {}): RealtimeConnectionController => {
  const openSocket = options.openSocket ?? ((url: string): SceneSocket => new WebSocket(url) as unknown as SceneSocket)
  let socket: SceneSocket | null = null
  let socketId: SceneId | null = null
  // What connect() asked for, kept until disconnect(), so a close the screen did not ask for reconnects.
  let wanted: WantedChannel | null = null
  let failedAttempts = 0
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let stopWakeListening: (() => void) | null = null
  // A page hidden LET_GO_HIDDEN_MS lets go of its channel until it is seen again.
  let letGoTimer: ReturnType<typeof setTimeout> | null = null
  let letGone = false
  let stopFollowingSight: (() => void) | null = null
  let gate: PerspectiveGate = createPerspectiveGate()
  // The epoch a sent `role.set` left; null when no switch awaits its answer.
  let switchFromEpoch: number | null = null
  let inputSequence = 0
  let inputSession: string | undefined
  let restWanted = false
  // What the current connection's scene was told; a new connection starts awake.
  let restTold = false
  const tellRest = (): void => {
    if (socket === null) return
    // A socket several pages share rests only when every one of them does (shared-scene-socket.ts).
    if (socket.rest !== undefined) { socket.rest(restWanted); return }
    if (socket.readyState !== WebSocket.OPEN || restTold === restWanted) return
    socket.send(JSON.stringify({ type: 'rest', resting: restWanted }))
    restTold = restWanted
  }
  const canCarry = (id: SceneId): boolean =>
    socket !== null
    && socketId === id
    && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)

  const stopRetrying = (): void => {
    if (retryTimer !== null) clearTimeout(retryTimer)
    retryTimer = null
    stopWakeListening?.()
    stopWakeListening = null
  }
  const retryNow = (): void => {
    if (wanted === null || socket !== null || letGone) return
    if (retryTimer !== null) clearTimeout(retryTimer)
    retryTimer = null
    open(wanted, true)
  }
  // Safari closes a locked or hidden tab's sockets: coming back, or back online, tries at once instead of waiting out the backoff.
  const listenForWake = (): (() => void) => {
    const visible = (): void => { if (document.visibilityState === 'visible') retryNow() }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('online', retryNow)
    return () => {
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('online', retryNow)
    }
  }

  const letGo = (): void => {
    letGoTimer = null
    if (wanted === null || letGone) return
    letGone = true
    stopRetrying()
    const held = socket
    socket = null
    socketId = null
    switchFromEpoch = null
    inputSession = undefined
    held?.close()
  }
  const cancelLetGo = (): void => {
    if (letGoTimer !== null) clearTimeout(letGoTimer)
    letGoTimer = null
  }
  const followSight = (): (() => void) => {
    const changed = (): void => {
      if (document.visibilityState === 'hidden') { letGoTimer ??= setTimeout(letGo, LET_GO_HIDDEN_MS); return }
      cancelLetGo()
      if (!letGone || wanted === null) return
      letGone = false
      failedAttempts = 0
      open(wanted, true)
    }
    changed()
    document.addEventListener('visibilitychange', changed)
    return () => {
      document.removeEventListener('visibilitychange', changed)
      cancelLetGo()
      letGone = false
    }
  }

  const open = (channel: WantedChannel, resumes: boolean): void => {
    const { id, callbacks, roleIds } = channel
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const roleQuery = roleIds === null || roleIds.length === 0 ? '' : `&${roleSetQueryParameter}=${encodeURIComponent(roleIds.join(','))}`
    const nextSocket = openSocket(`${protocol}//${location.host}${workspaceApiPath('/ws')}?scene=${encodeURIComponent(id)}${roleQuery}`)
    socket = nextSocket
    socketId = id
    // Epochs count per connection.
    gate = createPerspectiveGate()
    switchFromEpoch = null
    inputSequence = 0
    inputSession = undefined
    restTold = false
    const connectionGate = gate
    let resumed = resumes

    nextSocket.onopen = () => {
      if (socket !== nextSocket) return
      callbacks.onOpen()
    }
    nextSocket.onclose = () => {
      if (socket !== nextSocket) return
      socket = null
      socketId = null
      switchFromEpoch = null
      inputSession = undefined
      failedAttempts += 1
      const inMs = reconnectDelayMs(failedAttempts)
      retryTimer = setTimeout(retryNow, inMs)
      stopWakeListening ??= listenForWake()
      callbacks.onClose({ attempt: failedAttempts, inMs })
    }
    nextSocket.onerror = () => {
      if (socket !== nextSocket) return
      callbacks.onError('WebSocket error')
    }
    nextSocket.onmessage = (message) => {
      if (socket !== nextSocket) return
      let parsed
      try {
        parsed = parseSceneWebSocketMessage(message.data)
      } catch (err) {
        callbacks.onInvalidMessage(err instanceof Error ? err.message : 'Invalid WebSocket message')
        return
      }
      if (!parsed) return
      if (parsed.workspaceId !== activeWorkspaceId() || parsed.sceneId !== id) {
        callbacks.onInvalidMessage('Realtime message scope does not match the active Workspace and scene')
        return
      }
      if (parsed.type === 'realtime.ready') {
        if (parsed.perspective !== undefined) {
          if (!connectionGate.adopt(parsed.perspective.epoch)) return
          // The first ready of a newer epoch answers the outstanding switch.
          if (switchFromEpoch !== null && parsed.perspective.epoch > switchFromEpoch) switchFromEpoch = null
          channel.roleIds = parsed.perspective.roleIds
        }
        inputSession = parsed.perspective === undefined ? parsed.inputSession : undefined
        failedAttempts = 0
        stopRetrying()
        const answersReconnect = resumed
        resumed = false
        tellRest()
        callbacks.onReady(parsed, answersReconnect)
        return
      }
      if (!connectionGate.admits(parsed.epoch)) return
      if (parsed.type === 'role.refused') {
        switchFromEpoch = null
        callbacks.onRoleRefused(parsed)
        return
      }
      if (parsed.type === 'runtime.realtime') {
        callbacks.onRuntimeRealtime(parsed)
        return
      }
      if (parsed.type === 'runtime.input.error') {
        callbacks.onInvalidMessage(`${parsed.inputType ?? 'Runtime input'} rejected: ${parsed.message}`)
        return
      }
      callbacks.onEvent(parsed)
    }
  }

  return {
    connect: (id, callbacks, roleIds): void => {
      if (canCarry(id)) return
      socket?.close()
      stopRetrying()
      failedAttempts = 0
      stopFollowingSight?.()
      wanted = { id, callbacks, roleIds }
      open(wanted, false)
      stopFollowingSight = followSight()
    },
    disconnect: (): void => {
      stopRetrying()
      stopFollowingSight?.()
      stopFollowingSight = null
      wanted = null
      failedAttempts = 0
      socket?.close()
      socket = null
      socketId = null
      switchFromEpoch = null
      inputSession = undefined
    },
    setRoles: (id, roleIds): void => {
      if (socketId !== id || socket === null || socket.readyState !== WebSocket.OPEN) {
        throw new Error('The realtime channel is not open, so the switch was not sent; this screen keeps its roles')
      }
      if (gate.epoch() === 0) throw new Error('The scene has not answered this screen yet, so the switch was not sent; this screen keeps its roles')
      if (switchFromEpoch !== null) throw new Error('A role switch is already under way')
      socket.send(JSON.stringify({ type: 'role.set', roles: roleIds }))
      switchFromEpoch = gate.epoch()
    },
    rest: (resting): void => {
      restWanted = resting
      tellRest()
    },
    sendRuntimeInput: (id, input): void => {
      if (inputSession === undefined || socketId !== id || socket === null || socket.readyState !== WebSocket.OPEN) {
        throw new Error('Steering requires a connected open scene')
      }
      if (socket.bufferedAmount > 0) throw new Error('Steering connection is busy')
      socket.send(JSON.stringify({
        type: 'runtime.input',
        input: { type: input.type, session: inputSession, sequence: ++inputSequence, payload: input.payload },
      }))
    },
  }
}
