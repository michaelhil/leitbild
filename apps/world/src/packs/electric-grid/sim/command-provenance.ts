import type { ActorId, DataSource } from '../../../core/model/index.ts'

// The Host derives command actor ids from the access context as `actor:<kind>:<id>`
// (core/api/simulation-run-routes.ts: actorIdForAccessContext), and the scene timeline
// issues its cues as `actor:scene-timeline` (core/simulation-runs/runtime.ts).
const sceneTimelineActorId = 'actor:scene-timeline'

/** Provenance source for the Grid changes a command causes, from the actor that issued it. */
export const commandProvenanceSource = (actorId: ActorId): Extract<DataSource, 'ai' | 'system' | 'operator'> => {
  if (actorId.startsWith('actor:ai:')) return 'ai'
  if (actorId.startsWith('actor:system:') || actorId === sceneTimelineActorId) return 'system'
  return 'operator'
}
