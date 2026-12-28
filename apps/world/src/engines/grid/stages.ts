// The stages of load shedding, as the islands of the grid tell them, one row for each stage of each island. No page in it.
import type { Data, Named } from '@leitbild/scenario'
import type { PanelGiven } from '../../views/panel.ts'
import { inMW, labelOf } from './seen.ts'

export type Stage = {
  readonly key: string; readonly island: string; readonly stage: string; readonly below: string; readonly sheds: string; readonly off: string; readonly says: string; readonly isOperated: boolean
  /** What may be done with it now: the word on its button, and what is sent. */
  readonly next: { readonly says: string; readonly action: string; readonly sent: Named<Data> } | undefined
}
type Told = { readonly island: string; readonly stage: string; readonly below: number; readonly sheds: number; readonly is: 'armed' | 'operated' | 'disarmed'; readonly off: number }
const NEXT = { armed: undefined, operated: { says: 'Serve it again', action: 'restore stage' }, disarmed: { says: 'Make it ready', action: 'rearm stage' } } as const
const SAYS = { armed: 'ready', operated: 'has acted', disarmed: 'not ready' } as const

export const stagesOf = ({ all, may }: Pick<PanelGiven, 'all' | 'may'>, grid: string): readonly Stage[] => {
  const name = `${grid}/islands`, told = (all.get(name)?.variables?.stages as { readonly list?: readonly Told[] } | null | undefined)?.list ?? []
  return told.map(({ island, stage, below, sheds, is, off }) => {
    const next = NEXT[is]
    return {
      key: `${island} ${stage}`, island: labelOf(all, `${grid}/buses/${island}`), stage: stage.replaceAll('-', ' '), below: `${below.toFixed(1)} Hz`, sheds: `${Number((sheds * 100).toFixed(1))} %`, off: inMW(off), says: SAYS[is], isOperated: is === 'operated',
      next: next !== undefined && may(name, next.action) ? { ...next, sent: { island, stage } } : undefined,
    }
  })
}
