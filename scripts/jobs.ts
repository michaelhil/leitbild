// Runs many commands side by side, the longest first, and stops at the first failure. What a command says is kept in a file until it
// ends: a server a test leaves behind cannot hold the run open, and a passing run stays short to read.
import { closeSync, openSync } from 'node:fs'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export interface Job {
  readonly name: string
  readonly cwd: string
  readonly command: ReadonlyArray<string>
  /** About how long it takes; only the order follows from it. */
  readonly seconds: number
  /** A test file: it has to say how many tests ran, and at least one has to be there. */
  readonly tests: boolean
}

export interface Done {
  readonly name: string
  readonly ok: boolean
  readonly seconds: number
  readonly pass: number
  readonly fail: number
  readonly skip: number
  /** What it said about each failed test, and the end; kept for a failure only. */
  readonly said?: string
}

export interface Ran { readonly done: ReadonlyArray<Done>; readonly notRun: ReadonlyArray<string>; readonly stoppedBy: number | null }

/** Nothing here takes a tenth of this: it ends a command that hangs, and is no speed limit. */
const LIMIT_MS = 15 * 60_000
const GRACE_MS = 5_000
const KEPT_LINES = 150
const LINES_BEFORE_A_FAILURE = 40

/** The end of a text, and what stands before each line in which Bun names a failed test: later tests may have said much since. */
const worthKeeping = (text: string): string => {
  const lines = text.trimEnd().split('\n'), named = lines.flatMap((line, at) => line.startsWith('(fail) ') ? [at] : []).slice(0, 10)
  return lines.filter((_, at) => at >= lines.length - KEPT_LINES || named.some(end => at <= end && at > end - LINES_BEFORE_A_FAILURE)).join('\n')
}

/** From the summary Bun ends with; a test may print such a line of its own before it. */
const counted = (text: string, what: string): number => Number([...text.matchAll(new RegExp(`^\\s*(\\d+) ${what}$`, 'gm'))].at(-1)?.[1] ?? 0)

const WINDOWS = process.platform === 'win32'
/** Windows removes no file that a process a job left behind still writes to: it stays in the temporary folder. */
const clear = async (path: string): Promise<void> => { await rm(path, { recursive: true, force: true }).catch(error => { if (!WINDOWS) throw error }) }

export const runJobs = async (jobs: ReadonlyArray<Job>, options: {
  readonly workers: number
  /** Run every job even after a failure, to see all failures in one run. */
  readonly runOn?: boolean
  /** Name every job with its time as it ends: for GitHub, where a run that is cut at its limit has to show how far it came. */
  readonly each?: boolean
  readonly say?: (line: string) => void
}): Promise<Ran> => {
  const { workers, runOn = false, each = false, say = console.log } = options
  const waiting = [...jobs].sort((a, b) => b.seconds - a.seconds)
  const done: Done[] = [], running = new Set<ReturnType<typeof Bun.spawn>>(), began = performance.now()
  const logs = await mkdtemp(join(tmpdir(), 'leitbild-jobs-'))
  let stopped = false, stoppedBy: number | null = null, made = 0, told = began

  // Every job leads a process group of its own: what it started ends with it. Windows has neither groups nor signals: there taskkill ends a
  // running job with all it started, and what a job leaves behind when it ends by itself stays.
  const signal = (child: ReturnType<typeof Bun.spawn>, name: NodeJS.Signals): void => {
    if (WINDOWS) { if (child.exitCode === null) Bun.spawnSync(['taskkill', '/PID', String(child.pid), '/T', '/F'], { stdout: 'ignore', stderr: 'ignore' }); return }
    try { process.kill(-child.pid, name) } catch { /* all gone */ }
  }
  const end = (child: ReturnType<typeof Bun.spawn>): void => {
    signal(child, 'SIGTERM')
    setTimeout(() => { if (running.has(child)) signal(child, 'SIGKILL') }, GRACE_MS).unref()
  }
  const stop = (): void => { stopped = true; for (const child of running) end(child) }
  // Also when the terminal is closed (SIGHUP): the jobs are no longer in its group.
  const calls = ([['SIGHUP', 129], ['SIGINT', 130], ['SIGTERM', 143]] as const).map(([name, code]) => [name, (): void => { stoppedBy ??= code; stop() }] as const)

  const run = async (job: Job): Promise<void> => {
    const at = performance.now(), log = join(logs, String(made++)), out = openSync(log, 'w')
    // A temporary folder of its own, gone with the job: what a test leaves there does not stay on the machine.
    const temp = `${log}t`
    await mkdir(temp)
    let hung = false
    const child = Bun.spawn([...job.command], { cwd: job.cwd, env: { ...process.env, TMPDIR: temp, TEMP: temp, TMP: temp }, stdin: 'ignore', stdout: out, stderr: out, detached: !WINDOWS, windowsHide: true })
    running.add(child)
    const limit = setTimeout(() => { hung = true; end(child) }, LIMIT_MS)
    const code = await child.exited
    signal(child, 'SIGKILL')
    running.delete(child); clearTimeout(limit); closeSync(out)
    // Ended because another job failed or the run was called off: that says nothing of this one.
    if (stopped && code !== 0 && !hung) { waiting.push(job); return }
    const text = await Bun.file(log).text()
    const [pass, fail, skip] = [counted(text, 'pass'), counted(text, 'fail'), counted(text, 'skip')]
    const none = job.tests && pass + fail + skip + counted(text, 'todo') === 0
    const ok = code === 0 && !hung && fail === 0 && !none, seconds = Math.round((performance.now() - at) / 100) / 10
    const why = hung ? `stopped: no end after ${LIMIT_MS / 60_000} minutes` : none ? 'it ran no test' : `exit code ${code}`
    const said = ok ? undefined : `${worthKeeping(text)}\n(${why})`
    done.push({ name: job.name, ok, seconds, pass, fail, skip, ...(said === undefined ? {} : { said }) })
    await Promise.all([clear(log), clear(temp)])
    if (!ok) {
      say(`\nFAILED ${job.name} (${seconds} s)\n${said}\n`)
      if (!runOn) stop()
      return
    }
    if (each) say(`${seconds.toFixed(1).padStart(7)} s  ${job.name}`)
    if (performance.now() - told > 60_000) {
      told = performance.now()
      say(`${done.length} of ${jobs.length} done after ${Math.round((told - began) / 1000)} s`)
    }
  }
  const worker = async (): Promise<void> => { while (!stopped && waiting.length > 0) await run(waiting.shift()!) }

  for (const [name, call] of calls) process.on(name, call)
  try {
    await Promise.all(Array.from({ length: Math.max(1, Math.min(workers, jobs.length)) }, worker))
  } finally {
    stop()
    for (const [name, call] of calls) process.off(name, call)
    await clear(logs)
  }
  return { done, notRun: waiting.map(job => job.name), stoppedBy }
}
