// What was said on a net, read from its lines: the net writes them of its own variables, beside the lines of what was requested of it.
import type { Line } from '@leitbild/scenario'

export type Said = { readonly n: number; readonly time: number; readonly by: string; readonly words: string }
/** In the order it was said on this net. A line of a request is none of it: it says the words a second time, or that they were refused. */
export const spoken = (lines: readonly Line[], net: string): readonly Said[] => lines.flatMap(({ n, time, component, action, variables }) =>
  (component === net && action === undefined && typeof variables?.words === 'string' ? [{ n, time, by: String(variables.by ?? ''), words: variables.words }] : [])).sort((a, b) => a.n - b.n)
