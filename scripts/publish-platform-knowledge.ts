import { type DividedKnowledge, divideKnowledge, publishKnowledge } from '../packages/knowledge/src/publish.ts'
import { createKnowledge, type KnowledgeSnapshot } from '../packages/knowledge/src/index.ts'
import { isProcedureMarkdown, parseProcedure } from '../packages/procmd/src/index.ts'
import { worldPlugins } from '../apps/world/src/app-assembly.ts'
import * as leadPlant from '../apps/world/src/engines/lead-plant/tools/write-procedures.ts'
import * as plant from '../apps/world/src/engines/procedure/tools/write-procedures.ts'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'

/** Build-time composition only: validate the links contributed by installed plugins
 * against the exact publication, without a second list of canonical wiki paths. */
export const validateContributedKnowledgeLinks = (
  snapshot: KnowledgeSnapshot,
  contributions: ReadonlyArray<{ readonly owner: string; readonly url: string }>,
): void => {
  const knowledge = createKnowledge(snapshot)
  for (const contribution of contributions) {
    // External references remain supported; this gate proves only the local
    // publication, not availability or contents of third-party documentation.
    if (/^https?:\/\//i.test(contribution.url)) continue
    const url = new URL(contribution.url, 'https://leitbild.invalid')
    if (!contribution.url.startsWith('/wiki?') || url.pathname !== '/wiki') {
      throw new Error(`Invalid local wiki contribution from ${contribution.owner}: ${contribution.url}`)
    }
    const path = url.searchParams.get('path')
    if (!path) throw new Error(`Missing wiki path from ${contribution.owner}`)
    try {
      knowledge.read(path, url.hash ? { section: decodeURIComponent(url.hash.slice(1)) } : {})
    } catch (error) {
      throw new Error(`Invalid wiki contribution from ${contribution.owner}: ${contribution.url}`, { cause: error })
    }
  }
}

/** Every model and automation identity a published procedure pins: an observation basis (modelRef, modelDigest) and
 *  an applicability's model and automation (ref, digest), wherever they stand in the parsed procedure. */
export const procedurePins = (content: string): ReadonlyArray<{ readonly ref: string; readonly digest: string }> => {
  const pins: Array<{ ref: string; digest: string }> = []
  const pin = (value: unknown): value is { ref: string; digest: string } => value !== null && typeof value === 'object'
    && typeof (value as { ref?: unknown }).ref === 'string' && typeof (value as { digest?: unknown }).digest === 'string'
  const walk = (value: unknown): void => {
    if (value === null || typeof value !== 'object') return
    const node = value as Record<string, unknown>
    if (typeof node.modelRef === 'string' && typeof node.modelDigest === 'string') pins.push({ ref: node.modelRef, digest: node.modelDigest })
    for (const key of ['model', 'automation']) if (pin(node[key])) pins.push({ ref: (node[key] as { ref: string }).ref, digest: (node[key] as { digest: string }).digest })
    for (const inner of Object.values(node)) walk(inner)
  }
  walk(parseProcedure(content))
  return pins
}

/** Refuses a publication whose procedures pin an identity that is not current: a ref the plugins name with another
 *  digest, or a ref no plugin names. Each stale pin is listed once, with the documents that hold it. */
export const validateProcedurePins = (snapshot: KnowledgeSnapshot, current: ReadonlyArray<{ readonly ref: string; readonly digest: string }>): void => {
  const digests = new Map<string, Set<string>>()
  for (const { ref, digest } of current) digests.set(ref, new Set([...(digests.get(ref) ?? []), digest]))
  const stale = new Map<string, Set<string>>()
  for (const document of snapshot.documents) {
    if (!isProcedureMarkdown(document.content)) continue
    for (const { ref, digest } of procedurePins(document.content)) {
      if (digests.get(ref)?.has(digest) === true) continue
      const key = `${ref} ${digest.slice(0, 12)}${digests.has(ref) ? ` (current ${[...digests.get(ref)!].map(value => value.slice(0, 12)).join(', ')})` : ' (no plugin names this ref)'}`
      stale.set(key, new Set([...(stale.get(key) ?? []), document.path]))
    }
  }
  if (stale.size > 0) throw new Error(`Published procedures pin identities that are not current; repin them: ${[...stale].map(([pin, paths]) => `${pin} in ${[...paths].sort().join(', ')}`).join('; ')}`)
}

type Definition = Parameters<typeof plant.written>[0]
interface WrittenProcedures { readonly folder: string; readonly shelf: string; readonly tool: string; readonly definitions: ReadonlyArray<Definition>; readonly written: (one: Definition) => string }
/** The files of written procedures that are not what their tool makes of the pages: changed, missing, or left over. */
export const procedureFilesApart = async ({ folder, shelf, definitions, written }: Omit<WrittenProcedures, 'tool'>): Promise<ReadonlyArray<string>> => {
  const made = new Map(definitions.map(one => [`${one.name!}.json`, written(one)]))
  const there = (await readdir(join(folder, shelf)).catch(() => [])).map(name => `${shelf}/${name}`)
  const differ = await Promise.all([...made].map(async ([name, text]) => {
    const file = Bun.file(join(folder, name))
    return !await file.exists() ? `${name} is not there` : await file.text() === text ? undefined : `${name} says something else`
  }))
  return [...differ.filter(one => one !== undefined), ...there.filter(name => !made.has(name)).map(name => `${name} comes from no page`)]
}
/** The page is the source: a wiki is not published beside procedures that were made from another text of it. */
export const validateWrittenProcedures = async (open: KnowledgeSnapshot): Promise<void> => {
  const texts = new Map(open.documents.map(({ path, content }) => [path, content]))
  const pageAt = async (path: string): Promise<string> => texts.get(path) ?? (() => { throw new Error(`A procedure in the public code is made from ${path}, and the wiki has no such page that is open to everybody`) })()
  const ofThePlant = await plant.definitionsFrom(pageAt), named = ofThePlant.lost.filter(one => one.includes(plant.STILL_SAYS))
  if (named.length > 0) throw new Error(`Procedures say what they must not: ${named.join('; ')}`)
  const all: ReadonlyArray<WrittenProcedures> = [
    { folder: plant.FOLDER, shelf: plant.SHELF, tool: 'apps/world/src/engines/procedure/tools/write-procedures.ts', definitions: ofThePlant.definitions, written: plant.written },
    { folder: leadPlant.FOLDER, shelf: leadPlant.SHELF, tool: 'apps/world/src/engines/lead-plant/tools/write-procedures.ts', definitions: leadPlant.definitionsOf(await leadPlant.pagesFrom(pageAt)).definitions, written: leadPlant.written },
  ]
  const wrong = (await Promise.all(all.map(async one => ({ tool: one.tool, apart: await procedureFilesApart(one) })))).filter(({ apart }) => apart.length > 0)
  if (wrong.length > 0) throw new Error(`The procedures in the code are not what their pages say. ${wrong.map(({ tool, apart }) => `Run ${tool} with this wiki and look at what it changes: ${apart.join(', ')}`).join('. ')}`)
}

export const publishPlatformKnowledge = async (root: string, sourceRoot: string): Promise<DividedKnowledge> => {
  const snapshot = await publishKnowledge(root, sourceRoot), divided = divideKnowledge(snapshot)
  // What a page of the site links to has to be there for everybody.
  validateContributedKnowledgeLinks(divided.open, worldPlugins.flatMap(plugin =>
    (plugin.knowledge?.wikiRefs ?? []).map(ref => ({ owner: plugin.descriptor.id, url: ref.url }))))
  validateProcedurePins(snapshot, worldPlugins.flatMap(plugin => plugin.knowledge?.pinnedIdentities?.() ?? []))
  await validateWrittenProcedures(divided.open)
  return divided
}
