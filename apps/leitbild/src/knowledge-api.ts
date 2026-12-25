import { loadKnowledge, knowledgeSnapshotPath, type Knowledge } from '@leitbild/knowledge'
import { z } from 'zod'
import { isProcedureMarkdown } from '@leitbild/procmd'
import { resolve } from 'node:path'
import { readProductSource } from '@leitbild/knowledge/source'
import { jsonError } from './errors.ts'

const pathMissing = (): Response => jsonError(400, 'invalid_request', 'path is required')

const deployedCodeSource = async (): Promise<string | undefined> => {
  const file = Bun.file(resolve(import.meta.dir, '../../../DEPLOYMENT.json'))
  if (!await file.exists()) return undefined // Local development has no deployed source provenance.
  const value = await file.json() as { baseCommit?: string; codeRepository?: string; dirty?: boolean }
  return value.dirty === false && value.codeRepository && value.baseCommit ? `${value.codeRepository}/blob/${value.baseCommit}/` : undefined
}

const searchSchema = z.object({ query: z.string().default(''), prefix: z.string().optional(),
  offset: z.coerce.number().int().nonnegative().default(0), limit: z.coerce.number().int().positive().default(10),
  includeQuality: z.enum(['true', 'false']).default('false'),
})

export const knowledgeResponse = async (request: Request, load: () => Promise<Knowledge> = () => loadKnowledge(knowledgeSnapshotPath(resolve(import.meta.dir, '../../..'))), codeSource: () => Promise<string | undefined> = deployedCodeSource): Promise<Response> => {
  const url = new URL(request.url)
  try {
    if (url.pathname === '/api/knowledge/source') {
      const path = url.searchParams.get('path')
      if (!path) return pathMissing()
      return Response.json(await readProductSource(path, resolve(import.meta.dir, '../../..')))
    }
    // A publication that cannot be read is a fault of the server; the page asked for may well be there.
    const knowledge = await load().catch(error => { console.error('Wiki publication cannot be read', error); return null })
    if (knowledge === null) return jsonError(503, 'knowledge_unavailable', 'The wiki cannot be read just now', true)
    if (url.pathname === '/api/knowledge/image') {
      const path = url.searchParams.get('path')
      if (!path) return pathMissing()
      const revision = url.searchParams.get('revision') ?? undefined
      const image = knowledge.image(path, revision)
      return new Response(Buffer.from(image.base64, 'base64'), { headers: {
        'Content-Type': image.mediaType, 'X-Content-Type-Options': 'nosniff',
        'Cache-Control': revision ? 'public, max-age=31536000, immutable' : 'no-store',
      } })
    }
    if (url.pathname === '/api/knowledge/index') return Response.json({ revision: knowledge.revision, documents: knowledge.navigation(), sourceBaseUrl: await codeSource() })
    if (url.pathname === '/api/knowledge/search') {
      const input = searchSchema.parse(Object.fromEntries(url.searchParams))
      return Response.json(knowledge.search(input.query, { offset: input.offset, limit: input.limit,
        includeQuality: input.includeQuality === 'true', ...(input.prefix ? { prefix: input.prefix } : {}) }))
    }
    if (url.pathname === '/api/knowledge/read') {
      const path = url.searchParams.get('path')
      if (!path) return pathMissing()
      const revision = url.searchParams.get('revision')
      const section = url.searchParams.get('section')
      const document = knowledge.read(path, { ...(revision ? { revision } : {}), ...(section ? { section } : {}) })
      return Response.json({
        ...document,
        ...(isProcedureMarkdown(document.content) ? { procedures: knowledge.procedureReferences(path) } : {}),
      })
    }
    return jsonError(404, 'route_not_found', 'Unknown knowledge route')
  } catch (error) {
    if (error instanceof z.ZodError) return jsonError(400, 'invalid_request', error.message)
    return jsonError(404, 'knowledge_not_found', error instanceof Error ? error.message : String(error))
  }
}
