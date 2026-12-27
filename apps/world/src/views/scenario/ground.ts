// The ground of the map: the real map where the server of this page has its files, and a plain one where it has not. The page says which.
export type MapGround = { readonly style: string
  /** Why it is plain: words for whoever looks. Left out: it is the real map. */
  readonly plain?: string }

const PLAIN = `data:application/json,${encodeURIComponent(JSON.stringify({ version: 8, sources: {}, layers: [{ id: 'ground', type: 'background', paint: { 'background-color': '#cfdfe8' } }] }))}`
/** `address`: where the style of the real map is read. */
export const groundAt = async (address: string, ask: (address: string) => Promise<Response> = fetch): Promise<MapGround> => {
  const back = await ask(address).catch(() => undefined)
  if (back?.ok === true) {
    const style = await back.json().catch(() => undefined) as { readonly layers?: unknown } | undefined
    if (Array.isArray(style?.layers)) return { style: address }
  }
  return { style: PLAIN, plain: 'The ground is plain: this server has no map of land and water. What stands on it is at its right place.' }
}
