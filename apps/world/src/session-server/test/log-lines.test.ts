// The lines of logs on disk do what the package's own in memory do, and lie on disk where they are many.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { type Line, type LogLines, logLinesInMemory } from '@leitbild/scenario'
import { logLinesOnDisk } from '../log-lines.ts'
import { temporary } from './room.ts'

let place: Awaited<ReturnType<typeof temporary>>, told: string[]
beforeEach(async () => { place = await temporary(), told = [] })
afterEach(() => place.clean())
const files = (): number => [...new Bun.Glob('**/*.jsonl').scanSync({ cwd: place.folder })].length
const onDisk = (): LogLines => logLinesOnDisk(join(place.folder, 'lines'), words => told.push(words))

test('they are added, read, cut and dropped as in memory, however many', () => {
  const disk = onDisk(), memory = logLinesInMemory(), both = [disk, memory]
  let n = 0
  const add = (log: string, many: number, time: number): void => {
    const lines = Array.from({ length: many }, (): Line => ({ n: n += 1, time, component: '/ferry', variables: { speed: n / 7, does: 'sails: "å"\n' } }))
    for (const one of both) one.add(log, lines)
  }
  const same = (): void => {
    for (const log of ['/a', '/b', '/none']) {
      expect(JSON.stringify(disk.read(log))).toBe(JSON.stringify(memory.read(log)))
      for (const since of [0, 1, 999, 1000, 1001, 4321, n - 1, n, n + 5]) expect([...disk.read(log, since)]).toEqual([...memory.read(log, since)])
    }
    // In memory what is cut goes when it is read next.
    expect(disk.count()).toBe(memory.count())
  }
  for (let time = 0; time < 700; time += 1) { add('/a', 9, time); if (time % 3 === 0) add('/b', 4, time) }
  same()
  expect(files()).toBeGreaterThan(3)
  // As the engine of a log reads them, and as a look does.
  const all = disk.read('/a')
  expect([all.length, all.at(-1), all.find(line => line.time >= 300)?.time, all.slice(-2).length, all.filter(line => line.time < 2).length, Array.isArray(all)])
    .toEqual([6300, memory.read('/a').at(-1), 300, 2, 18, true])
  for (const one of both) one.cut('/a', 350)
  same()
  for (const one of both) one.cutTo(2500)
  same()
  add('/a', 3500, 701)
  same()
  for (const one of both) one.cut('/a', 702), one.cut('/b', 10)
  same()
  add('/a', 5, 703)
  same()
  for (const one of both) one.drop('/a')
  same()
  for (const one of both) one.drop()
  same()
  expect([files(), existsSync(join(place.folder, 'lines')), told]).toEqual([0, false, []])
})

test('files of lines that were cut are taken away', () => {
  const disk = onDisk()
  for (let n = 1; n <= 20_000; n += 1) { disk.add('/a', [{ n, time: n, component: '/ferry', variables: { speed: n } }]); disk.cut('/a', n - 5000) }
  expect(disk.count()).toBe(5001)
  expect(files()).toBeLessThanOrEqual(6)
  expect([disk.read('/a')[0]!.n, disk.read('/a').at(-1)!.n]).toEqual([15_000, 20_000])
})

test('where the disk takes nothing the lines stay in memory, and that is told once', async () => {
  await place.write('lines', 'a file, where the folder should be')
  const disk = onDisk()
  for (let n = 1; n <= 5000; n += 1) disk.add('/a', [{ n, time: n, component: '/ferry', variables: { speed: n } }])
  expect([disk.count(), disk.read('/a')[0]!.n, disk.read('/a').at(-1)!.n, told.length]).toEqual([5000, 1, 5000, 1])
})
