import type { WorkspaceId } from '@leitbild/contracts'
import type { WSOutbound } from '../core/types/ws-protocol.ts'
import type { WorkspaceRuntimeRegistry } from '../core/workspaces/runtime-registry.ts'
import { appendRoomsPendingScrub } from '../core/storage/module-snapshots.ts'
import { workspaceModulePaths } from '../core/paths.ts'

export type ScrubbedRoomPluginSet = {
  readonly roomId: string
  readonly activePlugins: ReadonlyArray<string>
}

/** Removes an uninstalled plugin from live Rooms and queues the mutation for unloaded Workspaces. */
export const createWorkspacePluginScrubber = (deps: {
  readonly registry: WorkspaceRuntimeRegistry
  readonly broadcastToWorkspace: (workspaceId: WorkspaceId, message: WSOutbound) => void
}): ((pluginId: string) => Promise<ReadonlyArray<ScrubbedRoomPluginSet>>) => async pluginId => {
  const scrubbedRooms: ScrubbedRoomPluginSet[] = []
  const dirtyWorkspaces = new Set<WorkspaceId>()

  for (const meta of deps.registry.list()) {
    const runtime = deps.registry.tryGetLive(meta.id)
    if (!runtime) continue
    for (const profile of runtime.rooms.listAllRooms()) {
      const room = runtime.rooms.getRoom(profile.id)
      if (!room) continue
      const before = room.getActivePlugins()
      if (!before.includes(pluginId)) continue
      const activePlugins = before.filter(candidate => candidate !== pluginId)
      room.setActivePlugins(activePlugins)
      scrubbedRooms.push({ roomId: profile.id, activePlugins })
      dirtyWorkspaces.add(meta.id)
      deps.broadcastToWorkspace(meta.id, {
        type: 'plugin_activation_changed',
        roomId: profile.id,
        activePlugins,
      })
    }
  }

  await Promise.all([...dirtyWorkspaces].map(async workspaceId => {
    const saver = deps.registry.autoSaverFor(workspaceId)
    if (!saver) throw new Error(`Missing autosaver for live Workspace ${workspaceId}`)
    await saver.flush()
  }))

  const scheduledAt = new Date().toISOString()
  await Promise.all((await deps.registry.listOnDisk()).map(async meta => {
    if (deps.registry.tryGetLive(meta.id)) return
    const result = await appendRoomsPendingScrub(
      workspaceModulePaths(meta.id).rooms.snapshot,
      { pluginId, scheduledAt },
    )
    if (!result.applied && result.reason !== 'no snapshot file' && result.reason !== 'already queued') {
      throw new Error(`Could not queue plugin scrub for Workspace ${meta.id}: ${result.reason ?? 'unknown reason'}`)
    }
  }))

  return scrubbedRooms
}
