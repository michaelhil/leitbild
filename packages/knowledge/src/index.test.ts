import { describe, expect, test } from 'bun:test'
import { createKnowledge, headingsFor, knowledgeSnapshotPath, loadKnowledge } from './index.ts'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const revision = 'a'.repeat(40)
test('navigation omits article metadata and procedure references preserve exact authored identities and steps', () => {
  const procedure = (id: string, branches: string) => `---
type: procedure
procedure-md: 0.7
procedure-id: ${id}
title: Entry
---
# Entry

## Step 1 [id: check] Verify
Action: Check.
${branches}

## Step 2 [id: stop] Stop
Action: Stop.
- Continue → END
`
  const knowledge = createKnowledge({ revision, documents: [
    { path: 'index.md', content: '# Home\n\nSummary retained on the article.' },
    { path: 'world/entry.md', content: procedure('ENTRY', '- Continue → [[E-0#stop]]') },
    { path: 'world/arbitrary-name.md', content: procedure('E-0', '- Continue → END').replaceAll('\n', '\r\n') },
    { path: 'archive/other.md', content: procedure('E-0', '- Continue → END') },
    { path: 'world/unrelated.md', content: procedure('OTHER', '- Continue → END') },
  ] })
  expect(knowledge.navigation()[0]).toEqual({ path: 'index.md', title: 'Home', parent: null, hub: true })
  expect(knowledge.procedureReferences('world/entry.md')).toEqual([
    { path: 'world/arbitrary-name.md', procedureId: 'E-0', steps: [{ id: 'stop', anchor: 'step-2-id-stop-stop' }] },
    { path: 'archive/other.md', procedureId: 'E-0', steps: [{ id: 'stop', anchor: 'step-2-id-stop-stop' }] },
  ])
  expect(knowledge.procedureReferences('world/arbitrary-name.md')).toEqual([])
  expect(knowledge.procedureReferences('index.md')).toEqual([])
})
test('publication is loaded from the application release, not the shared package installation', async () => {
  const release = await mkdtemp(join(tmpdir(), 'knowledge-release-'))
  try {
    await mkdir(join(release, 'knowledge'))
    await writeFile(join(release, 'knowledge/snapshot.json'), JSON.stringify({ revision, documents: [{ path: 'index.md', content: '# Release-owned' }] }))
    const knowledge = await loadKnowledge(knowledgeSnapshotPath(release))
    expect(knowledge.navigation()[0]!.title).toBe('Release-owned')
    expect(knowledge.revision).toBe(revision)
    // A closed group beside it is read only by who asks for it, and never one of another revision.
    const path = knowledgeSnapshotPath(release), ours = () => writeFile(join(release, 'knowledge/closed/ours.json'), JSON.stringify({ revision, documents: [{ path: 'ours.md', content: '# Ours' }] }))
    expect((await loadKnowledge(path, { closed: true })).navigation()).toHaveLength(1)
    await mkdir(join(release, 'knowledge/closed')); await ours()
    expect((await loadKnowledge(path, { closed: true })).read('ours.md').title).toBe('Ours')
    expect(() => knowledge.read('ours.md')).toThrow('not found')
    expect((await loadKnowledge(path)).navigation()).toHaveLength(1)
    await rm(join(release, 'knowledge/closed/ours.json')); await writeFile(join(release, 'knowledge/closed/other.json'), JSON.stringify({ revision: 'f'.repeat(40), documents: [] }))
    await expect(loadKnowledge(path, { closed: true })).rejects.toThrow('another revision')
  } finally { await rm(release, { recursive: true, force: true }) }
})
const fixture = () => createKnowledge({ revision, documents: [
  { path: 'index.md', content: '# Leitbild\n\nReference knowledge.\n## Behavior\nLive state is separate.\n### Detail\nActual observations.\n## Behavior\nSecond section.' },
  { path: 'plugins/example.md', content: '# Cooling\n\nA recirculation loop moves coolant.' },
  { path: 'quality/evaluation.md', content: '# Cooling answers\n\nPrivate-like test examples are not default reference.' },
] })

describe('published knowledge', () => {
  test('hubs expose only immediate real children, with paragraph summaries and intact source', () => {
    const knowledge = createKnowledge({ revision, documents: [
      { path: 'index.md', content: '# Leitbild\n\nHome.' },
      { path: 'world/index.md', content: '# World\n\nExplore [runs](runs.md)\nand **assets**.' },
      { path: 'world/scenes.md', content: '# Scenes\n\nRunning a simulation.' },
      { path: 'world/plugins/index.md', content: '# Plugins\n\nExtensions.' },
      { path: 'world/plugins/plant/index.md', content: '# Plant\n\nPlant models.' },
    ] })
    expect(knowledge.read('index.md').children.map(child => child.path)).toEqual(['world/index.md'])
    expect(knowledge.read('world/index.md').children.map(child => child.title)).toEqual(['Scenes', 'Plugins'])
    expect(knowledge.read('index.md').children.find(entry => entry.path === 'world/index.md')?.summary).toBe('Explore runs and assets.')
    expect(knowledge.read('world/plugins/plant/index.md').parent).toBe('world/plugins/index.md')
    expect(knowledge.read('world/index.md').content).toContain('**assets**')
  })
  test('headings ignore fenced code and have stable duplicate anchors', () => {
    expect(headingsFor('# A\n```md\n# Not a heading\n```\n# A').map(h => h.anchor)).toEqual(['a', 'a-1'])
  })
  test('frontmatter, setext and nested fences share Markdown rendering semantics', () => {
    expect(headingsFor('---\nid: E-0\n---\n# Procedure\n\nStep\n----\n').map(h => [h.title, h.line])).toEqual([['Procedure', 4], ['Step', 6]])
    expect(headingsFor('````md\n```\n# Still code\n````\n# Real\n').map(h => h.title)).toEqual(['Real'])
  })
  test('full reads preserve source bytes, including CRLF', () => {
    const content = '# Original\r\n\r\nText\r\n'
    expect(createKnowledge({ revision, documents: [{ path: 'index.md', content }] }).read('index.md').content).toBe(content)
  })
  test('a heading repeated in a prior code example does not steal its line range', () => {
    const content = '# Page\n\n```md\n## Example\nCode-only content\n```\n\n## Example\nReal content\n## End\nEnd'
    const knowledge = createKnowledge({ revision, documents: [{ path: 'index.md', content }] })
    expect(knowledge.read('index.md', { section: 'example' }).content).toBe('## Example\nReal content')
    expect(knowledge.read('index.md', { section: 'example' }).startLine).toBe(8)
  })
  test('reads exact section including subsections and explicit continuation', () => {
    const result = fixture().read('index.md', { section: 'behavior' })
    expect(result.content).toBe('## Behavior\nLive state is separate.\n### Detail\nActual observations.')
    expect(result.nextLine).toBeUndefined()
    expect(result.sectionComplete).toBe(true)
    expect(result.revision).toBe(revision)
  })
  test('continuation advances within a long section and ends exactly at its boundary', () => {
    const content = ['# Page', '## Long', ...Array.from({ length: 100 }, (_, index) => `Line ${index}`), '## Next', 'Other section'].join('\n')
    const knowledge = createKnowledge({ revision, documents: [{ path: 'index.md', content }] })
    const first = knowledge.read('index.md', { section: 'long', lineCount: 80 })
    const second = knowledge.read('index.md', { section: 'long', startLine: first.nextLine!, lineCount: 80 })
    expect(second.startLine).toBe(82)
    expect(second.endLine).toBe(102)
    expect(second.nextLine).toBeUndefined()
    expect(second.sectionComplete).toBe(true)
    expect(second.content).not.toContain('Other section')
    expect(() => knowledge.read('index.md', { section: 'long', startLine: 103 })).toThrow('outside the selected section')
  })
  test('body search and pagination do not require metadata keywords', () => {
    expect(fixture().search('recirculation').matches[0]?.path).toBe('plugins/example.md')
    expect(fixture().search('cooling').total).toBe(1)
    expect(fixture().search('cooling', { includeQuality: true }).total).toBe(2)
    expect(fixture().search('', { limit: 1 }).nextOffset).toBe(1)
  })
  test('workflow search prefers a useful instruction to incidental mentions', () => {
    const knowledge = createKnowledge({ revision, documents: [
      { path: 'archive/pwr/clock.md', content: '# Archived experiment\n\nHere is how to copy a scene for the historical experiment.' },
      { path: 'engineering-analysis/studies.md', content: '# Proposed studies\n\nCopy the observation. Start a fresh scene.' },
      { path: 'user-interface/people.md', content: '# People\n\nA copy of a scene has its own list of people.' },
      { path: 'world/time-and-copies.md', content: '# Time and copies\n\n## Copies\nTo copy a scene, choose More.' },
      { path: 'licensing.md', content: '# Credits\n\nA copyright may apply.' },
    ] })
    const results = knowledge.search('How do I copy a scene?')
    expect(results.matches[0]).toMatchObject({ path: 'world/time-and-copies.md', section: 'copies' })
    expect(knowledge.search('copy').matches.map(match => match.path)).not.toContain('licensing.md')
  })
  test('exact and scoped research finds designs, archive, and opted-in quality', () => {
    const procedure = (title: string) => `---\ntype: procedure\nprocedure-md: 0.7\nprocedure-id: ECA-0.0\ntitle: ${title}\n---\n# ${title}\n\n## Step 1 [id: check]\nAction: Check the evidence.\n- Continue → END`
    const knowledge = createKnowledge({ revision, documents: [
      { path: 'world/plugins/process-plant/procedures/ECA-0.0.md', content: procedure('Current PWR procedure') },
      { path: 'archive/pwr/procedures/ECA-0.0.md', content: procedure('PWR reference procedure') },
      { path: 'world/packs/process-plant/reference-designs/ld-01/procedures/blackout.md', content: '# LD-01 blackout procedure\n\nAn operating task for LD-01.' },
      { path: 'quality/blackout.md', content: '# Blackout qualification\n\nReviewed ECA-0.0 and recorded the limits.' },
    ] })
    const firstPath = (query: string, options?: Parameters<typeof knowledge.search>[1]) => knowledge.search(query, options).matches[0]?.path
    expect(firstPath('ECA-0.0')).toBe('world/plugins/process-plant/procedures/ECA-0.0.md')
    expect(firstPath('archived PWR ECA-0.0')).toBe('archive/pwr/procedures/ECA-0.0.md')
    expect(firstPath('knowledge/archive/pwr/procedures/ECA-0.0.md')).toBe('archive/pwr/procedures/ECA-0.0.md')
    expect(firstPath('LD-01 operating procedure')).toBe('world/packs/process-plant/reference-designs/ld-01/procedures/blackout.md')
    expect(firstPath('blackout qualification', { prefix: 'quality/' })).toBeUndefined()
    expect(firstPath('blackout qualification', { prefix: 'quality/', includeQuality: true })).toBe('quality/blackout.md')
    expect(knowledge.read('archive/pwr/procedures/ECA-0.0.md', { revision }).content).toBe(procedure('PWR reference procedure'))
  })
  test('unavailable revisions, paths and sections fail honestly', () => {
    expect(() => fixture().read('index.md', { revision: 'b'.repeat(40) })).toThrow('revision')
    expect(() => fixture().read('../secret.md')).toThrow('not found')
    expect(() => fixture().read('index.md', { section: 'missing' })).toThrow('Unknown section')
    expect(() => fixture().read('index.md', { startLine: 999 })).toThrow('outside')
  })
  test('long-line search previews stay small and exact evidence remains readable', () => {
    const content = '# Plant\n' + 'x'.repeat(5000) + ' subcooling ' + 'y'.repeat(5000)
    const knowledge = createKnowledge({ revision, documents: [{ path: 'index.md', content }] })
    const match = knowledge.search('subcooling').matches[0]!
    expect(match.snippet.length).toBeLessThanOrEqual(1200)
    expect(match.snippet).toContain('subcooling')
    expect(match.snippetTruncated).toBe(true)
    expect(knowledge.read(match.path).content).toBe(content)
  })
  test('unsafe and duplicate paths cannot enter a publication', () => {
    for (const path of ['../secret.md', '/secret.md', 'a/../b.md', '.git/a.md']) {
      expect(() => createKnowledge({ revision, documents: [{ path, content: '' }] })).toThrow()
    }
    expect(() => createKnowledge({ revision, documents: [{ path: 'a.md', content: '' }, { path: 'a.md', content: '' }] })).toThrow('duplicate')
  })
})
