import {
  embeddedViewWindowReadyMessageSchema,
  sceneAssistantOfferMessageSchema,
  sceneAssistantOpenMessageSchema,
  type SceneAssistantOfferMessage,
  type WorkspaceResourceReference,
} from '@leitbild/contracts'
import { firstIssue } from './view-relay.ts'

// The World page of the shown scene may offer that scene's Assistant room, as the
// Host's own launcher does, and ask the Host to show it. The Host tells the
// page whether it may once the page listens (it says so as its route mounts,
// with the display window's ready message) and again whenever that changes;
// it shows the room only for a request about the shown scene while the scene
// offers its Assistant, and reports every refusal where the operator sees it.
// What it posts is freshly parsed plain data, never UI state.

// The contract's scene Assistant messages share this prefix. Other messages from
// the World frame are not part of this protocol and are not judged here.
const SCENE_ASSISTANT_MESSAGE_PREFIX = 'leitbild:scene-assistant'

const messageType = (data: unknown): string | null => {
  if (typeof data !== 'object' || data === null) return null
  const type = (data as { readonly type?: unknown }).type
  return typeof type === 'string' ? type : null
}

export const createSceneAssistantBridge = (config: {
  /** The Workspace this page shows; a scene of any other Workspace is refused. */
  readonly workspaceId: () => string
  /** The scene the World pane shows, or null without one. */
  readonly worldSceneId: () => string | null
  /** Whether the shown scene offers its Assistant, as the Host's own launcher does. */
  readonly available: () => boolean
  readonly postToWorld: (message: SceneAssistantOfferMessage) => void
  /** Shows the shown scene's Assistant room, creating it where none serves the scene; it never hides the room. */
  readonly openAssistant: () => Promise<void>
  /** Brings back an Assistant pane that the split collapsed. */
  readonly showAgents: () => void
  readonly reportError: (message: string) => void
}) => {
  // Whether the current World document said it listens.
  let worldListening = false
  // A request while an open is under way is answered by that open, so a
  // second click never creates a second room.
  let opening = false

  const offer = (): SceneAssistantOfferMessage =>
    sceneAssistantOfferMessageSchema.parse({ type: 'leitbild:scene-assistant-offer', available: config.available() })

  const refusal = (scene: WorkspaceResourceReference): string | null => {
    if (scene.workspaceId !== config.workspaceId()) return 'Assistant request refused: the scene belongs to another Workspace'
    if (scene.type !== 'world.scene' || scene.id !== config.worldSceneId()) return 'Assistant request refused: it names a scene other than the one shown'
    if (!config.available()) return 'Assistant could not be opened: this scene offers no Assistant'
    return null
  }

  const open = async (): Promise<void> => {
    opening = true
    try {
      await config.openAssistant()
      config.showAgents()
    } catch (error) {
      config.reportError(`Assistant could not be opened: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      opening = false
    }
  }

  const receiveOpen = (data: unknown): void => {
    const parsed = sceneAssistantOpenMessageSchema.safeParse(data)
    if (!parsed.success) return config.reportError(`Assistant request refused: ${firstIssue(parsed.error)}`)
    const problem = refusal(parsed.data.scene)
    if (problem !== null) return config.reportError(problem)
    if (!opening) void open()
  }

  // The view relay reports a malformed ready message; its page is not taken to listen.
  const receiveReady = (data: unknown): void => {
    if (!embeddedViewWindowReadyMessageSchema.safeParse(data).success) return
    worldListening = true
    config.postToWorld(offer())
  }

  return {
    /** A message whose source is the World frame's window. */
    fromWorld: (data: unknown): void => {
      const type = messageType(data)
      if (type === 'leitbild:view-window-ready') return receiveReady(data)
      if (type === null || !type.startsWith(SCENE_ASSISTANT_MESSAGE_PREFIX)) return
      if (type === 'leitbild:scene-assistant-open') return receiveOpen(data)
      config.reportError(`Assistant message refused: the World page does not send ${type}`)
    },
    /** Whether the shown scene offers its Assistant may have changed: a listening World page learns it. */
    availabilityChanged: (): void => {
      if (worldListening) config.postToWorld(offer())
    },
    /** The World frame shows another scene or closed: its next document listens only once it says so. */
    worldFrameUnloaded: (): void => {
      worldListening = false
    },
  }
}

