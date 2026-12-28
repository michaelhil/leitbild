// The files of the map, for the page of a scenario: the style, the tiles and the letters, from the folder in which they lie. The server of
// the sessions has them, and this file alone is a small server of them for one machine.
// They are asked at an address of their own, so that they never stand in the way of the older pages, whose map is under /map/.
// Where the folder has no map that can be read, there is no style, and the page draws a plain ground and says so.
//
//   bun apps/world/src/views/map-files.ts --port 4585 --maps <folder>
//   bun apps/leitbild/src/letting-in/local-host.ts … --map http://127.0.0.1:4585

import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { type MapArtifactConfig, currentPmtilesPath, currentVectorTileResponse, mapGlyphResponse, mapStyleResponse } from '../map/artifacts.ts'
import { readVectorTileArchiveSummary } from '../map/vector-tile-archive.ts'

/** Where they lie for whoever asks. No view is named so. */
export const MAP = '/views/map/'
/** Where the code that reads them has them. */
const READ_AT = '/map/'

const none = (why: string): Response => new Response(why, { status: 404 })
export const mapFilesIn = (folder: string) => {
  const files: MapArtifactConfig = { rootDir: resolve(folder) }
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url)
    if (!url.pathname.startsWith(MAP)) return none('There is nothing here.')
    url.pathname = READ_AT + url.pathname.slice(MAP.length)
    if (url.pathname === `${READ_AT}style.json`) {
      try { await readVectorTileArchiveSummary(currentPmtilesPath(files)) } catch (failure) { return none(`There is no map: ${failure instanceof Error ? failure.message : String(failure)}`) }
      const style = await mapStyleResponse(url.searchParams.get('theme'), files)
      // The style says where the tiles and the letters lie.
      return new Response((await style.text()).replaceAll(`"${READ_AT}`, `"${MAP}`), { status: style.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-cache' } })
    }
    return await currentVectorTileResponse(request, url, files) ?? await mapGlyphResponse(url, files) ?? none('There is nothing here.')
  }
}

if (import.meta.main) {
  const { values: said } = parseArgs({ options: { port: { type: 'string' }, maps: { type: 'string' } } }), port = Number(said.port)
  if (!Number.isInteger(port) || said.maps === undefined) throw new Error('say --port <n> and --maps <folder>')
  const server = Bun.serve({ hostname: '127.0.0.1', port, fetch: mapFilesIn(said.maps) }), style = await server.fetch(new Request(`http://127.0.0.1:${server.port}${MAP}style.json`))
  console.log(`the files of the map at http://127.0.0.1:${server.port}${MAP}${style.ok ? '' : `. ${await style.text()}`}`)
}
