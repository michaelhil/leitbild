import type { SceneId } from '../../../core/model/index.ts'
import { invokeSceneCapability } from '../../../ui/scene-client.ts'
import { invokeWorld } from '../../../ui/workspace-capability-client.ts'
import { activeWorkspaceId } from '../../../ui/workspace-context.ts'
import { lfrEventId, lfrEventsLogId } from '../../../engines/lead-plant/laws/model.ts'

export interface Answer { readonly text: string; readonly refused: boolean }

/** Sends one press to a unit and says, in words, what became of it. */
export const send = async (sceneId: SceneId, plantId: string, capabilityId: string, done: string, input: Readonly<Record<string, unknown>> = {}): Promise<Answer> => {
  try {
    const response = await invokeSceneCapability(sceneId, { capabilityId, input: { plantId, ...input } })
    const refusal = response.kind === 'command' && !response.result.ok ? response.result.reason : null
    return refusal === null ? { text: `${done}: sent`, refused: false } : { text: `${done} refused: ${refusal}`, refused: true }
  } catch (error) {
    return { text: `${done} failed: ${error instanceof Error ? error.message : String(error)}`, refused: true }
  }
}

export interface Happened { readonly id: string; /** The scene's time. */ readonly at: string; readonly label: string }
/** What was let happen to a unit, the latest first. For persons only too. */
export const whatHappened = async (sceneId: SceneId, plantId: string): Promise<ReadonlyArray<Happened>> =>
  (await invokeWorld<{ readonly events: ReadonlyArray<Happened> }>(lfrEventsLogId, { plantId }, { workspaceId: activeWorkspaceId(), sceneId })).events

/** Lets one thing happen to a unit, from the instructor's window. That is for persons only, so this call says that a person makes it. */
export const letHappen = async (sceneId: SceneId, plantId: string, event: { readonly id: string; readonly label: string }): Promise<Answer> => {
  try {
    await invokeWorld(lfrEventId, { plantId, event: event.id }, { workspaceId: activeWorkspaceId(), sceneId })
    return { text: `${event.label}: sent`, refused: false }
  } catch (error) {
    // World gives the unit's own refusal this code; anything else means that the press did not arrive.
    const byTheUnit = error instanceof Error && 'code' in error && error.code === 'simulation_command_rejected'
    return { text: `${event.label} ${byTheUnit ? 'refused' : 'failed'}: ${error instanceof Error ? error.message : String(error)}`, refused: true }
  }
}
