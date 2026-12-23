import { randomUUID } from 'node:crypto'
import { rename, rm, writeFile } from 'node:fs/promises'

/** How long Windows may refuse to replace a file before that is an error, ms. */
const replaceWithinMs = 2_000
/** Windows refuses to replace a file while another process has it open for reading, which lasts milliseconds; elsewhere the first try decides. */
const replace = async (from: string, to: string): Promise<void> => {
  for (const startedMs = performance.now(); ;) {
    try { return await rename(from, to) }
    catch (error) {
      if (process.platform !== 'win32' || (error as NodeJS.ErrnoException).code !== 'EPERM' || performance.now() - startedMs > replaceWithinMs) throw error
      await Bun.sleep(5)
    }
  }
}

/** Caller owns directory creation and write ordering. Failed writes leave no temp file. */
export const writeAtomic = async (path: string, contents: string): Promise<void> => {
  const temporaryPath = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temporaryPath, contents, 'utf8')
    await replace(temporaryPath, path)
  } finally {
    await rm(temporaryPath, { force: true })
  }
}
