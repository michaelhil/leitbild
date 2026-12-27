import { expect, test } from 'bun:test'
import { compile } from './compile.ts'
import { createSolverPool } from './pool.ts'
import { trainAInputs } from './fixtures/train-a-case.ts'

// The kernel kills a solver child, as it does when Planning's memory runs out: that solve ends, said as such, and
// the slot is free for the next. Planning itself runs on (its unit has OOMPolicy=continue).
// Left out on Windows: it finds the child with `ps` and kills it with a signal.
test.skipIf(process.platform === 'win32')('a solver child the kernel kills ends only its solve and frees the slot', async () => {
  const compiled = compile(trainAInputs({ read: true }), { methods: [{ choice: 'SWA-method', option: 'swap' }], buy: 'allowed' })
  if (!compiled.ok) throw new Error('compiles')
  const entry = Bun.fileURLToPath(new URL('./fixtures/child-silent.ts', import.meta.url))
  const pool = createSolverPool({ childEntry: entry })
  try {
    const at = performance.now()
    const pending = pool.solve(compiled.problem, { budget: { evals: 100, cpuMs: 2_000, wallMs: 30_000, memoryMb: 80 }, seed: 1, signal: new AbortController().signal })
    let pid: number | undefined
    for (let i = 0; i < 200 && pid === undefined; i++) {
      // This process's own child, whatever stage of its start it is in: the pid stays the same through each exec.
      const row = Bun.spawnSync(['/bin/ps', '-axwwo', 'pid=,ppid=,command=']).stdout.toString().split('\n')
        .map(line => line.trim().split(/\s+/u)).find(([, ppid, ...command]) => Number(ppid) === process.pid && command.join(' ').includes(entry))
      if (row) pid = Number(row[0]); else await Bun.sleep(20)
    }
    expect(pid).toBeDefined()
    process.kill(pid!, 'SIGKILL')
    const result = await pending
    expect([result.stoppedBy, result.candidates.length]).toEqual(['ended', 0])
    expect(performance.now() - at).toBeLessThan(10_000)
    expect(pool.active()).toBe(0)
  } finally { await pool.shutdown() }
}, 60_000)
