import { describe, expect, jest, test } from 'bun:test'
import { workspaceIdSchema } from '@leitbild/contracts'
import type { SceneId } from '../src/core/model/index.ts'
import { createRealtimeConnectionController, LET_GO_HIDDEN_MS, type RealtimeConnectionCallbacks } from '../src/ui/app/realtime-connection.ts'
import { configureActiveWorkspace } from '../src/ui/workspace-context.ts'

// A page out of sight, the browser's half: hidden for ten minutes it lets go of its session's channel; seen again, it
// takes the channel again and catches up as after a reconnect. A page hidden for less keeps its channel, and an alarm
// keeps sounding all that while. That a session with nothing holding it then closes from memory after the idle delay is
// the server's half, tested in runtime-lifecycle-regressions.test.ts ("API-only run lifetime honors idle policy").
const workspaceId = workspaceIdSchema.parse('33333333-3333-4333-8333-333333333333')
const sceneId = 'scene-let-go' as SceneId
configureActiveWorkspace(workspaceId)

class FakeSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSED = 3
  static made: FakeSocket[] = []
  readyState = FakeSocket.CONNECTING
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  onmessage: ((event: { readonly data: string }) => void) | null = null
  constructor(readonly url: string) { FakeSocket.made.push(this) }
  send(): void {}
  /** As a browser does, the close event comes after close() returns. */
  close(): void { this.readyState = FakeSocket.CLOSED; queueMicrotask(() => this.onclose?.()) }
  ready(): void { this.readyState = FakeSocket.OPEN; this.onopen?.(); this.onmessage?.({ data: JSON.stringify({ workspaceId, sceneId, snapshotSeq: 1, type: 'realtime.ready' }) }) }
}

const page = Object.assign(new EventTarget(), { visibilityState: 'visible' as 'hidden' | 'visible' })
const seen = (state: 'hidden' | 'visible'): void => { page.visibilityState = state; page.dispatchEvent(new Event('visibilitychange')) }
const open = (): FakeSocket[] => FakeSocket.made.filter(socket => socket.readyState !== FakeSocket.CLOSED)

const withController = async (startHidden: boolean, body: (heard: string[]) => Promise<void>): Promise<void> => {
  const globals = globalThis as unknown as Record<string, unknown>
  const saved = { WebSocket: globals.WebSocket, location: globals.location, window: globals.window, document: globals.document }
  Object.assign(globals, { WebSocket: FakeSocket, location: { protocol: 'http:', host: 'world.test' }, window: new EventTarget(), document: page })
  FakeSocket.made = []
  page.visibilityState = startHidden ? 'hidden' : 'visible'
  jest.useFakeTimers()
  const connection = createRealtimeConnectionController()
  try {
    const heard: string[] = []
    const callbacks: RealtimeConnectionCallbacks = {
      onOpen: () => {}, onError: () => {}, onInvalidMessage: () => {},
      onClose: () => { heard.push('closed') },
      onReady: (_message, resumed) => { heard.push(resumed ? 'ready, resync' : 'ready') },
      onEvent: () => {}, onRuntimeRealtime: () => {}, onRoleRefused: () => {},
    }
    connection.connect(sceneId, callbacks, null)
    FakeSocket.made.at(-1)!.ready()
    await body(heard)
    connection.disconnect()
    expect(open()).toEqual([])
  } finally {
    jest.useRealTimers()
    Object.assign(globals, saved)
  }
}

describe('a page out of sight lets go of its session', () => {
  test('hidden ten minutes, it closes its channel and tries no reconnect; seen again, it takes it again and resyncs', async () => {
    await withController(false, async heard => {
      seen('hidden')
      jest.advanceTimersByTime(LET_GO_HIDDEN_MS - 1)
      expect(open()).toHaveLength(1)
      jest.advanceTimersByTime(1)
      await Promise.resolve()
      expect(open()).toEqual([])
      // Let go on purpose: no close is told and no backoff runs, however long the page stays hidden.
      jest.advanceTimersByTime(60 * 60_000)
      expect([FakeSocket.made.length, heard]).toEqual([1, ['ready']])
      seen('visible')
      expect(open()).toHaveLength(1)
      FakeSocket.made.at(-1)!.ready()
      expect(heard).toEqual(['ready', 'ready, resync'])
    })
  })

  test('hidden for less, it keeps its channel; each hiding counts from its own start', async () => {
    await withController(false, async () => {
      for (let round = 0; round < 3; round++) {
        seen('hidden')
        jest.advanceTimersByTime(LET_GO_HIDDEN_MS - 1_000)
        seen('visible')
      }
      jest.advanceTimersByTime(LET_GO_HIDDEN_MS * 2)
      expect([FakeSocket.made.length, open().length]).toEqual([1, 1])
    })
  })

  test('a page opened hidden lets go ten minutes after it opened', async () => {
    await withController(true, async () => {
      jest.advanceTimersByTime(LET_GO_HIDDEN_MS)
      await Promise.resolve()
      expect(open()).toEqual([])
      seen('visible')
      expect(open()).toHaveLength(1)
    })
  })
})
