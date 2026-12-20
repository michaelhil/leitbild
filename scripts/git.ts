export const git = async (cwd: string, ...args: string[]): Promise<string> => {
  const child = Bun.spawn(['git', ...args], { cwd, stdout: 'pipe', stderr: 'pipe' })
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited,
  ])
  if (code !== 0) throw new Error(`git ${args[0]} failed in ${cwd}: ${stderr.trim()}`)
  return stdout.trim()
}
