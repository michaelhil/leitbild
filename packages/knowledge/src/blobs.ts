/** The contents of these objects of a repository, in their order, by one run of git. */
export const blobsOf = async (cwd: string, names: ReadonlyArray<string>): Promise<ReadonlyArray<Buffer>> => {
  const child = Bun.spawn(['git', '-C', cwd, 'cat-file', '--batch'], { stdin: Buffer.from(names.map(name => `${name}\n`).join('')), stdout: 'pipe', stderr: 'pipe' })
  const [out, error, code] = await Promise.all([new Response(child.stdout).arrayBuffer(), new Response(child.stderr).text(), child.exited])
  if (code !== 0) throw new Error(`git cat-file failed in ${cwd}: ${error.trim()}`)
  // Git answers in the order asked, each with a line "<name> blob <size>", that many bytes and one line end.
  const bytes = Buffer.from(out)
  let at = 0
  return names.map(name => {
    const head = bytes.indexOf(10, at), [told, sort, size] = bytes.toString('utf8', at, head).split(' '), end = head + 1 + Number(size)
    if (told !== name || sort !== 'blob' || !Number.isSafeInteger(end) || end >= bytes.length) throw new Error(`git did not give ${name}`)
    at = end + 1
    return bytes.subarray(head + 1, end)
  })
}
