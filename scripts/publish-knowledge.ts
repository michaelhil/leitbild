import { mkdir, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { publishPlatformKnowledge } from './publish-platform-knowledge.ts'

const root = process.argv[2]
if (!root) throw new Error('Usage: bun run knowledge:publish /path/to/knowledge-repository')
const { open, closed, leadIn } = await publishPlatformKnowledge(resolve(root), resolve(import.meta.dir, '..'))
const target = resolve(import.meta.dir, '../knowledge/snapshot.json'), apart = join(dirname(target), 'closed')
await mkdir(dirname(target), { recursive: true })
await Bun.write(target, JSON.stringify(open))
console.log(`Published ${open.documents.length} knowledge documents at ${open.revision}`)
// The other groups lie beside it, a file for each. No program serves them and no release takes them along.
await rm(apart, { recursive: true, force: true })
for (const [group, snapshot] of closed) {
  await mkdir(apart, { recursive: true })
  await Bun.write(join(apart, `${group}.json`), JSON.stringify(snapshot))
  console.log(`Not published, in the group ${group}: ${snapshot.documents.length} documents`)
}
if (closed.size === 0) console.log('Every page is open to everybody')
if (leadIn.length > 0) console.log(`Open pages that lead to closed ones:\n  ${leadIn.map(({ from, to }) => `${from} to ${to}`).join('\n  ')}`)
