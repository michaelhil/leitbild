// What this server needs of the package and the package does not name yet. When it does, this file goes and `rest` is called plainly.

import type { Session } from '@leitbild/scenario'

/** Lets a session rest now: before the server stops, and where it ran on for too long with nobody in it. False: the package cannot yet. */
export const restNow = async (session: Session): Promise<boolean> => {
  const rest = (session as Session & { rest?(): Promise<void> }).rest
  if (rest === undefined) return false
  await rest.call(session)
  return true
}
