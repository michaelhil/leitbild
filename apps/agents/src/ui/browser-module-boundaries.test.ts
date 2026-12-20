import { describe, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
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
    await rm(out, { recursive: true, force: true })
    expect(stderr).toBe('')
    expect(exitCode).toBe(0)
  })
})
