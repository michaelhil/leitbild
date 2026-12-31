import { createKnowledge, safeDocumentPath, safeKnowledgeImagePath, type KnowledgeSnapshot } from './index.ts'
import { blobsOf } from './blobs.ts'
import { groupsOf, PUBLISHED } from './groups.ts'
import { posix } from 'node:path'
import { readProductSource } from './source.ts'
import { parseProductSourceReference } from './source-reference.ts'
import { updateSchematicDocument } from './schematic.ts'
import { isProcedureMarkdown, validateProcedurePublication } from '@leitbild/procmd'
import { marked } from 'marked'
import { markdownBody } from './markdown.ts'

const markdownLinks = (content: string, kind: 'link' | 'image'): string[] => {
  const links: string[] = []
  marked.walkTokens(marked.lexer(markdownBody(content)), token => {
    if ((token.type === 'image' || token.type === 'link') && token.type === kind) links.push(token.href)
  })
  return links
}

const git = async (root: string, args: string[]): Promise<string> => {
  const child = Bun.spawn(['git', '-C', root, ...args], { stdout: 'pipe', stderr: 'pipe' })
  const [out, error, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
  if (code !== 0) throw new Error(`Knowledge Git input failed: ${error}`)
  return out
}

/** Every page of one revision of the wiki, in the order of their paths. */
const documentsAt = async (root: string, revision: string): Promise<KnowledgeSnapshot['documents']> => {
  const pages = (await git(root, ['ls-tree', '-r', '-z', revision])).split('\0').flatMap(line => {
    const [, blob, path] = /^\d+ blob ([a-f0-9]+)\t(.+)$/s.exec(line) ?? []
    return blob !== undefined && path !== undefined && safeDocumentPath(path) && path !== 'AGENTS.md' ? [{ blob, path }] : []
  }).sort((a, b) => a.path < b.path ? -1 : 1)
  const contents = await blobsOf(root, pages.map(({ blob }) => blob))
  return pages.map(({ path }, i) => ({ path, content: new TextDecoder().decode(contents[i]!) }))
}

const localTarget = (from: string, href: string): string => posix.normalize(posix.join(posix.dirname(from), decodeURIComponent(href)))
/** The pictures of the wiki that a page shows. */
const imagesOf = (document: KnowledgeSnapshot['documents'][number]): string[] => markdownLinks(document.content, 'image').flatMap(href => {
  if (/^https:\/\//i.test(href)) return []
  if (/^[a-z][a-z\d+.-]*:/i.test(href) || href.startsWith('/') || href.includes('?') || href.includes('#')) throw new Error(`Unsupported knowledge image in ${document.path}: ${href}`)
  const path = localTarget(document.path, href)
  if (!safeKnowledgeImagePath(path)) throw new Error(`Knowledge images must name a local PNG or WebP: ${document.path}: ${href}`)
  return [path]
})
/** The pages of the wiki that a page links to. */
const pagesLinkedFrom = (document: KnowledgeSnapshot['documents'][number]): string[] => markdownLinks(document.content, 'link').flatMap(href => {
  const target = href.split('#')[0]!
  return target === '' || /^[a-z][a-z\d+.-]*:/i.test(href) || href.startsWith('/') ? [] : [localTarget(document.path, target)]
})

/** Check actual served source and return the exact code files needed for inspection.
 * Packaging includes these validated references, not entire development directories.
 * Knowledge references already live in the publication rather than separate files.
 */
export const validateKnowledgeSources = async (snapshot: KnowledgeSnapshot, sourceRoot?: string): Promise<ReadonlyArray<string>> => {
  const paths = new Set<string>()
  for (const document of snapshot.documents) {
    for (const href of markdownLinks(document.content, 'link')) {
      if (!href.startsWith('source:')) continue
      if (!sourceRoot) throw new Error('A product source root is required to validate implementation links')
      const ref = parseProductSourceReference(href.slice(7).replace(/#L(\d+)(?:-L?(\d+))?$/, (_match, start, end) => `:${start}${end ? `-${end}` : ''}`))
      if (!ref) throw new Error(`Invalid source reference in ${document.path}: ${href}`)
      const source = await readProductSource(ref.path, sourceRoot).catch(error => {
        throw new Error(`Invalid source link in ${document.path}: ${href}: ${error instanceof Error ? error.message : String(error)}`)
      })
      if (ref.lineRanges.some(range => range.endLine > source.totalLines)) throw new Error(`Source line range exceeds file in ${document.path}: ${href}`)
      if (!source.path.startsWith('knowledge/')) paths.add(source.path)
    }
  }
  return [...paths].sort()
}

export const publishKnowledge = async (root: string, sourceRoot?: string): Promise<KnowledgeSnapshot> => {
  if ((await git(root, ['status', '--porcelain'])).trim()) throw new Error('Commit the knowledge repository before publishing')
  const revision = (await git(root, ['rev-parse', 'HEAD'])).trim()
  const documents = await documentsAt(root, revision)
  if (!documents.some(document => document.path === 'index.md')) throw new Error('Knowledge repository requires index.md')
  const imagePaths = new Set(documents.flatMap(imagesOf))
  const images = await Promise.all([...imagePaths].sort().map(async path => {
    const child = Bun.spawn(['git', '-C', root, 'show', `${revision}:${path}`], { stdout: 'pipe', stderr: 'pipe' })
    const [bytes, error, code] = await Promise.all([new Response(child.stdout).arrayBuffer(), new Response(child.stderr).text(), child.exited])
    if (code !== 0) throw new Error(`Knowledge image unavailable: ${path}: ${error.trim()}`)
    const buffer = Buffer.from(bytes)
    const png = buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    const webp = buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP'
    if (buffer.length > 5_000_000 || (path.endsWith('.png') ? !png : !webp)) throw new Error(`Knowledge image must be a valid PNG/WebP signature and at most 5 MB: ${path}`)
    return { path, mediaType: path.endsWith('.png') ? 'image/png' as const : 'image/webp' as const, base64: buffer.toString('base64') }
  }))
  const snapshot = { revision, documents, ...(images.length ? { images } : {}) }
  const knowledge = createKnowledge(snapshot)
  validateProcedurePublication(documents, (fromPath, href, requireSection) => {
    if (/^[a-z][a-z\d+.-]*:/i.test(href) || href.startsWith('/')) throw new Error(`Assessment source must name a local engineering owner in ${fromPath}: ${href}`)
    const [target, section] = href.split('#')
    const path = target ? posix.normalize(posix.join(posix.dirname(fromPath), decodeURIComponent(target))) : fromPath
    if (!path.endsWith('.md') || (requireSection && !section)) throw new Error(`Assessment source requires an explicit Markdown document${requireSection ? ' and section' : ''} in ${fromPath}: ${href}`)
    knowledge.read(path, section ? { section: decodeURIComponent(section) } : {})
  })
  await validateKnowledgeSources(snapshot, sourceRoot)
  for (const document of documents) {
    if (/^```plant-schematic\s*$/m.test(document.content)
      && updateSchematicDocument(document.content) !== document.content)
      throw new Error(`Stale generated schematic in ${document.path}; regenerate before publishing`)
    // Relative authored document links must resolve in this exact publication.
    // External/code references are independently checkable, not mirrored here.
    for (const href of markdownLinks(document.content, 'link')) {
      if (/^[a-z][a-z\d+.-]*:/i.test(href) || href.startsWith('/')) continue
      const [target, section] = href.split('#')
      const path = target ? posix.normalize(posix.join(posix.dirname(document.path), decodeURIComponent(target))) : document.path
      if (!path.endsWith('.md')) throw new Error(`Use an explicit Markdown document link in ${document.path}: ${href}`)
      knowledge.read(path, section ? { section: decodeURIComponent(section) } : {})
    }
  }
  return snapshot
}

export interface DividedKnowledge {
  /** What everybody may read: the only part that is served. */
  readonly open: KnowledgeSnapshot
  /** The other groups, each by its name. */
  readonly closed: ReadonlyMap<string, KnowledgeSnapshot>
  /** Links of open pages that lead to closed ones: whoever follows one finds nothing there. */
  readonly leadIn: ReadonlyArray<{ readonly from: string; readonly to: string }>
}
/** Divides a publication that was checked as a whole into one for each group. */
export const divideKnowledge = (whole: KnowledgeSnapshot): DividedKnowledge => {
  const groups = groupsOf(whole.documents)
  const parts = new Map([...new Set(groups.values())].map((group): [string, KnowledgeSnapshot] => {
    const documents = whole.documents.filter(({ path }) => groups.get(path) === group), shown = new Set(documents.flatMap(imagesOf)), images = (whole.images ?? []).filter(({ path }) => shown.has(path))
    return [group, { revision: whole.revision, documents, ...(images.length ? { images } : {}) }]
  }))
  const open = parts.get(PUBLISHED)
  if (open === undefined || !open.documents.some(({ path }) => path === 'index.md')) throw new Error(`The first page of the wiki must lie in the group ${PUBLISHED}`)
  const leadIn = open.documents.flatMap(document => [...new Set(pagesLinkedFrom(document))].filter(to => groups.get(to) !== PUBLISHED).map(to => ({ from: document.path, to })))
  parts.delete(PUBLISHED)
  if (parts.size > 0) {
    // Whoever may work by a procedure may read what it stands on, and go on in the procedures it names.
    const apart = new Set<string>(), together = (from: string, to: string): void => {
      if (groups.get(to) !== PUBLISHED && groups.get(to) !== groups.get(from)) apart.add(`${from} leads to ${to}`)
    }
    for (const document of whole.documents) if (isProcedureMarkdown(document.content)) for (const to of pagesLinkedFrom(document)) together(document.path, to)
    validateProcedurePublication(whole.documents, (from, href) => { const target = href.split('#')[0]!; if (target !== '') together(from, localTarget(from, target)) })
    if (apart.size > 0) throw new Error(`A procedure and the pages it names must be open to the same people: ${[...apart].join('; ')}`)
    validateProcedurePublication(open.documents)
  }
  return { open, closed: parts, leadIn }
}

/** The pages that everybody may read in `open` and could not at `before`: closed then, or not there. For a release to name. */
export const openedSince = async (root: string, before: string, open: KnowledgeSnapshot): Promise<ReadonlyArray<{ readonly path: string; readonly was: 'closed' | 'not there' }>> => {
  const groups = groupsOf(await documentsAt(root, before))
  return open.documents.filter(({ path }) => groups.get(path) !== PUBLISHED).map(({ path }) => ({ path, was: groups.has(path) ? 'closed' as const : 'not there' as const }))
}
