// The prepared scenes World ships (src/scenes), read only: a scene of one's own is made from one, and a Workspace
// stores nothing of them. A prepared scene's revision id is the digest of the scene as shipped, the one featured.ts and
// the contracts name; it is no revision of any store.
import { definitionRevisionIdFor, type DefinitionRecord } from '@leitbild/module-runtime'
import { z } from 'zod'
import { scenarioDefinitionSchema, type ScenarioDefinition } from '../scenarios/definition.ts'

export const scenarioRevisionIdSchema = z.string()
  .regex(/^revision-[a-f0-9]{32}$/)
  .brand<'ScenarioRevisionId'>()
export type ScenarioRevisionId = z.infer<typeof scenarioRevisionIdSchema>

export interface PreparedScene {
  readonly id: ScenarioRevisionId
  readonly definitionId: string
  readonly document: ScenarioDefinition
}

export interface PreparedScenes {
  readonly list: () => ReadonlyArray<DefinitionRecord>
  readonly current: (scenarioId: string) => PreparedScene | undefined
}

export const createPreparedScenes = (shipped: ReadonlyArray<ScenarioDefinition>): PreparedScenes => {
  const prepared = new Map(shipped.map(source => {
    const document = scenarioDefinitionSchema.parse(source)
    const scene: PreparedScene = {
      id: scenarioRevisionIdSchema.parse(definitionRevisionIdFor(scenarioDefinitionSchema, document)),
      definitionId: document.id,
      document,
    }
    return [document.id, scene] as const
  }))
  if (prepared.size !== shipped.length) throw new Error('two prepared scenes have one id')
  return {
    list: () => [...prepared.values()].map(scene => ({
      id: scene.definitionId,
      title: scene.document.title,
      ...(scene.document.description === undefined ? {} : { description: scene.document.description }),
      currentRevisionId: scene.id,
      revisionIds: [scene.id],
    })),
    current: scenarioId => {
      const scene = prepared.get(scenarioId)
      return scene === undefined ? undefined : { ...scene, document: structuredClone(scene.document) }
    },
  }
}
