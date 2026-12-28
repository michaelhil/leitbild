// The laws lie twice until the design site reads them from here: in apps/synergon, where they were written and are still read by its own
// pages, and under src/laws, where the quarry's engine reads them. This test holds the two equal to the byte, file by file, so that neither
// can be changed alone. A law is changed on the design site, with its own tests, and copied here unchanged.
import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const HERE = join(import.meta.dir, '../src/laws'), THERE = join(import.meta.dir, '../../../apps/synergon')
/** Every file of the laws, by its path under both folders. */
const FILES = [
  'shared/ground.ts', 'shared/simulation.ts',
  'simulations/wheel-loading/model.ts', 'simulations/wheel-loading/yard.ts', 'simulations/wheel-loading/today.ts',
  'simulations/truck-hauling/model.ts', 'simulations/truck-hauling/body.ts', 'simulations/truck-hauling/lot.ts', 'simulations/truck-hauling/yard.ts',
  'packages/place/workplace.ts', 'packages/place/scene.ts', 'packages/place/ground.ts',
  'packages/ground/anchor.ts', 'packages/ground/frame.ts', 'packages/ground/exact.ts',
] as const
const sum = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex')
const under = (folder: string): string[] => readdirSync(folder, { recursive: true, withFileTypes: true }).filter(one => one.isFile())
  .map(one => relative(folder, join(one.parentPath, one.name)).replaceAll('\\', '/')).sort()

test('every file of the laws is the design site\'s own, to the byte', () => {
  for (const file of FILES) expect(`${file} ${sum(join(HERE, file))}`).toBe(`${file} ${sum(join(THERE, file))}`)
})

test('nothing lies among the laws that is not one of them', () => {
  expect(under(HERE)).toEqual([...FILES].sort())
})

test('a law reads only laws: no file of them imports from outside the folder, but the shared components\' types', () => {
  for (const file of FILES) {
    const names = [...readFileSync(join(HERE, file), 'utf8').matchAll(/from\s*"([^"]+)"/g)].map(found => found[1]!)
    for (const name of names) {
      if (name === '@shared/components') continue
      expect(name.startsWith('.')).toBe(true)
      expect(FILES as readonly string[]).toContain(join(file, '..', name).replaceAll('\\', '/'))
    }
  }
})
