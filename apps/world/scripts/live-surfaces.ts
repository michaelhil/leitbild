// Writes the views a screen may show of each shipped scene (src/scenes/live-surfaces.generated.json) from the demo catalogue and the
// bundled scenes: `bun run scripts/live-surfaces.ts` in apps/world, after a catalogue or scene change.
import { join } from 'node:path'
import { catalogueLiveSurfaceItems } from '../src/scenes/live-surfaces-catalogue.ts'

export const LIVE_SURFACES_GENERATED = join(import.meta.dir, '..', 'src', 'scenes', 'live-surfaces.generated.json')

if (import.meta.main) {
  const items = catalogueLiveSurfaceItems()
  await Bun.write(LIVE_SURFACES_GENERATED, `${JSON.stringify(items, null, 2)}\n`)
  console.log(`${items.length} scenes written to ${LIVE_SURFACES_GENERATED}`)
}
