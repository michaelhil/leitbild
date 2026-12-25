import type { AgentsWorkspaceRuntime } from '../../workspace-runtime.ts'
import type { Agent } from '../../core/types/agent.ts'
import type { WSOutbound } from '../../core/types/ws-protocol.ts'
import type { AccessContext, WorkspaceId } from '@leitbild/contracts'
import type { PluginManager } from '../../plugins/manager.ts'
import type { RoomDefinitionLibrary } from '../../core/definitions/room-definition-library.ts'
import type { PeopleStatus } from '../../core/workspaces/runtime-registry.ts'

// Read-only health snapshot used by /system/diagnostics. Walks the
// registry + wsManager to surface per-Workspace broadcast wiring state.
// Catches the silent-skip class of bug fixed in 5d73a8e: zero-broadcast
// Workspaces under live traffic mean the wiring chain is broken somewhere.
export interface DiagnosticsCapability {
  readonly snapshot: () => {
    readonly workspaces: ReadonlyArray<{
      readonly id: WorkspaceId
      readonly wired: boolean
      readonly agentCount: number
      readonly generatingAgentCount: number
      readonly lastBroadcastAt: number | null
      readonly saveFailed: boolean
    }>
    readonly wsSessions: number
    readonly configuredIdleMs?: number
    readonly maxLoadedWorkspaces?: number
    // Aggregate People counters and gauges; never names, text or tokens.
    readonly people?: PeopleStatus
  }
}

export interface RouteContext {
  readonly system: AgentsWorkspaceRuntime
  readonly accessContext: AccessContext
  // Workspace bound to this request by the application URL.
  readonly workspaceId: WorkspaceId
  // Deployment-wide catalogs only (plugins, Scripts, Providers).
  readonly broadcastAllWorkspaces: (msg: WSOutbound) => void
  readonly broadcastToWorkspace: (workspaceId: WorkspaceId, msg: WSOutbound) => void
  readonly pluginManager: PluginManager
  readonly roomDefinitions: RoomDefinitionLibrary
  readonly subscribeAgentState: (agent: Agent, workspaceId: WorkspaceId) => void
  readonly unsubscribeAgentState?: (agentId: string) => void
  readonly remoteAddress?: string
  // Read-only health/wiring snapshot. Wired in bootstrap.
  readonly diagnostics?: DiagnosticsCapability
}

export interface RouteEntry {
  readonly method: string
  // Changes something that is one for the whole Deployment, not only the
  // Workspace in the URL. Refused unless the operator has opened it
  // (core/shared-changes.ts). http-routes.test.ts lists every other route
  // that changes something, so a new one cannot be forgotten.
  readonly changesForEverybody?: true
  readonly pattern: RegExp
  readonly handler: (req: Request, match: RegExpMatchArray, ctx: RouteContext) => Promise<Response> | Response
}
