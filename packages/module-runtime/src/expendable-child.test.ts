import { expect, test } from 'bun:test'
import { getPriority } from 'node:os'
import { expendableChild } from './expendable-child.ts'

// The highest niceness a process can have: 19 on Linux, 20 on macOS.
const lowestPriority = process.platform === 'darwin' ? 20 : 19

// What the child says about itself from inside, once the wrapper has become the command.
const report = `const fs = require('node:fs'); const oom = '/proc/self/oom_score_adj'
console.log(JSON.stringify({ pid: process.pid, niceness: require('node:os').getPriority(), oom: fs.existsSync(oom) ? Number(fs.readFileSync(oom, 'utf8')) : null }))`

// Windows has neither: there the command runs as it is.
test.skipIf(process.platform === 'win32')('a child a module starts goes first when memory runs out, yields the processor, and keeps the process id the module watches', async () => {
  const child = Bun.spawn(expendableChild([process.execPath, '-e', report]), { stdout: 'pipe', stderr: 'pipe' })
  const [text, code] = await Promise.all([new Response(child.stdout).text(), child.exited])
  expect(code).toBe(0)
  const seen = JSON.parse(text) as { pid: number; niceness: number; oom: number | null }
  expect(seen.pid).toBe(child.pid)
  expect(seen.niceness).toBe(Math.min(lowestPriority, getPriority() + 10))
  if (process.platform === 'linux') expect(seen.oom).toBe(1000)
  else expect(seen.oom).toBeNull()
})

test('the arguments reach the command unchanged, spaces and quotes included', async () => {
  const words = ['two words', `it's "quoted"`, '$HOME', '']
  const child = Bun.spawn(expendableChild([process.execPath, '-e', `console.log(JSON.stringify(process.argv.slice(-${words.length})))`, ...words]), { stdout: 'pipe' })
  expect(JSON.parse(await new Response(child.stdout).text())).toEqual(words)
  expect(await child.exited).toBe(0)
})

// Not on Windows: it has no signals.
test.skipIf(process.platform === 'win32')('a child killed from outside, as the kernel does for memory, ends alone and is seen as killed', async () => {
  const child = Bun.spawn(expendableChild([process.execPath, '-e', 'setInterval(() => {}, 1000)']), { stdout: 'ignore', stderr: 'ignore' })
  await Bun.sleep(200)
  process.kill(child.pid, 'SIGKILL')
  await child.exited
  expect(child.signalCode).toBe('SIGKILL')
})

test('a child needs a command', () => {
  expect(() => expendableChild([])).toThrow('needs a command')
})
