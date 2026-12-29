// Opening a procedure that a shelf offers: for the panel of a procedure that goes on in another, and for a panel that names the one
// that fits. What is opened stands there for everybody who sees the shelf; whether it is begun, whoever opened it decides.
import type { Held } from '@leitbild/view'
import type { Reach } from '../../views/panel.ts'

/** The name a shelf holds a definition by: the last part of its own. */
export const nameOn = (shelf: string, of: string): string => `${shelf}/${of.slice(of.lastIndexOf('/') + 1)}`
/** Takes it into the shelf where it is not open there yet, and tells the name it has there. Undefined: it was refused, and the page says why. */
export const openOn = async (shelf: string, of: string, all: ReadonlyMap<string, Held>, request: Reach['request']): Promise<string | undefined> => {
  const there = nameOn(shelf, of)
  if (all.has(there)) return there
  return (await request(shelf, 'take in', { name: there.slice(shelf.length + 1), of })).done ? there : undefined
}
