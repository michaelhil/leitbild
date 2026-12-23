import { expect, test } from 'bun:test'
import { mkdtemp, mkdir, open, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeAtomic } from '../src/core/storage/atomic-write.ts'
import { promoteVectorTiles } from '../scripts/maps/promote-vector-tiles.ts'

test('failed atomic publication cleans only its own temporary file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'atomic-publication-'))
  try {
    await mkdir(join(dir, 'target'))
    await expect(writeAtomic(join(dir, 'target'), 'cannot replace a directory')).rejects.toThrow()
    expect(await readdir(dir)).toEqual(['target'])
    await writeAtomic(join(dir, 'state.json'), '{"saved":true}')
    expect(await readFile(join(dir, 'state.json'), 'utf8')).toBe('{"saved":true}')
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('a file is replaced while another reader has it open', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'atomic-publication-')), path = join(dir, 'state.json')
  try {
    await writeAtomic(path, 'first')
    const reader = await open(path)
    const saved = writeAtomic(path, 'second').then(() => null, (error: unknown) => error)
    await Bun.sleep(100)
    await reader.close()
    expect(await saved).toBeNull()
    expect(await readFile(path, 'utf8')).toBe('second')
    expect(await readdir(dir)).toEqual(['state.json'])
  } finally { await rm(dir, { recursive: true, force: true }) }
})

// Not on Windows: a release is a symbolic link that is replaced in one step.
test.skipIf(process.platform === 'win32')('map promotion replaces only a symlink and preserves the current release after validation failure', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'map-publication-'))
  try {
    for (const id of ['one', 'two']) {
      const release = join(dir, 'releases', id)
      await mkdir(release, { recursive: true })
      for (const name of ['norway.pmtiles', 'capabilities.json', 'style.json']) await writeFile(join(release, name), id)
    }
    await promoteVectorTiles(dir, join(dir, 'releases', 'one'))
    await promoteVectorTiles(dir, join(dir, 'releases', 'two'))
    expect(await realpath(join(dir, 'current'))).toBe(await realpath(join(dir, 'releases', 'two')))
    await expect(promoteVectorTiles(dir, join(dir, 'releases', 'missing'))).rejects.toThrow()
    expect(await readFile(join(dir, 'current', 'style.json'), 'utf8')).toBe('two')
    await rm(join(dir, 'current'))
    await mkdir(join(dir, 'current'))
    await expect(promoteVectorTiles(dir, join(dir, 'releases', 'one'))).rejects.toThrow('refusing to replace data')
    expect((await readdir(dir)).some(name => name.endsWith('.next'))).toBe(false)
  } finally { await rm(dir, { recursive: true, force: true }) }
})
