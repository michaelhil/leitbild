import { RESERVED_WORKSPACE } from '@leitbild/contracts'
import { SESSIONS } from '../scenes/sessions.ts'
import type { WorldWorkspaceRuntimeRegistry } from './runtime-registry.ts'

/**
 * Deletes the sessions nobody had open and nothing changed for SESSIONS.unusedLifetimeMs (by their snapshot's file time):
 * once at start-up and then every SESSIONS.sweepEveryMs. A sweep that fails is said in the log and tried again at the
 * next turn. Returns the stop.
 */
export const startSessionSweep = (config: {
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
        const swept = await config.workspaces.withRuntime(RESERVED_WORKSPACE.id, runtime => runtime.scenes.sweepSessions(now()))
        if (swept.length > 0) log(`Deleted ${swept.length} session${swept.length === 1 ? '' : 's'} unused for ${SESSIONS.unusedLifetimeMs / 86_400_000} days: ${swept.join(', ')}`)
      } catch (error) {
        log(`Session sweep failed: ${error instanceof Error ? error.message : String(error)}`)
      } finally { running = null }
    })()
  }
  sweep()
  const timer = setInterval(sweep, config.everyMs ?? SESSIONS.sweepEveryMs)
  timer.unref?.()
  return () => clearInterval(timer)
}
