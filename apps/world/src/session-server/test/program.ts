// The program itself, started as a service manager starts it, and stopped as one stops it. On Windows no signal reaches a program that has
// no console of its own, so there it gets a hidden one, and a real Ctrl+C on that.
import { mkdir } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'
import type { Answer, Data, Named, Proven } from '@leitbild/scenario'
import { MESSAGES } from '../server.ts'
import { checkingText, proofOf } from './room.ts'

const MAIN = join(import.meta.dir, '../main.ts'), WINDOWS = process.platform === 'win32'
export const freePort = (): Promise<number> => new Promise((found, failed) => {
  const server = createServer()
  server.once('error', failed).listen(0, '127.0.0.1', () => { const { port } = server.address() as { port: number }; server.close(() => found(port)) })
})
/** Starts what `args` say on a console of its own, says its id, and ends with what it ended with. Ctrl+C is let through first: a program
 *  started where that is ignored ignores it too. */
const ON_A_CONSOLE = `
Add-Type -Name Own -Namespace Console -MemberDefinition '[DllImport("kernel32.dll")] public static extern bool SetConsoleCtrlHandler(System.IntPtr handler, bool add);'
[void][Console.Own]::SetConsoleCtrlHandler([System.IntPtr]::Zero, $false)
$p = Start-Process -FilePath $env:PROGRAM -ArgumentList $env:SAYS -WindowStyle Hidden -PassThru -RedirectStandardOutput $env:SAID -RedirectStandardError "$env:SAID.wrong"
$h = $p.Handle
[Console]::Out.WriteLine($p.Id)
$p.WaitForExit()
exit $p.ExitCode`
const CTRL_C = `
Add-Type -Name Of -Namespace Console -MemberDefinition '[DllImport("kernel32.dll")] public static extern bool FreeConsole(); [DllImport("kernel32.dll")] public static extern bool AttachConsole(uint id); [DllImport("kernel32.dll")] public static extern bool SetConsoleCtrlHandler(System.IntPtr handler, bool add); [DllImport("kernel32.dll")] public static extern bool GenerateConsoleCtrlEvent(uint what, uint group);'
[void][Console.Of]::FreeConsole()
if (-not [Console.Of]::AttachConsole([uint32]$env:PROGRAM_ID)) { exit 1 }
[void][Console.Of]::SetConsoleCtrlHandler([System.IntPtr]::Zero, $true)
if (-not [Console.Of]::GenerateConsoleCtrlEvent(0, 0)) { exit 2 }`
const powershell = (script: string, env: Named<string>) => Bun.spawn(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', script],
  { env: { ...process.env, ...env }, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' })

export const program = async (folder: string, port: number) => {
  await mkdir(folder, { recursive: true })
  const args = [MAIN, '--data', join(folder, 'data'), '--port', String(port)], said = join(folder, `said-${Date.now()}`), env = { LETTING_IN_CHECKING_KEY: await checkingText }
  const runs = WINDOWS ? powershell(ON_A_CONSOLE, { ...env, PROGRAM: process.execPath, SAYS: args.map(arg => `"${arg}"`).join(' '), SAID: said })
    : Bun.spawn([process.execPath, ...args], { env: { ...process.env, ...env }, stdin: 'ignore', stdout: Bun.file(said), stderr: Bun.file(`${said}.wrong`) })
  const id = WINDOWS ? Number(new TextDecoder().decode((await (runs.stdout as ReadableStream<Uint8Array>).getReader().read()).value)) : runs.pid
  const words = async (): Promise<string> => (await Promise.all([said, `${said}.wrong`].map(file => Bun.file(file).text().catch(() => '')))).join('')
  while (!(await words()).includes('sessions at')) {
    if (runs.exitCode !== null) throw new Error(`the program ended before it was ready: ${await words()}`)
    await Bun.sleep(20)
  }
  return {
    id, words,
    send: async (agent: Proven, message: Named<Data>): Promise<Answer> => await (await fetch(`http://127.0.0.1:${port}${MESSAGES}`,
      { method: 'POST', headers: { authorization: await proofOf(agent), 'content-type': 'application/json' }, body: JSON.stringify(message) })).json() as Answer,
    /** What a service manager sends to stop it. Gives what the program ended with. */
    stop: async (): Promise<number> => {
      if (!WINDOWS) runs.kill('SIGTERM')
      else if (await powershell(CTRL_C, { PROGRAM_ID: String(id) }).exited !== 0) throw new Error('Ctrl+C did not reach the program')
      return runs.exited
    },
    /** Ended hard: it learns nothing of it. */
    kill: async (): Promise<void> => { if (runs.exitCode === null) process.kill(id, 'SIGKILL'); await runs.exited },
  }
}
