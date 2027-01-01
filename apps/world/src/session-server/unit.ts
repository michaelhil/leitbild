// How much memory the system lets this program have: past it the system ends the program, and every session stops with it. On a server systemd
// holds its service to that (`MemoryMax`). Infinity: nothing holds it, or nobody can say, as on a PC.

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const bytesIn = (text: string): number => { const is = Number(text.trim()); return text.trim() !== '' && Number.isFinite(is) ? is : Infinity }
/** Of this program, as it runs. */
export const memoryOfThis = async (root = '/'): Promise<number> => {
  try {
    const under = /^0::(.*)$/m.exec(await readFile(join(root, 'proc/self/cgroup'), 'utf8'))?.[1]
    return under === undefined ? Infinity : bytesIn(await readFile(join(root, 'sys/fs/cgroup', under, 'memory.max'), 'utf8'))
  } catch { return Infinity }
}
/** Of the service the sessions run in, for whoever asks from outside of it. */
export const memoryOfService = async (): Promise<number> => {
  try {
    const asked = Bun.spawn(['systemctl', 'show', 'leitbild-sessions', '--property=MemoryMax', '--value'], { stdout: 'pipe', stderr: 'ignore' })
    return bytesIn(await new Response(asked.stdout).text())
  } catch { return Infinity }
}
