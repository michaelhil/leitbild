import { randomUUID } from 'node:crypto'
import { link, mkdir, open, readFile, rm } from 'node:fs/promises'
import { dirname, join, resolve, posix } from 'node:path'
import { createKnowledge, type Knowledge, type KnowledgeSnapshot } from '@leitbild/knowledge'
import { sourceRevisionSchema } from '@leitbild/contracts'
import { isProcedureMarkdown } from '@leitbild/procmd'
import { nowIso, procedureCatalogSchema, procedureSourceIdSchema, type ProcedureCatalog, type ProcedureDocument, type OperationalObject } from '../../core/model/index.ts'
import { assessmentLeaves } from '@leitbild/procmd'
import { parseProcedureMarkdown } from './procmd.ts'
import { rejectCapabilityInput, rejectCapabilityTarget } from '../../simulation/capability-rejection.ts'

export interface ProcedureSourceConfig {
  readonly sourceId: string
  readonly label: string
  readonly repository: string
  readonly ref: string
  readonly procedurePath: string
  /** Exact publication membership when procedures have different authored owners.
   * Missing or non-procedure members are errors; this never overrides duplicate ids. */
  readonly documentPaths?: ReadonlyArray<string>
  /** Synchronous owner validation against the canonical target at command commit. */
  readonly assertTargetApplicable?: (document: ProcedureDocument, object: OperationalObject) => void
}
export interface ProcedureDocumentRequest {
  readonly sourceId?: string
  readonly procedureId: string
  readonly sourceRevision?: string
  readonly sourcePath?: string
}
export interface ProcedureSourceService {
  readonly assertTargetApplicable?: (document: ProcedureDocument, object: OperationalObject) => void
  readonly listSources: () => ReadonlyArray<ProcedureSourceConfig>
  readonly readCatalog: (config?: { readonly sourceId?: string; readonly refresh?: boolean }) => Promise<ProcedureCatalog>
  readonly readDocument: (config: ProcedureDocumentRequest) => Promise<ProcedureDocument>
  readonly readEvidence: (config: ProcedureEvidenceRequest) => Promise<ProcedureEvidence>
}
export interface ProcedureEvidenceRequest {
  readonly sourceId?: string
  readonly sourceRevision: string
  readonly sourcePath: string
  readonly section?: string
  readonly startLine?: number
  readonly lineCount?: number
}
export type ProcedureEvidence = ReturnType<Knowledge['read']>

const citation = (path: string, revision: string): string =>
  `/wiki?${new URLSearchParams({ path, revision })}`

const syncDirectory = async (path: string): Promise<void> => {
  if (process.platform === 'win32') return // Windows has no fsync of a folder.
  const directory = await open(path, 'r')
  try { await directory.sync() } finally { await directory.close() }
}

// This is selected run source evidence, not a second editable knowledge catalog.
// Publish without overwrite, and finish durable file/directory writes before a
// command can accept a run pinned to this revision. Concurrent equal writes dedupe.
const retain = async (directory: string, path: string, contents: string): Promise<void> => {
  let existing: string | undefined
  try { existing = await readFile(path, 'utf8') } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  if (existing !== undefined) {
    if (existing !== contents) throw new Error('Retained procedure publication conflicts with the same source revision')
    await syncDirectory(directory)
    return
  }
  const temporaryPath = `${path}.${randomUUID()}.tmp`
  try {
    const file = await open(temporaryPath, 'wx', 0o600)
    try { await file.writeFile(contents, 'utf8'); await file.sync() } finally { await file.close() }
    try {
      await link(temporaryPath, path)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      if (await readFile(path, 'utf8') !== contents) throw new Error('Retained procedure publication conflicts with the same source revision')
    }
    await syncDirectory(directory)
  } finally {
    await rm(temporaryPath, { force: true })
  }
}

const bundleFor = (source: ProcedureSourceConfig, knowledge: Knowledge, retained = false) => {
  const prefix = `${source.procedurePath.replace(/\/$/, '')}/`
  const entries = knowledge.navigation()
  const contents = new Map<string, string>()
  const readContent = (path: string): string => {
    let content = contents.get(path)
    if (content === undefined) {
      content = knowledge.read(path).content
      contents.set(path, content)
    }
    return content
  }
  const membership = source.documentPaths === undefined ? undefined : new Set(source.documentPaths)
  if (!retained && membership !== undefined) {
    if (membership.size === 0 || membership.size !== source.documentPaths!.length) throw new Error('Procedure source documentPaths must be nonempty and unique')
    const byPath = new Map(entries.map(entry => [entry.path, entry]))
    for (const path of membership) {
      const entry = byPath.get(path)
      if (!entry || entry.hub || !isProcedureMarkdown(readContent(path))) throw new Error(`Invalid procedure source member: ${path}`)
    }
  }
  const selected = entries.filter(entry => (retained || (membership ? membership.has(entry.path) : entry.path.startsWith(prefix) && !entry.hub))
    && isProcedureMarkdown(readContent(entry.path)))
    .sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0)
    .map(entry => ({ path: entry.path, content: readContent(entry.path) }))
  const snapshot: KnowledgeSnapshot = {
    revision: knowledge.revision,
    // A retained bundle is already the exact selected source, independent of
    // where the current publication organizes its documents.
    documents: selected,
  }
  if (!snapshot.documents.length) throw new Error(`No procedure documents in local publication path ${source.procedurePath}`)
  const metadata = {
    sourceId: source.sourceId, label: source.label, repository: source.repository, ref: source.ref,
    path: retained ? dirname(snapshot.documents[0]!.path) : source.procedurePath, revision: knowledge.revision, fetchedAt: nowIso(),
    sourceUrl: `/wiki?${new URLSearchParams({ revision: knowledge.revision })}`,
  }
  const documents = snapshot.documents.map(document => parseProcedureMarkdown({
    source: metadata, sourcePath: document.path,
    sourceUrl: citation(document.path, knowledge.revision), rawMarkdown: document.content,
  }))
  // Retain direct technical Basis owners, not the transitive wiki. Explicit
  // step links keep this closure small, auditable and tied to authored evidence.
  const evidence = new Map(selected.map(document => [document.path, document]))
  const checkedReferences = new Set<string>()
  for (const document of documents) {
    const tagReferences = document.tags.flatMap(tag => tag.source && /\.md(?:#[^\s]+)?$/.test(tag.source) ? [tag.source] : [])
    const hrefs = document.steps.flatMap((step, index) => [
      ...step.blocks.filter(block => block.kind === 'basis').flatMap(block => [...block.text.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)].map(match => match[1]!)),
      ...(step.assessment ? assessmentLeaves(step.assessment.condition).map(leaf => leaf.source) : []),
      ...(step.decisions ?? []).flatMap(decision => [
        ...(decision.condition ? assessmentLeaves(decision.condition).map(leaf => leaf.source) : []),
        ...(decision.observation ? [decision.observation.source] : []),
        ...(decision.applicability ? [decision.applicability.source] : []),
      ]),
      // Tags belong to the document. Validate them once, at their original
      // position after the first step's references, rather than at every step.
      ...(index === 0 ? tagReferences : []),
    ])
    for (const href of hrefs) {
      if (/^[a-z][a-z0-9+.-]*:|^\//i.test(href)) continue
      const [relative, fragment] = href.split('#')
      const path = relative ? posix.normalize(posix.join(posix.dirname(document.sourcePath), decodeURIComponent(relative))) : document.sourcePath
      const section = fragment ? decodeURIComponent(fragment) : undefined
      const key = JSON.stringify([path, section])
      if (checkedReferences.has(key)) continue
      // A retained path does not prove that a separately cited section exists.
      if (section !== undefined) knowledge.read(path, { section })
      if (!evidence.has(path)) evidence.set(path, { path, content: readContent(path) })
      checkedReferences.add(key)
    }
  }
  snapshot.documents = [...evidence.values()].sort((a, b) => a.path.localeCompare(b.path))
  const ids = new Set<string>()
  for (const document of documents) {
    if (ids.has(document.procedureId)) throw new Error(`Duplicate procedure id ${document.procedureId} in local publication`)
    ids.add(document.procedureId)
  }
  const catalog = procedureCatalogSchema.parse({
    source: metadata,
    procedures: documents.map(document => ({
      sourceId: source.sourceId, procedureId: document.procedureId, title: document.title,
      ...(document.profile === undefined ? {} : { profile: document.profile }),
      ...(document.category === undefined ? {} : { category: document.category }),
      ...(document.appliesTo === undefined ? {} : { appliesTo: document.appliesTo }),
      ...(document.referencePlant === undefined ? {} : { referencePlant: document.referencePlant }),
      ...(document.annotations === undefined ? {} : { annotations: document.annotations }),
      csfsMonitored: document.csfsMonitored, entryTriggers: document.entryTriggers,
      stepCount: document.steps.length, tagCount: document.tags.length,
      sourcePath: document.sourcePath, sourceUrl: document.sourceUrl,
    })).sort((left, right) => left.procedureId.localeCompare(right.procedureId)),
  })
  return { snapshot, documents, catalog }
}

export const createProcedureSourceService = (config: {
  readonly sources?: ReadonlyArray<ProcedureSourceConfig>
  readonly retentionDirectory?: string
  readonly loadKnowledge?: () => Promise<Knowledge>
} = {}): ProcedureSourceService => {
  const sources = config.sources ?? []
  if (sources.length && !config.retentionDirectory) throw new Error('Local procedures require a World source retention directory')
  const directory = config.retentionDirectory ? resolve(config.retentionDirectory) : undefined
  if (sources.length && !config.loadKnowledge) throw new Error('Local procedures require an application-owned knowledge loader')
  const load = config.loadKnowledge ?? (async (): Promise<Knowledge> => { throw new Error('No procedure knowledge source is configured') })
  const sourceFor = (sourceId?: string): ProcedureSourceConfig => {
    const id = sourceId ?? sources[0]?.sourceId
    const source = sources.find(candidate => candidate.sourceId === id)
    if (!source) return rejectCapabilityTarget(`Unknown procedure source: ${id ?? 'none configured'}. Discover the current procedure catalog without sourceId.`)
    return source
  }
  const publicationPath = (source: ProcedureSourceConfig, revision: string) =>
    join(directory!, `${procedureSourceIdSchema.parse(source.sourceId)}-${sourceRevisionSchema.parse(revision)}.json`)

  // One current and one retained publication per service, never a revision
  // history. Immutable Knowledge identity and verified retained bytes are the
  // reuse boundaries; the same revision with replacement bytes is not a hit.
  let current: { readonly source: ProcedureSourceConfig; readonly knowledge: Knowledge; readonly bundle: ReturnType<typeof bundleFor> } | undefined
  const currentBundle = (source: ProcedureSourceConfig, knowledge: Knowledge) => {
    if (current?.source === source && current.knowledge === knowledge) return current.bundle
    const bundle = bundleFor(source, knowledge)
    current = { source, knowledge, bundle }
    return bundle
  }
  let retained: { readonly source: ProcedureSourceConfig; readonly raw: string; readonly knowledge: Knowledge; bundle?: ReturnType<typeof bundleFor> } | undefined
  const retainedPublication = (source: ProcedureSourceConfig, revision: string, raw: string) => {
    if (retained?.source === source && retained.knowledge.revision === revision && retained.raw === raw) return retained
    const knowledge = createKnowledge(JSON.parse(raw) as unknown)
    if (knowledge.revision !== revision) throw new Error('Retained procedure publication revision does not match its pin')
    retained = { source, raw, knowledge }
    return retained
  }
  const freshResult = <T extends ProcedureCatalog | ProcedureDocument>(value: T): T => {
    const result = structuredClone(value)
    result.source.fetchedAt = nowIso()
    return result
  }

  // The configured directory is directly beneath the existing World dataDir.
  // Every first-use writer awaits directory + parent persistence, even if mkdir
  // was won by another writer or a previous attempt failed during fsync.
  let directoryReady: Promise<void> | undefined
  const prepareDirectory = async (): Promise<void> => {
    const pending = directoryReady ??= (async () => {
      try { await mkdir(directory!) } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      }
      await syncDirectory(directory!)
      await syncDirectory(dirname(directory!))
    })()
    try { await pending } catch (error) {
      if (directoryReady === pending) directoryReady = undefined
      throw error
    }
  }

  return {
    assertTargetApplicable: (document, object) => sourceFor(document.source.sourceId).assertTargetApplicable?.(document, object),
    listSources: () => [...sources],
    readCatalog: async (request = {}) => freshResult(currentBundle(sourceFor(request.sourceId), await load()).catalog),
    readEvidence: async request => {
      // Evidence is pinned to one source's retained publication: with several sources, which one is never guessed.
      if (request.sourceId === undefined && sources.length > 1) {
        return rejectCapabilityInput(`This World has ${sources.length} procedure sources (${sources.map(source => source.sourceId).join(', ')}): name sourceId with sourceRevision.`)
      }
      const source = sourceFor(request.sourceId)
      let raw: string
      try { raw = await readFile(publicationPath(source, request.sourceRevision), 'utf8') } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
        return rejectCapabilityInput(`Procedure source ${source.sourceId} has no retained publication at revision ${request.sourceRevision}: read evidence at a revision a procedure run of this source pinned.`)
      }
      const { knowledge } = retainedPublication(source, request.sourceRevision, raw)
      // A path, section or line range the retained publication does not hold is the caller's input, not a fault.
      try {
        return structuredClone(knowledge.read(request.sourcePath, {
          revision: request.sourceRevision,
          ...(request.section === undefined ? {} : { section: request.section }),
          ...(request.startLine === undefined ? {} : { startLine: request.startLine }),
          ...(request.lineCount === undefined ? {} : { lineCount: request.lineCount }),
        }))
      } catch (error) {
        return rejectCapabilityInput(error instanceof Error ? error.message : String(error))
      }
    },
    readDocument: async (request): Promise<ProcedureDocument> => {
      const source = sourceFor(request.sourceId)
      if (request.sourcePath !== undefined && request.sourceRevision === undefined) return rejectCapabilityInput('Procedure sourcePath requires sourceRevision')
      let bundle: ReturnType<typeof bundleFor> | undefined
      if (request.sourceRevision !== undefined) {
        const path = publicationPath(source, request.sourceRevision)
        let raw: string | undefined
        try { raw = await readFile(path, 'utf8') } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
        }
        if (raw !== undefined) {
          const publication = retainedPublication(source, request.sourceRevision, raw)
          bundle = publication.bundle ??= bundleFor(source, publication.knowledge, true)
        }
      }
      if (!bundle) {
        const current = await load()
        if (request.sourceRevision !== undefined && current.revision !== request.sourceRevision) {
          return rejectCapabilityTarget(`Procedure source ${source.sourceId} revision ${request.sourceRevision} is unavailable; it is not retained or currently published`)
        }
        bundle = currentBundle(source, current)
      }
      const document = bundle.documents.find(candidate => candidate.procedureId === request.procedureId)
      if (!document) return rejectCapabilityTarget(`Procedure ${request.procedureId} not found in source ${source.sourceId} at ${bundle.snapshot.revision}`)
      if (request.sourcePath !== undefined && request.sourcePath !== document.sourcePath) {
        return rejectCapabilityInput(`Procedure ${request.procedureId} source path does not match its pinned publication`)
      }
      // Retain every procedure at the selected revision: a future transition may
      // need a different document after deployment has replaced the latest wiki.
      await prepareDirectory()
      await retain(directory!, publicationPath(source, bundle.snapshot.revision), `${JSON.stringify(bundle.snapshot)}\n`)
      return freshResult(document)
    },
  }
}
