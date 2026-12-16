import { createHash } from 'node:crypto'
import type { WorkspaceId } from '@leitbild/contracts'
import {
  createRevisionedDefinitionStore,
  definitionRevisionIdFor,
  stableJson,
  type DefinitionRecord,
  type DefinitionRevision,
  type RevisionedDefinitionStore,
} from '@leitbild/module-runtime'
import { z } from 'zod'
import { scenarioDefinitionSchema,type ScenarioDefinition } from './definition.ts'

export const scenarioRevisionIdSchema = z.string()
  .regex(/^revision-[a-f0-9]{32}$/)
  .brand<'ScenarioRevisionId'>()
export type ScenarioRevisionId = z.infer<typeof scenarioRevisionIdSchema>

export type ScenarioRecord = DefinitionRecord
export type ScenarioRevision = Omit<DefinitionRevision<ScenarioDefinition>, 'id'> & {
  readonly id: ScenarioRevisionId
}

export interface ScenarioLibrary {
  readonly create: (source: ScenarioDefinition) => Promise<ScenarioRevision>
  readonly update: (source: ScenarioDefinition, expectedRevisionId: ScenarioRevisionId) => Promise<ScenarioRevision>
  readonly list: () => Promise<ReadonlyArray<ScenarioRecord>>
  readonly get: (scenarioId: string) => Promise<ScenarioRecord | undefined>
  readonly getRevision: (revisionId: ScenarioRevisionId) => Promise<ScenarioRevision | undefined>
  readonly currentRevision: (scenarioId: string) => Promise<ScenarioRevision | undefined>
  readonly delete: (scenarioId: string, expectedRevisionId: ScenarioRevisionId) => Promise<boolean>
  /** Whether this is one of the prepared scenes World ships: read only, never written to a Workspace's catalog. */
  readonly prepared: (scenarioId: string) => boolean
  /**
   * Keeps the revision of a prepared scene a Run is made from in the Workspace, outside its catalog, so the Run still
   * finds it after a release has changed the scene. A revision written in the Workspace is kept already.
   */
  readonly keep: (revision: ScenarioRevision) => Promise<void>
}

/** A prepared scene cannot be changed or deleted; a scenario of one's own can be made from it. */
export const preparedScenarioRefusal = (scenarioId: string): Error =>
  Object.assign(new Error(`${scenarioId} is a prepared scene and cannot be changed; save it as a new scenario`), { code: 'scenario_prepared' })

const asScenarioRevision = (
  revision: DefinitionRevision<ScenarioDefinition>,
): ScenarioRevision => ({ ...revision, id: scenarioRevisionIdSchema.parse(revision.id) })

/**
 * The scenarios of a Workspace: the prepared scenes World ships, served as they are (their revision is the digest of
 * the scene as published, the one featured.ts names), and beside them the ones written in this Workspace, each a
 * series of revisions on disk. A Workspace's catalog holds nothing of a prepared scene; the revision a Run was made
 * from is kept beside it (`keep`), and one an earlier release wrote is found the same way, so a Run that names it opens.
 */
export const createLocalScenarioLibrary = (config: {
  readonly workspaceId: WorkspaceId
  readonly rootDir: string
  readonly prepared: ReadonlyArray<ScenarioDefinition>
}): ScenarioLibrary => {
  const store: RevisionedDefinitionStore<ScenarioDefinition> = createRevisionedDefinitionStore({
    workspaceId: config.workspaceId,
    rootDir: config.rootDir,
    documentSchema: scenarioDefinitionSchema,
    metadata: source => ({
      id: source.id,
      title: source.title,
      ...(source.description === undefined ? {} : { description: source.description }),
    }),
  })
  const shippedAt = new Date().toISOString()
  const prepared = new Map(config.prepared.map(source => {
    const document = scenarioDefinitionSchema.parse(source)
    const revision: ScenarioRevision = {
      id: scenarioRevisionIdSchema.parse(definitionRevisionIdFor(scenarioDefinitionSchema, document)),
      workspaceId: config.workspaceId,
      definitionId: document.id,
      digest: createHash('sha256').update(stableJson(document)).digest('hex'),
      createdAt: shippedAt,
      document,
    }
    return [document.id, revision] as const
  }))
  if (prepared.size !== config.prepared.length) throw new Error('two prepared scenes have one id')
  const preparedByRevision = new Map([...prepared.values()].map(revision => [revision.id, revision]))
  const recordOf = (revision: ScenarioRevision): ScenarioRecord => ({
    id: revision.definitionId,
    title: revision.document.title,
    ...(revision.document.description === undefined ? {} : { description: revision.document.description }),
    currentRevisionId: revision.id,
    revisionIds: [revision.id],
  })
  const own = (scenarioId: string) => {
    if (prepared.has(scenarioId)) throw preparedScenarioRefusal(scenarioId)
  }
  return {
    create: async source => {
      if (prepared.has(source.id)) throw new Error(`Definition already exists: ${source.id}`)
      return asScenarioRevision(await store.create(source))
    },
    update: async (source, expectedRevisionId) => {
      own(source.id)
      return asScenarioRevision(await store.update(source, expectedRevisionId))
    },
    list: async () => [
      ...[...prepared.values()].map(recordOf),
      ...(await store.list()).filter(record => !prepared.has(record.id)),
    ],
    get: async scenarioId => {
      const shipped = prepared.get(scenarioId)
      return shipped === undefined ? await store.get(scenarioId) : recordOf(shipped)
    },
    getRevision: async revisionId => {
      const shipped = preparedByRevision.get(revisionId)
      if (shipped !== undefined) return shipped
      const revision = await store.getRevision(revisionId)
      return revision === undefined ? undefined : asScenarioRevision(revision)
    },
    currentRevision: async scenarioId => {
      const shipped = prepared.get(scenarioId)
      if (shipped !== undefined) return shipped
      const revision = await store.currentRevision(scenarioId)
      return revision === undefined ? undefined : asScenarioRevision(revision)
    },
    delete: async (scenarioId, expectedRevisionId) => {
      own(scenarioId)
      return await store.delete(scenarioId, expectedRevisionId)
    },
    prepared: scenarioId => prepared.has(scenarioId),
    keep: async revision => {
      if (preparedByRevision.has(revision.id)) await store.keep(revision.document)
    },
  }
}
