// The ground of the map: the real map where the server of this page has its files, and a plain one where it has not. The page says which.
export type MapGround = { readonly style: string
  /** Why it is plain: words for whoever looks. Left out: it is the real map. */
  readonly plain?: string
  /** It is plain and dark: names on it are light. The real map is light also on a dark page. */
  readonly isDark?: true }

const plainIn = (colour: string): string => `data:application/json,${encodeURIComponent(JSON.stringify({ version: 8, sources: {}, layers: [{ id: 'ground', type: 'background', paint: { 'background-color': colour } }] }))}`
/** `address`: where the style of the real map is read. `isDark`: the page is dark now. */
export const groundAt = async (address: string, ask: (address: string) => Promise<Response> = fetch, isDark = false): Promise<MapGround> => {
  const back = await ask(address).catch(() => undefined)
  if (back?.ok === true) {
    const style = await back.json().catch(() => undefined) as { readonly layers?: unknown } | undefined
    if (Array.isArray(style?.layers)) return { style: address }
  }
  return { style: plainIn(isDark ? '#1c2b3a' : '#cfdfe8'), ...(isDark ? { isDark } : {}), plain: 'This is a plain map: this server has no land and water. Only what has a place of its own is marked on it; all else is in the column.' }
}
