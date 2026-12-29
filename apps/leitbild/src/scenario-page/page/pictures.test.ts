// The pictures on the list stay small, each and all together. The list fetches one when it comes near the window.
import { expect, test } from 'bun:test'
import { statSync } from 'node:fs'

/** Bytes: one picture, and all of them together. */
const ONE = 60_000, ALL = 800_000

test('no picture is large, and all together they stay under what is written here', async () => {
  const folder = Bun.fileURLToPath(new URL('./pictures/', import.meta.url)), files = await Array.fromAsync(new Bun.Glob('*.webp').scan({ cwd: folder }))
  const sizes = files.map(name => ({ name, size: statSync(folder + name).size }))
  expect(sizes.filter(({ size }) => size > ONE)).toEqual([])
  expect(sizes.reduce((sum, { size }) => sum + size, 0)).toBeLessThan(ALL)
})
