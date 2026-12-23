import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const source = readFileSync(join(import.meta.dir, '..', 'src', 'index.ts'), 'utf8')

test('the page has one MapLibre worker in every browser, set before the map takes the worker pool', () => {
  expect(source).toContain('setWorkerCount(1)')
  expect(source.indexOf('useOneWorker(workerUrl)')).toBeLessThan(source.indexOf('new MapLibre('))
})

test('one observer of the container resizes the map: ours, not MapLibre’s', () => {
  expect(source).toContain('trackResize: false')
  expect(source).toContain('installContainerResize(element, map)')
})
