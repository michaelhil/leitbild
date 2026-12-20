import { RESERVED_WORKSPACE } from '@leitbild/contracts'
import { SHARED_SCREENS } from '../scenes/shared-screens.ts'
import type { WorldWorkspaceRuntimeRegistry } from './runtime-registry.ts'

/**
 * Deletes the reserved Workspace's external scenes nobody has watched for
 * SHARED_SCREENS.unwatchedLifetimeMs (by their snapshot's file time):
 * once at start-up and then every SHARED_SCREENS.sweepEveryMs. A sweep that
 * fails is said in the log and tried again at the next turn. Returns the stop.
 */
export const startExternalSceneSweep = (config: {
  readonly workspaces: Pick<WorldWorkspaceRuntimeRegistry, 'list' | 'withRuntime'>
  readonly everyMs?: number
  readonly now?: () => number
  readonly log?: (message: string) => void
}): (() => void) => {
  const now = config.now ?? Date.now
  const log = config.log ?? (message => console.log(message))
  let running: Promise<void> | null = null
  const sweep = (): void => {
    running ??= (async () => {
      try {
        // Before the Host has provisioned the reserved Workspace, there is nothing to sweep.
        if (!(await config.workspaces.list()).some(marker => marker.workspaceId === RESERVED_WORKSPACE.id)) return
        const swept = await config.workspaces.withRuntime(RESERVED_WORKSPACE.id, runtime => runtime.scenes.sweepExternalScenes(now()))
        if (swept.length > 0) log(`Deleted ${swept.length} external scene${swept.length === 1 ? '' : 's'} unwatched for ${SHARED_SCREENS.unwatchedLifetimeMs / 3_600_000} h: ${swept.join(', ')}`)
      } catch (error) {
        log(`External scene sweep failed: ${error instanceof Error ? error.message : String(error)}`)
      } finally { running = null }
    })()
  }
  sweep()
  const timer = setInterval(sweep, config.everyMs ?? SHARED_SCREENS.sweepEveryMs)
  timer.unref?.()
  return () => clearInterval(timer)
}
