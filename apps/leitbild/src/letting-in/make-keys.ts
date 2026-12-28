// Makes the pair of keys, once for a site, and writes each where the program that needs it reads it. No key is ever shown.
//
//   make-keys.ts            on the server, as root: into /etc/leitbild/host.env, read by the Host alone, and /etc/leitbild/sessions.env,
//                           read by the server of the sessions; both 0600
//   make-keys.ts <folder>   on one's own machine: the same two files in that folder, for `bun --env-file=<folder>/host.env …`
//
// Where one of the two files is there already nothing is made or changed: a new pair would give everybody another name.

import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export const makeKeys = async (): Promise<{ readonly signing: string; readonly checking: string }> => {
  const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair
  const { d, x } = await crypto.subtle.exportKey('jwk', pair.privateKey)
  return { signing: `${d}.${x}`, checking: x! }
}

/** Writes both files or none, and gives their paths. */
export const writeKeys = async (folder: string): Promise<readonly string[]> => {
  const { signing, checking } = await makeKeys(), written: string[] = []
  try {
    for (const [name, line] of [['host.env', `LETTING_IN_SIGNING_KEY=${signing}\n`], ['sessions.env', `LETTING_IN_CHECKING_KEY=${checking}\n`]] as const) {
      const path = join(folder, name)
      // "wx": only a file that is not there yet; whoever is second finds it there.
      await writeFile(path, line, { flag: 'wx', mode: 0o600 })
      written.push(path)
    }
  } catch (failure) {
    for (const path of written) await rm(path)
    const { code, path } = failure as NodeJS.ErrnoException
    throw new Error(code === 'EEXIST' ? `${path} is there already: nothing was made or changed` : `No keys were written: ${code ?? 'unknown'} at ${path ?? folder}`)
  }
  return written
}

if (import.meta.main) {
  const folder = process.argv[2]
  try {
    if (folder === undefined && process.getuid?.() !== 0) throw new Error('On the server this is run as root; anywhere else, name a folder')
    console.log(`written\n${(await writeKeys(folder ?? '/etc/leitbild')).join('\n')}`)
  } catch (failure) { console.error((failure as Error).message); process.exit(1) }
}
