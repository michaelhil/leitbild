// The files of the map, for the page of a scenario on one machine: the style, the tiles and the letters, from the folder in which they lie.
// Where the folder has no map that can be read, there is no style, and the page draws a plain ground and says so.
//
//   bun apps/world/src/views/map-files.ts --port 4585 --maps <folder>
//   bun apps/leitbild/src/letting-in/local-host.ts … --map http://127.0.0.1:4585

import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { type MapArtifactConfig, currentPmtilesPath, currentVectorTileResponse, mapGlyphResponse, mapStyleResponse } from '../map/artifacts.ts'
import { readVectorTileArchiveSummary } from '../map/vector-tile-archive.ts'

const none = (why: string): Response => new Response(why, { status: 404 })
export const mapFilesIn = (folder: string) => {
  const files: MapArtifactConfig = { rootDir: resolve(folder) }
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url)
    if (url.pathname === '/map/style.json') {
      try { await readVectorTileArchiveSummary(currentPmtilesPath(files)) } catch (failure) { return none(`There is no map: ${failure instanceof Error ? failure.message : String(failure)}`) }
      return mapStyleResponse(url.searchParams.get('theme'), files)
    }
    return await currentVectorTileResponse(request, url, files) ?? await mapGlyphResponse(url, files) ?? none('There is nothing here.')
  }
}

if (import.meta.main) {
  const { values: said } = parseArgs({ options: { port: { type: 'string' }, maps: { type: 'string' } } }), port = Number(said.port)
  if (!Number.isInteger(port) || said.maps === undefined) throw new Error('say --port <n> and --maps <folder>')
  const server = Bun.serve({ hostname: '127.0.0.1', port, fetch: mapFilesIn(said.maps) }), style = await server.fetch(new Request(`http://127.0.0.1:${server.port}/map/style.json`))
  console.log(`the files of the map at http://127.0.0.1:${server.port}/map/${style.ok ? '' : `. ${await style.text()}`}`)
}
