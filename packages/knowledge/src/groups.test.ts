import { expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { groupsOf, namedGroup, PUBLISHED } from './groups.ts'
import { divideKnowledge, openedSince } from './publish.ts'

const page = (path: string, group?: string, text = '# Page\n'): { path: string; content: string } => ({ path, content: group === undefined ? text : `---\nin: ${group}\n---\n${text}` })
const wiki = (...documents: { path: string; content: string }[]) => ({ revision: 'a'.repeat(40), documents: [page('index.md'), ...documents] })

test('a page lies in the group it names, else in the one of the nearest index above it, else with what everybody reads', () => {
  const groups = groupsOf([page('index.md'), page('handbook/words.md'), page('plants/index.md', 'harbour-study'), page('plants/alarm.md'), page('plants/weak.md', 'omars-own'),
    page('plants/deep/index.md'), page('plants/deep/er/page.md'), page('plants/shown/index.md', PUBLISHED), page('plants/shown/page.md')])
  expect(Object.fromEntries(groups)).toEqual({
    'index.md': PUBLISHED, 'handbook/words.md': PUBLISHED, 'plants/index.md': 'harbour-study', 'plants/alarm.md': 'harbour-study', 'plants/weak.md': 'omars-own',
    'plants/deep/index.md': 'harbour-study', 'plants/deep/er/page.md': 'harbour-study', 'plants/shown/index.md': PUBLISHED, 'plants/shown/page.md': PUBLISHED,
  })
})

test('only the head of a page names its group, and a name that cannot be read is refused, not taken for open', () => {
  expect(namedGroup('a.md', '# Page\n\nin: harbour-study\n')).toBeUndefined()
  expect(namedGroup('a.md', '---\ntitle: A\n---\nin: harbour-study\n')).toBeUndefined()
  expect(namedGroup('a.md', '---\r\ntitle: A\r\nin: harbour-study\r\n---\r\n')).toBe('harbour-study')
  for (const head of ['in:', 'in: Harbour study', 'in: ../open', 'in: one\nin: two', 'In: harbour-study', ' in: harbour-study', 'in : harbour-study']) expect(() => namedGroup('a.md', `---\n${head}\n---\n`)).toThrow('a.md must name one group')
  expect(() => namedGroup('a.md', '--- \nin: harbour-study\n---\n')).toThrow('exactly ---')
})

test('what is not for everybody is not in what is published: neither its text nor its pictures', () => {
  const whole = { ...wiki(page('open.md', undefined, '[Closed](plants/alarm.md) ![Both](both.png)'), page('plants/index.md', 'harbour-study'), page('plants/alarm.md', undefined, 'A secret. ![Own](own.png) ![Both](../both.png)')),
    images: ['both.png', 'plants/own.png'].map(path => ({ path, mediaType: 'image/png' as const, base64: 'AA==' })) }
  const { open, closed, leadIn } = divideKnowledge(whole)
  expect(open.documents.map(({ path }) => path)).toEqual(['index.md', 'open.md'])
  expect(open.images?.map(({ path }) => path)).toEqual(['both.png'])
  expect(JSON.stringify(open)).not.toContain('secret')
  expect([...closed.keys()]).toEqual(['harbour-study'])
  expect(closed.get('harbour-study')!.images?.map(({ path }) => path)).toEqual(['both.png', 'plants/own.png'])
  expect(leadIn).toEqual([{ from: 'open.md', to: 'plants/alarm.md' }])
})

test('a wiki in which no page names a group is published as it is', () => {
  const whole = wiki(page('a.md'), page('b/c.md'))
  expect(divideKnowledge(whole)).toEqual({ open: whole, closed: new Map(), leadIn: [] })
})

test('the first page is for everybody, and a procedure is not open while a page it names is closed', () => {
  expect(() => divideKnowledge({ revision: 'a'.repeat(40), documents: [page('index.md', 'harbour-study')] })).toThrow('first page')
  const procedure = '---\ntype: procedure\nprocedure-md: 0.7\nprocedure-id: TEST\ntitle: Test\n---\n## Step 1 [id: check]\n- [Why](basis.md)\n'
  expect(() => divideKnowledge(wiki({ path: 'test.md', content: procedure }, page('basis.md', 'harbour-study')))).toThrow('test.md leads to basis.md')
  expect(divideKnowledge(wiki({ path: 'test.md', content: procedure }, page('basis.md'), page('other.md', 'harbour-study'))).open.documents).toHaveLength(3)
})

test('two groups are apart: neither has the pages of the other, and a page of one that leads into the other is no fault, but a procedure is', () => {
  const [one, two] = ['harbour-study', 'omars-own'].map(group => page(`${group}/index.md`, group, `Of ${group}. [There](../${group === 'omars-own' ? 'harbour-study' : 'omars-own'}/index.md)\n`)) as [ReturnType<typeof page>, ReturnType<typeof page>]
  const { open, closed, leadIn } = divideKnowledge(wiki(one, two))
  expect([...closed].map(([group, { documents }]) => [group, documents.map(({ path }) => path)])).toEqual([['harbour-study', ['harbour-study/index.md']], ['omars-own', ['omars-own/index.md']]])
  expect(open.documents.map(({ path }) => path)).toEqual(['index.md'])
  expect(leadIn).toEqual([])
  const procedure = page('harbour-study/test.md', undefined, '---\ntype: procedure\nprocedure-md: 0.7\nprocedure-id: TEST\ntitle: Test\n---\n## Step 1 [id: check]\n- [Why](../omars-own/index.md)\n')
  expect(() => divideKnowledge(wiki(one, two, procedure))).toThrow('harbour-study/test.md leads to omars-own/index.md')
})

test('the pages that open for the first time are named: closed until then, or not there', async () => {
  const root = await mkdtemp(join(tmpdir(), 'opened-since-'))
  const git = (...words: string[]): string => {
    const did = Bun.spawnSync(['git', '-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...words], { cwd: root })
    if (did.exitCode !== 0) throw new Error(did.stderr.toString())
    return did.stdout.toString().trim()
  }
  const commits = async (...pages: ReturnType<typeof page>[]): Promise<string> => {
    for (const { path, content } of pages) { await mkdir(dirname(join(root, path)), { recursive: true }); await Bun.write(join(root, path), content) }
    git('add', '.'); git('commit', '-q', '-m', 'pages')
    return git('rev-parse', 'HEAD')
  }
  try {
    git('init', '-q')
    const before = await commits(page('index.md'), page('open.md'), page('plants/index.md', 'harbour-study'), page('plants/alarm.md'))
    const now = [page('index.md'), page('open.md', undefined, '# Changed\n'), page('plants/index.md', PUBLISHED), page('plants/alarm.md'), page('new.md')]
    expect(await openedSince(root, before, divideKnowledge({ revision: 'b'.repeat(40), documents: now }).open)).toEqual([
      { path: 'plants/index.md', was: 'closed' }, { path: 'plants/alarm.md', was: 'closed' }, { path: 'new.md', was: 'not there' }])
  } finally { await rm(root, { recursive: true, force: true }) }
})
