// This browser forgets who the person is, on a computer that others use too. The server takes back the cookie that says it, and all that the pages of this site
// keep in the browser goes: the older pages remember there which scenes were opened, and as whom.

type Kept = { clear(): void }
export type Forgets = {
  /** Where the server takes the cookie back. */
  readonly out: string
  readonly ask: (address: string, how: RequestInit) => Promise<{ readonly ok: boolean }>
  /** What the browser keeps for this site: to ask for it can fail where it may keep nothing. */
  readonly kept: readonly (() => Kept)[]
}
/** Whether it is forgotten. What is kept goes last: if the server does not answer, everything is as it was. */
export const forgetsMe = async ({ out, ask, kept }: Forgets): Promise<boolean> => {
  const back = await ask(out, { method: 'POST' }).catch(() => undefined)
  if (back?.ok !== true) return false
  for (const each of kept) try { each().clear() } catch { /* It may keep nothing, so nothing is there. */ }
  return true
}
