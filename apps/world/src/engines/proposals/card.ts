// A card, as the variable `cards` holds it: the engine writes it, and the panel shows it.

import type { Data, Named } from '@leitbild/scenario'

export type Card = {
  /** Its name, and no count. */
  readonly number: number; readonly title: string; readonly component: string; readonly action: string; readonly with: Named<Data>; readonly why: string; readonly watch?: string
  readonly 'put at': number; readonly 'lapses at': number
  readonly is: 'waits' | 'under way' | 'done' | 'refused' | 'declined' | 'lapsed'; readonly 'ended at'?: number; readonly answer?: string
}
/** How many of those that are over stay. */
export const STAY = 10
