// WebSocket wire protocol — inbound (client → server) and outbound
// (server → client) message discriminated unions.

import type { Message, MessageTarget, RoomProfile, AgentProfile, DeliveryMode } from './messaging.ts'
import type { WorkspaceSubjectReference } from '@leitbild/contracts'
import type { AIAgentConfig, IncludeContext, IncludePrompts, StateValue } from './agent.ts'
import type { RoomState, SummaryTarget } from './room.ts'
import type { EvalEvent } from './agent-eval.ts'
import type { OllamaHealth, ReasoningEffort } from './llm.ts'
import type { SummaryConfig } from './summary.ts'

export type WSInbound =
  | { readonly type: 'post_message'; readonly target: MessageTarget; readonly content: string; readonly senderId?: string; readonly attachments?: ReadonlyArray<import('./messaging.ts').MessageAttachment>; readonly focusedSubjects?: ReadonlyArray<WorkspaceSubjectReference>; readonly presentationRecipient?: import('@leitbild/contracts').PresentationRecipient; readonly presentationDraft?: import('@leitbild/contracts').PresentationPromptLink }
  | { readonly type: 'create_room'; readonly name: string; readonly roomPrompt?: string }
  | { readonly type: 'add_to_room'; readonly roomName: string; readonly agentName: string }
  | { readonly type: 'remove_from_room'; readonly roomName: string; readonly agentName: string }
  | { readonly type: 'create_agent'; readonly config: AIAgentConfig }
  | { readonly type: 'remove_agent'; readonly name: string }
  | {
      readonly type: 'update_agent'
      readonly name: string
      readonly persona?: string
      readonly model?: string
      readonly reasoningEffort?: ReasoningEffort | null
      readonly historyTokenBudget?: number | null
      readonly includePrompts?: IncludePrompts
      readonly includeContext?: IncludeContext
      readonly includeTools?: boolean
      readonly maxToolIterations?: number | null
      readonly tools?: ReadonlyArray<string>
      readonly skills?: ReadonlyArray<string>
    }
  // Delivery mode
  | { readonly type: 'set_delivery_mode'; readonly roomName: string; readonly mode: 'broadcast' | 'manual' }
  | { readonly type: 'activate_agent'; readonly roomName: string; readonly agentName: string }
  // Pause
  | { readonly type: 'set_paused'; readonly roomName: string; readonly paused: boolean }
  // Muting
  | { readonly type: 'set_muted'; readonly roomName: string; readonly agentName: string; readonly muted: boolean }
  | { readonly type: 'cancel_generation'; readonly name: string }
  // Room/message deletion
  | { readonly type: 'delete_room'; readonly roomName: string }
  | { readonly type: 'delete_message'; readonly roomName: string; readonly messageId: string }
  | { readonly type: 'clear_messages'; readonly roomName: string }
  // Summary + compression
  | { readonly type: 'set_summary_config'; readonly roomName: string; readonly config: SummaryConfig }
  | { readonly type: 'regenerate_summary'; readonly roomName: string; readonly target: 'summary' | 'compression' | 'both' }

export type WSOutbound =
  | { readonly type: 'message'; readonly message: Message }
  | { readonly type: 'presentation_prompt_posted'; readonly link: import('@leitbild/contracts').PresentationPromptLink; readonly roomId: string; readonly messageId: string }
  | { readonly type: 'agent_state'; readonly agentId: string; readonly agentName: string; readonly state: StateValue; readonly context?: string; readonly generationStarted?: number }
  | { readonly type: 'room_created'; readonly profile: RoomProfile }
  | { readonly type: 'agent_joined'; readonly agent: AgentProfile }
  | { readonly type: 'agent_removed'; readonly agentName: string }
  | { readonly type: 'agent_renamed'; readonly id: string; readonly oldName: string; readonly newName: string }
  | { readonly type: 'snapshot'; readonly rooms: ReadonlyArray<RoomProfile>; readonly agents: ReadonlyArray<AgentProfile>; readonly roomStates?: Record<string, RoomState>; readonly sessionToken?: string }
  | { readonly type: 'error'; readonly message: string }
  | { readonly type: 'save_failed' }
  | { readonly type: 'delivery_mode_changed'; readonly roomName: string; readonly mode: DeliveryMode; readonly paused: boolean }
  | { readonly type: 'mute_changed'; readonly roomName: string; readonly agentName: string; readonly muted: boolean }
  | { readonly type: 'turn_changed'; readonly roomName: string; readonly agentName?: string; readonly waitingForHuman?: boolean }
  | { readonly type: 'membership_changed'; readonly roomId: string; readonly roomName: string; readonly agentId: string; readonly agentName: string; readonly action: 'added' | 'removed' }
  | { readonly type: 'room_deleted'; readonly roomName: string }
  | { readonly type: 'message_deleted'; readonly roomName: string; readonly messageId: string }
  | { readonly type: 'messages_cleared'; readonly roomName: string }
  | { readonly type: 'activation_result'; readonly roomName: string; readonly agentName: string; readonly ok: boolean; readonly queued: boolean; readonly reason?: string }
  | { readonly type: 'mode_auto_switched'; readonly roomName: string; readonly toMode: DeliveryMode; readonly reason: 'second-ai-joined' }
  // Script runner events (v2)
  | { readonly type: 'script_started'; readonly roomName: string; readonly scriptId: string; readonly scriptName: string; readonly title: string; readonly premise?: string; readonly totalSteps: number; readonly stepTitle: string; readonly cast: ReadonlyArray<{ readonly id: string; readonly name: string; readonly model: string; readonly kind: 'ai'; readonly persona: string; readonly starts: boolean }>; readonly steps: ReadonlyArray<{ readonly title: string; readonly goal?: string; readonly roles: Readonly<Record<string, string>> }> }
  | { readonly type: 'script_step_advanced'; readonly roomName: string; readonly scriptId: string; readonly stepIndex: number; readonly totalSteps: number; readonly title: string; readonly forced?: boolean }
  | { readonly type: 'script_readiness_changed'; readonly roomName: string; readonly scriptId: string; readonly readiness: Readonly<Record<string, boolean>>; readonly readyStreak: Readonly<Record<string, number>>; readonly whisperFailures: number; readonly lastWhisper: Readonly<Record<string, { readonly turn: number; readonly whisper: { readonly ready_to_advance: boolean; readonly notes?: string; readonly addressing?: string; readonly role_update?: string }; readonly usedFallback: boolean; readonly rawResponse?: string; readonly errorReason?: string }>> }
  | { readonly type: 'script_dialogue_appended'; readonly roomName: string; readonly scriptId: string; readonly stepIndex: number; readonly entry: { readonly speaker: string; readonly content: string; readonly messageId: string; readonly whispersByCast: Readonly<Record<string, { readonly turn: number; readonly whisper: { readonly ready_to_advance: boolean; readonly notes?: string; readonly addressing?: string; readonly role_update?: string }; readonly usedFallback: boolean; readonly rawResponse?: string; readonly errorReason?: string }>> } }
  | { readonly type: 'script_completed'; readonly roomName: string; readonly scriptId: string }
  | { readonly type: 'script_catalog_changed' }
  | { readonly type: 'ollama_health'; readonly health: OllamaHealth }
  | { readonly type: 'agent_activity'; readonly agentId: string; readonly agentName: string; readonly roomId?: string; readonly event: EvalEvent }
  // Provider routing events (from src/llm/router.ts)
  | { readonly type: 'provider_bound'; readonly agentId: string | null; readonly agentName: string | null; readonly model: string; readonly oldProvider: string | null; readonly newProvider: string }
  | { readonly type: 'provider_stream_failed'; readonly agentId: string | null; readonly agentName: string | null; readonly model: string; readonly provider: string; readonly reason: string }
  // Fired after the providers admin endpoint applies a live key change. UI
  // listeners refresh their model-list dropdowns without a reload.
  | { readonly type: 'providers_changed'; readonly providers: ReadonlyArray<string> }
  // Fired after a plugin is installed / updated / uninstalled. UI panels refresh.
  | { readonly type: 'plugins_changed' }
  // Fired after a room's activePlugins list is replaced. UI updates the
  // active-plugins panel for that room without a full refetch.
  | { readonly type: 'plugin_activation_changed'; readonly roomId: string; readonly activePlugins: ReadonlyArray<string> }
  // (`wiki_changed` removed in commit M — wiki lifecycle now rides on
  // `plugins_changed` since wikis are plugin-owned.)
  // Fired after an agent's trigger is created/updated/deleted. UI re-fetches
  // the trigger list. The scheduler itself doesn't broadcast on fire — fired
  // triggers post to the room and surface as a normal `message.posted` event.
  | {
      readonly type: 'triggers_changed'
      readonly agentId: string
      readonly triggerId?: string
      readonly action: 'created' | 'updated' | 'deleted'
    }
  // Summary + compression
  | { readonly type: 'summary_config_changed'; readonly roomName: string; readonly config: SummaryConfig }
  | { readonly type: 'summary_run_started'; readonly roomName: string; readonly target: SummaryTarget }
  | { readonly type: 'summary_run_delta'; readonly roomName: string; readonly target: SummaryTarget; readonly delta: string }
  | { readonly type: 'summary_run_completed'; readonly roomName: string; readonly target: SummaryTarget; readonly text: string }
  | { readonly type: 'summary_run_failed'; readonly roomName: string; readonly target: SummaryTarget; readonly reason: string }
  // RAG documents — fired on every status transition (pending → indexed/failed)
  // so the UI can refresh the corpus list without polling.
  | {
      readonly type: 'document_status'
      readonly docId: string
      readonly filename: string
      readonly status: 'pending' | 'indexed' | 'failed'
      readonly errorMessage?: string
      readonly chunkCount?: number
      readonly pageCount?: number
    }
