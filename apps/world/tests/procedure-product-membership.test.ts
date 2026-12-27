import { describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createKnowledge } from '@leitbild/knowledge'
import { createProcedureSourceService } from '../src/features/procedures/source.ts'
import { procedureSources } from '../src/procedure-sources.ts'

const markdown = (id: string, title: string) => `---\ntype: procedure\nprocedure-md: 0.7\nprocedure-id: ${id}\ntitle: ${title}\n---\n# ${title}\n## Step 1 [id: inspect]\nCheck: Retained publication fixture.\n- Confirmed → END\n`

describe('product procedure content ownership', () => {
  test('model tasks are selected explicitly while prior references remain byte-exact', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'leitbild-product-procedures-'))
    try {
      // World has the procedures of several plants: each request here names this one's.
      const source = procedureSources[0]!, { sourceId } = source
      const selected = source.documentPaths!
      expect(selected).toHaveLength(39)
      expect(selected.filter(path => path.startsWith('world/'))).toEqual([
        'world/plugins/process-plant/procedures/E-0.md',
        'world/plugins/process-plant/procedures/ES-0.1.md',
        'world/plugins/process-plant/procedures/ES-1.3.md',
        'world/plugins/process-plant/procedures/RHR-1.md',
        'world/plugins/process-plant/procedures/ECA-0.0.md',
        'world/plugins/process-plant/procedures/FR-H.3.md',
      ])
      expect(selected).toContain('archive/pwr-reference-model/procedures/FR-H.5.md')
      expect(selected.some(path => path.endsWith('/FR-H.4.md') || path.endsWith('/RHR-2.md'))).toBe(false)
      expect(selected.some(path => path.includes('/ld-01/'))).toBe(false)
      const archivedPath = 'archive/pwr-reference-model/procedures/ES-0.1.md'
      const archivedTransferPath = 'archive/pwr-reference-model/procedures/ES-1.3.md'
      expect(selected).not.toContain(archivedPath)
      expect(selected).not.toContain(archivedTransferPath)
      const original = markdown('ES-0.1', 'Original reference — not a modeled criterion').replaceAll('\n', '\r\n')
      const originalTransfer = markdown('ES-1.3', 'Original transfer reference — not a modeled criterion').replaceAll('\n', '\r\n')
      const archivedDocuments = [{ path: archivedPath, content: original }, { path: archivedTransferPath, content: originalTransfer }]
      const before = createProcedureSourceService({ sources: [{ ...source, documentPaths: [archivedPath, archivedTransferPath] }], retentionDirectory: directory,
        loadKnowledge: async () => createKnowledge({ revision: 'a'.repeat(40), documents: archivedDocuments }) })
      const pinned = await before.readDocument({ procedureId: 'ES-0.1' })
      const pinnedTransfer = await before.readDocument({ procedureId: 'ES-1.3' })
      const documents = selected.map(path => {
        const id = path.split('/').at(-1)!.slice(0, -3)
        return { path, content: markdown(id, path.startsWith('world/') ? `Finite model task ${id}` : `Unqualified reference ${id}`) }
      })
      const current = createProcedureSourceService({ sources: procedureSources, retentionDirectory: directory,
        loadKnowledge: async () => createKnowledge({ revision: 'b'.repeat(40), documents: [...documents, ...archivedDocuments] }) })
      expect((await current.readCatalog({ sourceId })).procedures).toHaveLength(39)
      expect((await current.readDocument({ sourceId, procedureId: 'ES-0.1' })).title).toBe('Finite model task ES-0.1')
      expect((await current.readDocument({ sourceId, procedureId: 'RHR-1' })).title).toBe('Finite model task RHR-1')
      expect((await current.readDocument({ sourceId, procedureId: 'ES-1.3' })).sourcePath).toBe('world/plugins/process-plant/procedures/ES-1.3.md')
      expect((await current.readDocument({ sourceId, procedureId: 'FR-H.5' })).sourcePath).toBe('archive/pwr-reference-model/procedures/FR-H.5.md')
      await expect(current.readDocument({ sourceId, procedureId: 'FR-H.4' })).rejects.toThrow()
      await expect(current.readDocument({ sourceId, procedureId: 'RHR-2' })).rejects.toThrow()
      expect((await current.readDocument({ sourceId, procedureId: 'ECA-0.0' })).sourcePath).toBe('world/plugins/process-plant/procedures/ECA-0.0.md')
      const retained = await current.readDocument({ sourceId, procedureId: 'ES-0.1', sourceRevision: pinned.source.revision, sourcePath: archivedPath })
      expect(retained.rawMarkdown).toBe(original)
      expect(retained.sourcePath).toBe(archivedPath)
      const retainedTransfer = await current.readDocument({ sourceId, procedureId: 'ES-1.3', sourceRevision: pinnedTransfer.source.revision, sourcePath: archivedTransferPath })
      expect(retainedTransfer.rawMarkdown).toBe(originalTransfer)
      expect(retainedTransfer.sourcePath).toBe(archivedTransferPath)
    } finally { await rm(directory, { recursive: true, force: true }) }
  })
})
