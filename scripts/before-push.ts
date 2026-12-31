// The look before a push. What was pushed to a public place stays public, so every commit that goes out is looked at, not only the last
// one: no file of a private/ folder, nothing that looks like a key, and no word of the private list (apps/synergon/tools/banned.ts, which
// reads the list from this machine). It says where, and never what it found. Git runs it by .githooks/pre-push, once a machine has said
//   git config core.hooksPath .githooks
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { blobsOf } from '../packages/knowledge/src/blobs.ts'
import { git } from './git.ts'

const repository = resolve(import.meta.dir, '..')
export interface Outgoing { readonly blob: string; readonly path: string }

const KEYS: ReadonlyArray<readonly [string, RegExp]> = [
  ['a private key', /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----\s*[A-Za-z0-9+/=]{20}/],
  ['the signing key of proofs', /(?<![\w.-])[\w-]{43}\.[\w-]{43}(?![\w.-])/],
  ['a key of a provider', /(?<![\w-])(?:sk-(?:ant-|proj-|or-)?[\w-]{32,}|AIza[\w-]{35}|gsk_\w{40,}|hf_\w{30,})/],
  ['a key of a service', /(?<![\w-])(?:gh[pousr]_\w{36,}|github_pat_\w{40,}|xox[abprs]-[\w-]{20,}|AKIA[0-9A-Z]{16}|GOCSPX-[\w-]{20,})/],
]
/** What looks like a key in a text: the line, and which sort. */
export const keysIn = (text: string): ReadonlyArray<{ readonly line: number; readonly sort: string }> =>
  KEYS.flatMap(([sort, pattern]) => [...text.matchAll(new RegExp(pattern, 'g'))].map(({ index }) => ({ line: text.slice(0, index).split('\n').length, sort })))
export const isPrivate = (path: string): boolean => path.split('/').slice(0, -1).includes('private') || /(?:^|\/)\.env(?:\.(?!example$)[^/]+)?$/.test(path)

/** The files that the commits from `tips` bring, each version once. `known`: what is out already, as git names it. */
export const outgoing = async (root: string, tips: ReadonlyArray<string>, known: ReadonlyArray<string>): Promise<ReadonlyArray<Outgoing>> => {
  if (tips.length === 0) return []
  const words = (await git(root, 'log', '--raw', '-z', '--no-renames', '--no-abbrev', '-m', '--root', '--format=', ...tips, '--not', ...known)).split('\0')
  const files = words.flatMap((word, i) => {
    const [, mode, blob, how] = /:\d+ (\d+) [a-f0-9]+ ([a-f0-9]+) ([A-Z])\d*$/.exec(word) ?? []
    return blob === undefined || how === 'D' || mode === '160000' ? [] : [{ blob, path: words[i + 1]! }]
  })
  return [...new Map(files.map(file => [`${file.blob} ${file.path}`, file])).values()]
}

/** What must not go out, each with its place. */
export const faultsOf = async (root: string, files: ReadonlyArray<Outgoing>): Promise<ReadonlyArray<string>> => {
  const contents = await blobsOf(root, files.map(({ blob }) => blob))
  return files.flatMap(({ path }, i) => [
    ...(isPrivate(path) ? [`${path}: a private file`] : []),
    ...(contents[i]!.includes(0) ? [] : keysIn(contents[i]!.toString('utf8')).map(({ line, sort }) => `${path}:${line}: looks like ${sort}`)),
  ])
}

/** The words of the private list, by the program that knows them. Its answer names files and lines, and no word. */
const wordsIn = async (files: ReadonlyArray<Outgoing>): Promise<string | undefined> => {
  const folder = await mkdtemp(join(tmpdir(), 'before-push-'))
  try {
    const contents = await blobsOf(repository, files.map(({ blob }) => blob))
    for (const [i, { blob, path }] of files.entries()) {
      const file = join(folder, blob.slice(0, 10), path)
      await mkdir(dirname(file), { recursive: true }); await Bun.write(file, contents[i]!)
    }
    const child = Bun.spawn([process.execPath, '--no-env-file', join(repository, 'apps/synergon/tools/banned.ts'), folder], { cwd: repository, stdout: 'pipe', stderr: 'pipe' })
    const [out, error, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited])
    return code === 0 ? undefined : `${out}${error}`.trim()
  } finally { await rm(folder, { recursive: true, force: true }) }
}

if (import.meta.main) {
  // Git says on the first input, a line for each branch: its name here, its commit here, its name there, its commit there.
  const remote = process.argv[2] ?? 'origin', none = /^0+$/
  const lines = (await Bun.stdin.text()).split('\n').map(line => line.trim().split(' ')).filter(line => line.length === 4)
  const there = [...new Set(lines.map(line => line[3]!).filter(commit => !none.test(commit)))]
  const have = (await Promise.all(there.map(async commit => await git(repository, 'cat-file', '-e', `${commit}^{commit}`).then(() => [commit], () => [])))).flat()
  const files = await outgoing(repository, lines.map(line => line[1]!).filter(commit => !none.test(commit)), [`--remotes=${remote}`, ...have])
  const faults = await faultsOf(repository, files), words = files.length === 0 ? undefined : await wordsIn(files)
  if (faults.length > 0 || words !== undefined) {
    console.error(`Nothing was pushed. What goes out stays public.\n${[...faults, ...(words === undefined ? [] : [words])].map(one => `  ${one}`).join('\n')}`)
    process.exit(1)
  }
  console.log(`Looked at ${files.length} files before the push: nothing private.`)
}
