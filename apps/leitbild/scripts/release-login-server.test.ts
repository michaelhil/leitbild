import { expect, test } from 'bun:test'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PROGRAM_FILES, programDigest, readAsk } from './release-login-server.ts'

const sum = 'a'.repeat(64), id = '20261231T090000Z-0123456789-abcdef0123'
const release = {
  releaseId: id, knowledgeRevision: 'b'.repeat(40), dependencyPackagesDigest: sum, lockChecksum: sum, archiveChecksum: sum,
  expectedActiveRelease: '20261230T190829Z-673254a3ea-97b889abe2', packages: ['packages/contracts', 'packages/module-runtime'], manifestsOnly: ['packages/integration-tests'],
}
const ask = (its: object = {}, beside: object = {}): string => JSON.stringify({ do: 'release', program: sum, release: { ...release, ...its }, ...beside })

test('it reads a look and a release as they are sent', () => {
  expect(readAsk(JSON.stringify({ do: 'look', program: sum }))).toEqual({ do: 'look', program: sum })
  expect(readAsk(ask())).toEqual({ do: 'release', program: sum, release })
})

test('nothing else is an ask, and no word carries a command of the shell', () => {
  const wrong = [
    '', 'id', 'null', '[]', '{"do":"shell"}', JSON.stringify({ do: 'look' }), JSON.stringify({ do: 'look', program: sum, then: 'id' }),
    ask({}, { then: 'id' }), ask({ install: true }), ask({ releaseId: `${id}'; id; '` }), ask({ releaseId: `../${id}` }), ask({ releaseId: `${id}\n` }),
    ask({ knowledgeRevision: '$(id)' }), ask({ archiveChecksum: 'none' }), ask({ expectedActiveRelease: null }),
    ask({ packages: ['packages/../../etc'] }), ask({ packages: ['packages/a b'] }), ask({ packages: ['/etc'] }), ask({ packages: 'packages/contracts' }), ask({ manifestsOnly: ['packages/$(id)'] }),
  ]
  for (const line of wrong) expect(() => readAsk(line), line).toThrow()
})

test('the sum tells another version, and not how lines end', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'leitbild-login-'))
  try {
    for (const file of PROGRAM_FILES) await cp(join(import.meta.dir, file), join(folder, file))
    const here = await programDigest(import.meta.dir), file = join(folder, PROGRAM_FILES[1]), text = await Bun.file(file).text()
    expect(await programDigest(folder)).toBe(here)
    await Bun.write(file, text.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n'))
    expect(await programDigest(folder)).toBe(here)
    await Bun.write(file, `${text}\n// one more`)
    expect(await programDigest(folder)).not.toBe(here)
  } finally { await rm(folder, { recursive: true, force: true }) }
})
