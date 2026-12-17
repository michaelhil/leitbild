// The prepared scenes World ships (src/scenes), read only and kept as stored: a scene of one's own is made from one,
// and a Workspace stores nothing of them. A prepared scene's revision id is the digest of the scene as shipped, the one
// featured.ts and the contracts name; it is no revision of any store.
import { definitionRevisionIdFor, type DefinitionRecord } from '@leitbild/module-runtime'
import { z } from 'zod'
import { storedSceneSchema, type StoredScene } from './stored.ts'

export const scenarioRevisionIdSchema = z.string()
  .regex(/^revision-[a-f0-9]{32}$/)
  .brand<'ScenarioRevisionId'>()
export type ScenarioRevisionId = z.infer<typeof scenarioRevisionIdSchema>

/** A prepared scene's revision id: the digest of the scene as shipped. */
export const preparedRevisionId = (scene: StoredScene): ScenarioRevisionId =>
  scenarioRevisionIdSchema.parse(definitionRevisionIdFor(storedSceneSchema, scene))

export interface PreparedScene {
  readonly id: ScenarioRevisionId
  readonly definitionId: string
  /** The scene as shipped, a copy of its own. */
  readonly scene: StoredScene
}

export interface PreparedScenes {
  readonly list: () => ReadonlyArray<DefinitionRecord>
  readonly current: (scenarioId: string) => PreparedScene | undefined
}

export const createPreparedScenes = (shipped: ReadonlyArray<StoredScene>): PreparedScenes => {
  const prepared = new Map(shipped.map(source => {
    const scene = storedSceneSchema.parse(source)
    const entry: PreparedScene = { id: preparedRevisionId(scene), definitionId: scene.arranged.id, scene }
    return [scene.arranged.id, entry] as const
  }))
  if (prepared.size !== shipped.length) throw new Error('two prepared scenes have one id')
  return {
    list: () => [...prepared.values()].map(({ id, definitionId, scene }) => ({
      id: definitionId,
      title: scene.arranged.label,
      ...(scene.arranged.about === undefined ? {} : { description: scene.arranged.about }),
      currentRevisionId: id,
      revisionIds: [id],
    })),
    current: scenarioId => {
      const entry = prepared.get(scenarioId)
      return entry === undefined ? undefined : { ...entry, scene: structuredClone(entry.scene) }
    },
  }
}
