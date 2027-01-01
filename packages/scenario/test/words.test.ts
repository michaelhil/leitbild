// The words of this package are the model's: what it says in comments, in names, in what it tells an agent and in its two
// pages is checked against the words never to use for a concept (concepts.json).
import { expect, test } from 'bun:test'
import ts from 'typescript'

const root = new URL('../', import.meta.url)
const concepts: { never: { word: string; say: string }[]; statements: { id: number }[]; words: { word: string }[] } =
  await Bun.file(new URL('concepts.json', root)).json()
const never = new Set(concepts.never.map(entry => entry.word.toLowerCase()))
/** Words of today's code that name no concept of the model: never in a comment or a name here. */
const neverInCode = new Set([...never, ...['resource', 'module', 'snapshot', 'event', 'command', 'handler', 'manager', 'service',
  'context'].flatMap(word => [word, `${word}s`])])
/** Names the language and its tools have given, and not this package: they name no concept. */
const ofTheLanguage = new Set(['Object', 'values', 'toMatchObject', 'ScriptTarget', 'addEventListener', 'removeEventListener'])

/** The text of a page as it is read: without what is quoted, and without what is code. */
const textOf = (raw: string): string =>
  raw.split('\n').filter(line => !line.trimStart().startsWith('>')).join('\n').replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ')
const found = (text: string, words: ReadonlySet<string>): string[] =>
  [...new Set((text.toLowerCase().match(/[a-z][a-z'-]*/g) ?? []).filter(word => words.has(word)))]

/** Of one file of code: its comments, the names it gives and uses, and the texts it writes. */
const read = (file: string, raw: string): { comments: string; names: string; texts: string } => {
  const source = ts.createSourceFile(file, raw, ts.ScriptTarget.Latest, true), comments = new Map<number, string>(), names: string[] = [],
    texts: string[] = []
  const walk = (node: ts.Node): void => {
    if (ts.isJSDoc(node)) return
    for (const range of [...(ts.getLeadingCommentRanges(raw, node.getFullStart()) ?? []), ...(ts.getTrailingCommentRanges(raw, node.getEnd()) ?? [])])
      comments.set(range.pos, raw.slice(range.pos, range.end))
    if (ts.isIdentifier(node) && !ofTheLanguage.has(node.text)) names.push(node.text.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_0-9]+/g, ' '))
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node))
      texts.push(node.text === 'object' ? '' : node.text)
    node.getChildren(source).forEach(walk)
  }
  walk(source)
  return { comments: [...comments.values()].join('\n').replace(/`[^`]*`/g, ' '), names: names.join(' '), texts: texts.join('\n') }
}
const files = async (pattern: string): Promise<string[]> =>
  (await Array.fromAsync(new Bun.Glob(pattern).scan({ cwd: root.pathname.replace(/^\/([A-Za-z]:)/, '$1') }))).map(file =>
  file.replaceAll('\\', '/')).sort()
const text = (file: string): Promise<string> => Bun.file(new URL(file, root)).text()

test('the package has the words of the model: eight words, 118 statements, and the words never to use', () => {
  expect(concepts.words.map(entry => entry.word).sort()).toEqual(['action', 'agent', 'component', 'engine', 'role', 'scenario', 'session', 'view'])
  expect(concepts.statements.map(statement => statement.id)).toEqual(Array.from({ length: 118 }, (_, i) => i + 1))
  expect(never.size).toBeGreaterThan(40)
})

test.each(['src/guide.md', 'README.md'])('%s uses no word that is never used for a concept', async page => {
  expect(found(textOf(await text(page)), never)).toEqual([])
})

const code = [...await files('src/**/*.ts'), ...await files('test/**/*.ts')]
test('the code is found', () => expect(code.length).toBeGreaterThan(5))

test.each(code)('%s: its comments and its names use the words of the model', async file => {
  const { comments, names } = read(file, await text(file))
  expect({ comments: found(comments, neverInCode), names: found(names, neverInCode) }).toEqual({ comments: [], names: [] })
})

// What a session tells an agent is written in the model's words too. Words in double quotation marks are names that are quoted.
test.each(code.filter(file => file.startsWith('src/')))('%s: what it tells uses the words of the model', async file => {
  expect(found(read(file, await text(file)).texts.replace(/"[^"]*"/g, ' '), never)).toEqual([])
})
