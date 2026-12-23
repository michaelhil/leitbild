import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** Python 3 for the tests that compare with it. On Windows `python3` is the Microsoft Store's placeholder, so the installed one is looked up. */
export const python3 = ((): string => {
  const home = join(process.env.LOCALAPPDATA ?? '', 'Programs/Python')
  if (process.platform !== 'win32' || !existsSync(home)) return 'python3'
  return readdirSync(home).filter(name => /^Python3\d+$/.test(name)).sort().reverse().map(name => join(home, name, 'python.exe')).find(existsSync) ?? 'python3'
})()
