// Every display of a part, of both plants: when it opens, the part that its shelf names stands whole in sight.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Definition } from '@leitbild/scenario'
import type { Held } from '@leitbild/view'
import { VIGNETTE_ROW_PX } from '../../../ui/embed/vignette/grid.ts'
import { offersOf, partsOf } from '../../scenario/shown.ts'
import { drawingOf } from '../drawing-of.ts'
import { type Drawn, readingsOf } from '../readings.ts'
import { firstPart, fitting, opensAt, partIn, wordsOf } from '../zoom.ts'

const SRC = join(import.meta.dir, '../../..')
/** px, the room of a drawing on a page 1366 and 1600 wide. Measured: 455, 572 and 832 wide. Reckoned: 598, and the heights, three quarters of the page less the bar of the sizes. */
const ROOMS = [
  { where: 'beside the map, 1366', width: 455, height: 450 }, { where: 'in place of the map, 1366', width: 598, height: 450 },
  { where: 'beside the map, 1600', width: 572, height: 540 }, { where: 'in place of the map, 1600', width: 832, height: 540 },
]
const read = async (file: string): Promise<Definition> => await Bun.file(join(SRC, file)).json() as Definition

test.each([
  ['LFR-01', 'engines/lead-plant/definitions/lead-plant/displays', 49, 'core'],
  ['the old plant', 'scenarios/definitions/displays/plant', 151, 'core'],
])('of %s, each display of a part opens with that part in sight', async (_, folder, many, core) => {
  const shelf = await read(`${folder}.json`), at: Held = { name: '/unit/displays', of: `${shelf.name}#1`, contains: [] }
  const all = new Map([[at.name, at]]), definitions = new Map([[at.of!, shelf]]), hidden: string[] = [], without: string[] = []
  let drawings = 0, elsewhere = 0
  for (const { of } of offersOf(at, definitions)) {
    const last = of.slice(of.lastIndexOf('/') + 1), parts = partsOf({ name: `${at.name}/one`, of: `${of}#1`, contains: [] }, '/unit/plant', all, definitions)
    const drawn = (await read(`${folder}/${last}.json`)).properties?.drawing?.is as unknown as Drawn | undefined
    // The overview is of no part, and a display of values alone has nothing to scroll.
    if (parts.length === 0) { without.push(last); continue }
    if (drawn === undefined) continue
    drawings += 1
    const drawing = drawingOf(drawn, readingsOf(drawn, [], '/unit/plant', new Map(), 5)), size = { width: drawing.width, height: drawing.height + VIGNETTE_ROW_PX }, texts = drawing.texts.map(wordsOf)
    for (const { where, ...room } of ROOMS) {
      if (opensAt(fitting(size, room, false)) === 'fit') continue
      const part = partIn(drawing.texts, parts, room)
      if (part === undefined) { hidden.push(`${last}, ${where}: not drawn`); continue }
      // As the browser scrolls: not beyond the drawing.
      const seen = (to: { readonly x: number; readonly y: number }) => ({ x: Math.min(to.x, Math.max(0, size.width - room.width)), y: Math.min(to.y, Math.max(0, size.height - room.height)) })
      const isIn = ({ x, y }: { readonly x: number; readonly y: number }): boolean => part.x >= x && part.y >= y && part.x + part.width <= x + room.width && part.y + part.height <= y + room.height
      if (!isIn(seen(firstPart(texts, room, part)))) hidden.push(`${last}, ${where}`)
      if (!isIn(seen(firstPart(texts, room)))) elsewhere += 1
      // The reactor lies at the right end of both of these drawings.
      if (last === core) expect(firstPart(texts, room, part).x).toBeGreaterThan(200)
    }
  }
  expect(hidden).toEqual([]); expect(without).toEqual(['overview']); expect(drawings).toBe(many)
  // Without the name of the part it would be out of sight, or cut, in some of them: the rule is needed.
  expect(elsewhere).toBeGreaterThan(10)
}, 60_000)
