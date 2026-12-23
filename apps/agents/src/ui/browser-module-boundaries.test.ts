import { describe, expect, test } from 'bun:test'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

describe('browser bundle boundary', () => {
  test('the complete UI graph bundles without runtime module resolution', async () => {
    const out = await mkdtemp(join(tmpdir(), 'agents-ui-'))
    const process = Bun.spawn(['bun', 'run', 'scripts/build-ui.ts', out], {
      cwd: join(import.meta.dir, '..', '..'),
      stdout: 'pipe',
      stderr: 'pipe',
    })
    const [exitCode, stderr] = await Promise.all([process.exited, new Response(process.stderr).text()])
    const scripts = await Promise.all((await readdir(out)).filter(name => name.endsWith('.js')).map(name => Bun.file(join(out, name)).text()))
    await rm(out, { recursive: true, force: true })
    expect(stderr).toBe('')
    expect(exitCode).toBe(0)
    // d3-transition adds its methods in a file loaded for that alone: a build that drops such files breaks Mermaid (build-ui.ts).
    expect(scripts.some(text => /\.prototype\.transition\s*=/.test(text))).toBe(true)
  })
})
