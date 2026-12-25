import type { ProcedureCatalog, ProcedureDocument, ProcedureRunState, SceneId } from '../../core/model/index.ts'
import { readProcedureCatalog, readProcedureDocument, readProcedureRuns } from './procedure-client.ts'
import { procedureRunDocumentKey } from './procedure-run-selectors.ts'

export interface ProcedureDocumentRequest {
  readonly sourceId: string
  readonly sourceRevision: string
  readonly procedureId: string
  readonly sourcePath?: string
}

interface SessionSnapshot {
  readonly runs: ReadonlyArray<ProcedureRunState>
  readonly documents: ReadonlyMap<string, ProcedureDocument>
}

export type ProcedureSession = ReturnType<typeof createProcedureSession>

// One route owns this session. Immutable documents are shared across its windows;
// scroll, selection and drafts remain local to each window.
export const createProcedureSession = (config: {
  readonly sceneId: SceneId
  readonly onError: (error: unknown) => void
  readonly readCatalog?: typeof readProcedureCatalog
  readonly readDocument?: typeof readProcedureDocument
  readonly readRuns?: typeof readProcedureRuns
}) => {
  const fetchCatalog = config.readCatalog ?? readProcedureCatalog
  const fetchDocument = config.readDocument ?? readProcedureDocument
  const fetchRuns = config.readRuns ?? readProcedureRuns
  const abort = new AbortController()
  const documents = new Map<string, ProcedureDocument>()
  const documentLoads = new Map<string, Promise<ProcedureDocument>>()
  const listeners = new Set<(state: SessionSnapshot) => void>()
  let runs: ReadonlyArray<ProcedureRunState> = []
  // By source; undefined is the one World takes for the units of the scene.
  const catalogs = new Map<string | undefined, ProcedureCatalog>()
  const catalogLoads = new Map<string | undefined, Promise<ProcedureCatalog>>()
  let runsLoad: Promise<void> | null = null
  let refreshQueued = false
  let disposed = false
  const assertOpen = (): void => { if (disposed) throw new Error('procedure session is closed') }
  const snapshot = (): SessionSnapshot => ({ runs, documents: new Map(documents) })
  const notify = (): void => { if (!disposed) for (const listener of listeners) listener(snapshot()) }
  const report = (error: unknown): void => { if (!disposed) config.onError(error) }
  const cachedDocument = (request: ProcedureDocumentRequest): ProcedureDocument | undefined =>
    [...documents.values()].find(document => document.source.sourceId === request.sourceId
      && document.source.revision === request.sourceRevision && document.procedureId === request.procedureId)
  const checkPath = (document: ProcedureDocument, request: ProcedureDocumentRequest): ProcedureDocument => {
    if (request.sourcePath !== undefined && document.sourcePath !== request.sourcePath) throw new Error('procedure document path does not match requested revision')
    return document
  }
  const readDocument = async (request: ProcedureDocumentRequest): Promise<ProcedureDocument> => {
    assertOpen()
    const cached = cachedDocument(request)
    if (cached) return checkPath(cached, request)
    const key = JSON.stringify([request.sourceId, request.sourceRevision, request.procedureId])
    let loading = documentLoads.get(key)
    if (!loading) {
      loading = (async () => {
        const document = await fetchDocument(config.sceneId, request.procedureId, { ...request, signal: abort.signal })
        assertOpen()
        if (document.source.sourceId !== request.sourceId || document.source.revision !== request.sourceRevision || document.procedureId !== request.procedureId) {
          throw new Error('procedure document identity does not match request')
        }
        documents.set(procedureRunDocumentKey({
          sourceId: document.source.sourceId, sourceRevision: document.source.revision,
          sourcePath: document.sourcePath, procedureId: document.procedureId,
        }), document)
        // Only summaries of actual runs need reactive document enrichment.
        if (runs.some(run => procedureRunDocumentKey(run) === procedureRunDocumentKey({
          sourceId: document.source.sourceId, sourceRevision: document.source.revision,
          sourcePath: document.sourcePath, procedureId: document.procedureId,
        }))) notify()
        return document
      })()
      documentLoads.set(key, loading)
    }
    try { return checkPath(await loading, request) }
    finally { if (documentLoads.get(key) === loading) documentLoads.delete(key) }
  }
  const readCatalog = async (refresh = false, sourceId?: string): Promise<ProcedureCatalog> => {
    assertOpen()
    const underWay = catalogLoads.get(sourceId)
    if (underWay) return await underWay
    const catalog = catalogs.get(sourceId)
    if (catalog && !refresh) return catalog
    const loading = fetchCatalog(config.sceneId, { refresh, signal: abort.signal, ...(sourceId === undefined ? {} : { sourceId }) })
    catalogLoads.set(sourceId, loading)
    try { const loaded = await loading; assertOpen(); catalogs.set(sourceId, loaded); return loaded }
    finally { if (catalogLoads.get(sourceId) === loading) catalogLoads.delete(sourceId) }
  }
  const refreshRuns = async (): Promise<void> => {
    assertOpen()
    if (runsLoad) { refreshQueued = true; return await runsLoad }
    const loading = (async () => {
      do {
        refreshQueued = false
        const response = await fetchRuns(config.sceneId, abort.signal)
        assertOpen()
        runs = response.runs
        notify()
        const unique = new Map(runs.filter(run => run.status !== 'abandoned').map(run => [procedureRunDocumentKey(run), run]))
        // New checkmarks are already visible; missing summary text cannot block them.
        void Promise.all([...unique.values()].map(readDocument)).catch(report)
      } while (refreshQueued && !disposed)
    })()
    runsLoad = loading
    try { await loading }
    finally { if (runsLoad === loading) runsLoad = null }
  }
  return {
    snapshot, readCatalog, readDocument, refreshRuns,
    cachedDocument: (request: ProcedureDocumentRequest) => {
      const document = cachedDocument(request)
      return document ? checkPath(document, request) : undefined
    },
    subscribe: (listener: (state: SessionSnapshot) => void): (() => void) => {
      assertOpen(); listeners.add(listener); listener(snapshot())
      return () => { listeners.delete(listener) }
    },
    dispose: (): void => {
      disposed = true; abort.abort(); listeners.clear(); documents.clear()
    },
  }
}
