// What waits for an answer of a person, as a step that an AI proposes. A visual `panel` says it under `shows` as `asks`: the variable whose `list` holds
// each such thing with `is`, which is `waits` while nobody has answered, and with `lapses at`, the time until when. Its `action` is the answer. Pure.
import type { Visual } from '@leitbild/scenario'
import type { Reach } from '../panel.ts'
import { followed } from '../visuals.ts'
import type { Panel } from './shown.ts'

export const isAsking = (visual: Visual): boolean => (visual.shows as { readonly asks?: unknown } | undefined)?.asks !== undefined
type Asked = { readonly is?: unknown; readonly 'lapses at'?: unknown }
/** How many things wait for an answer that this agent may give. Whoever may only look is not called. */
export const asksOf = (panels: readonly Panel[], may: Reach['may'], time: number): number => panels.reduce((sum, { held, visual }) => {
  if (!isAsking(visual) || typeof visual.action !== 'string' || !may(held.name, visual.action)) return sum
  const { list = [] } = (followed(visual, held).asks ?? {}) as { readonly list?: readonly Asked[] }
  return sum + list.filter(({ is, 'lapses at': until }) => is === 'waits' && (typeof until !== 'number' || time < until)).length
}, 0)
export const asksInWords = (count: number): string => (count === 1 ? 'A proposal waits for your answer' : `${count} proposals wait for your answer`)
