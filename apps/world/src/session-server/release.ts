// What is written beside each line of a session: the real time, and the release of this server. No engine and no rule reads it.
import type { Given } from '@leitbild/scenario'

/** The name of the release a server runs from stands in the file that its deployment wrote. On a development machine there is none, and then the release
 *  is not known. `now`: milliseconds since 1970. */
export const stampsOf = async (deployment: string, tell: (words: string) => void, now: () => number = Date.now): Promise<NonNullable<Given['stamps']>> => {
  const file = Bun.file(deployment), stamps = { now: () => `${new Date(now()).toISOString().slice(0, 19)}Z` }
  if (!await file.exists()) return stamps
  let release: unknown
  try { release = (await file.json() as { readonly releaseId?: unknown }).releaseId } catch (failure) { tell(`${deployment} could not be read: ${String(failure)}`) }
  if (typeof release === 'string' && release !== '') return { ...stamps, release }
  tell(`${deployment} names no release: no line of a session will say under which it was written`)
  return stamps
}
