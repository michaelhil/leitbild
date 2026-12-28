// The ground as a session tells it: the place's file, and over it the tiles the engine takes in. Laid over one another as a view lays
// them, they are the laws' ground to the last unit; a session that starts from what was kept tells the same from then on.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import type { At, Data, Named, Read } from '@leitbild/scenario'
import { STEPS } from '@leitbild/workplace'
import { groundTold, TILE, TILE_IS, type ToldOfGround } from '../ground.ts'
import { begins, type Doing, hands } from '../hands.ts'
import { inPlace, openQuarry, type PlaceFile, type Quarry, standsOf } from '../place.ts'

const file = await Bun.file(join(import.meta.dir, '../places/halden-quarry.json')).json() as PlaceFile
const INTO = '/work', GROUND = '/ground', PER = STEPS / 10
type Held = { readonly of: string; readonly at: At; readonly variables: Named<Data> }
/** What a session holds of the ground: what the engine took in, and what it told of that since. */
const holds = (from?: ReadonlyMap<string, Held>) => {
  const all = new Map<string, Held>(from)
  const read = { component: (name: string) => all.get(name) } as unknown as Read
  const take = ({ takesIn, variables }: ToldOfGround): number => {
    for (const [name, use] of Object.entries(takesIn)) {
      // a name of one part, never one that is there already
      expect(name).toMatch(/^tile-\d+-\d+$/); expect(all.has(`${INTO}/${name}`)).toBe(false); expect(use.of).toBe(TILE_IS)
      all.set(`${INTO}/${name}`, use as Held)
    }
    for (const [name, told] of Object.entries(variables)) { expect(all.has(name)).toBe(true); all.set(name, { ...all.get(name)!, variables: told }) }
    return Object.keys(takesIn).length + Object.keys(variables).length
  }
  return { all, read, take }
}
/** The ground as a view lays it: as the place's file has it, and each tile over that, where its place on the earth says. */
const laid = (quarry: Quarry, all: ReadonlyMap<string, Held>, closely = false): Int32Array => {
  const { long, cell, floor } = quarry.yard.ground, [X, Y] = quarry.layout.corner, out = Int32Array.from(quarry.began)
  for (const [name, { at, variables }] of all) {
    if (name === GROUND) continue
    const heights = variables.heights as readonly number[], stand = inPlace(quarry.earth, at as { lon: number; lat: number; turn: number })
    const column = Math.round((stand.x - X) / cell), row = Math.round((stand.y - Y) / cell)
    // its corner is a corner of the ground's squares, to a millimetre, and it is called by its column and row; its rows run east
    expect(Math.abs(stand.x - X - column * cell)).toBeLessThan(0.001); expect(Math.abs(stand.y - Y - row * cell)).toBeLessThan(0.001)
    expect(name).toBe(`${INTO}/tile-${column / TILE}-${row / TILE}`); expect(Math.cos(stand.yaw)).toBeCloseTo(1, 9)
    expect(heights).toHaveLength(TILE * TILE)
    heights.forEach((deep, k) => {
      // metres to five decimals, and never under the hard floor
      if (closely) { expect(deep).toBe(+deep.toFixed(5)); expect(deep).toBeGreaterThanOrEqual(0) }
      const i = (row + Math.floor(k / TILE)) * long + column + k % TILE
      out[i] = floor[i]! + Math.round(deep * 1e5)
    })
  }
  return out
}
const differ = (a: ArrayLike<number>, b: ArrayLike<number>): number => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n }
/** The hands at the loader, as the engine has them: it digs by itself from where the place puts it, and when that has ended it empties
 *  its bucket where it stands. `each` after every step of the session, with its number. */
type Hand = { doing?: Doing; emptied?: true }
const works = (quarry: Quarry, hand: Hand, from: number, to: number, each: (step: number) => void): void => {
  const reads = (): Record<string, number> => quarry.loader.run.read() as Record<string, number>
  for (let step = from + 1; step <= to; step++) {
    for (let n = 0; n < PER; n++) {
      // a switch is thrown at the step an action begins
      if (quarry.steps === 0) hand.doing = begins('digs', 0, reads(), 0)
      else if (hand.doing === undefined && hand.emptied === undefined) { hand.emptied = true; hand.doing = begins('empties', quarry.steps, reads(), 0) }
      if (hand.doing !== undefined) {
        const next = hands('loader', hand.doing, quarry.steps, STEPS, reads(), quarry.loader.run.settings)
        quarry.loader.run.steer!(next.levers)
        if (next.set) quarry.loader.run.set(next.set)
        if (next.doing !== undefined) hand.doing = next.doing; else delete hand.doing
      }
      quarry.step()
    }
    each(step)
  }
}

test('the file and the tiles over it are the ground: told at most five times a second while stone moves, and all of it when asked exact', () => {
  const quarry = openQuarry(file, standsOf(file.scene)), told = groundTold(quarry, INTO), { all, read, take } = holds()
  // as the place begins nothing differs from the file, and no tile is there
  expect(take(told.tell(read, 0, true))).toBe(0)
  expect(told.tiles).toBe(1024)
  const when: number[] = []
  let behind = 0
  const hand: Hand = {}
  works(quarry, hand, 0, 800, step => {
    if (take(told.tell(read, step, false)) > 0) when.push(step)
    behind = Math.max(behind, differ(laid(quarry, all), quarry.yard.ground.heights) > 0 && (step % 2 === 0 || quarry.yard.ground.still) ? 1 : 0)
  })
  // it dug and emptied its bucket before the heap: stone lies otherwise in a good many tiles, and far from all of them
  expect(hand).toEqual({ emptied: true }); expect(quarry.stone().bucket).toBeLessThan(0.5)
  expect(all.size).toBeGreaterThan(8); expect(all.size).toBeLessThan(200)
  // on every step it was told, a view had the ground whole
  expect(behind).toBe(0)
  // never twice within a fifth of a second while the stone moved: between two tellings one step lies only where it had come to rest
  expect(when.length).toBeGreaterThan(20)
  for (const [i, step] of when.entries()) if (i > 0 && step - when[i - 1]! < 2) expect(step % 2 === 0 || when[i - 1]! % 2 === 0).toBe(true)
  expect(when.filter((step, i) => i > 1 && step - when[i - 2]! < 2)).toEqual([])
  take(told.tell(read, 800, true))
  expect(differ(laid(quarry, all, true), quarry.yard.ground.heights)).toBe(0)
  // nothing that was not set by another is found to be
  expect(told.setByOther(read)).toBeUndefined()
  const [name, one] = [...all][3]!
  all.set(name, { ...one, variables: { heights: (one.variables.heights as number[]).map((deep, k) => (k === 17 ? deep + 0.00001 : deep)) } })
  expect(told.setByOther(read)).toBe(`"heights" of ${name}`)
})

test('kept in the middle of digging and started from what was kept, the tiles are told the same as where it went on', () => {
  const one = openQuarry(file, standsOf(file.scene)), first = groundTold(one, INTO), a = holds()
  const lies = (told: ReturnType<typeof groundTold>, quarry: Quarry, held: ReturnType<typeof holds>, step: number): void => {
    held.all.set(GROUND, { of: 'quarry/ground', at: { lon: 0, lat: 0 }, variables: { 'stone lies': { list: told.lies(step, quarry.tonne) as unknown as Data } } })
  }
  const hand: Hand = {}
  works(one, hand, 0, 93, step => { a.take(first.tell(a.read, step, false)); lies(first, one, a, step) })
  expect(hand.doing).toMatchObject({ what: 'digs' }); expect(one.stone().bucket).toBeGreaterThan(1)
  // before it is kept, the tiles that are there are given as they lie; one that is not there yet comes with the next computing
  for (const [name, variables] of Object.entries(first.exact())) a.all.set(name, { ...a.all.get(name)!, variables })
  const other = openQuarry(file, standsOf(file.scene), one.keep()), b = holds(a.all), second = groundTold(other, INTO)
  second.adopt(b.read, GROUND)
  expect(second.setByOther(b.read)).toBeUndefined()
  let tellings = 0
  const steps = (quarry: Quarry, told: ReturnType<typeof groundTold>, held: ReturnType<typeof holds>, with_: Hand): string[] => {
    const out: string[] = []
    works(quarry, with_, 93, 800, step => { const now = told.tell(held.read, step, false); tellings += held.take(now); lies(told, quarry, held, step); out.push(JSON.stringify([now, held.all.get(GROUND)])) })
    return out
  }
  // the hands go on where they were, in both
  expect(steps(other, second, b, { ...hand })).toEqual(steps(one, first, a, { ...hand }))
  expect(tellings).toBeGreaterThan(40)
  expect(differ(laid(other, b.all), laid(one, a.all))).toBe(0)
})

test('where the stone lies is told heap by heap, and adds up to what lies on the ground', () => {
  const quarry = openQuarry(file, standsOf(file.scene)), told = groundTold(quarry, INTO)
  const [heap, ...more] = told.lies(0, quarry.tonne), all = quarry.stone()
  // as the place begins there is the heap, where the file lays it, and what little the file has lying elsewhere
  expect(more.length).toBeLessThan(4)
  expect([heap!, ...more].reduce((sum, one) => sum + one.tonnes, 0)).toBeCloseTo(all.heap + all.ground, 0); expect(heap!.tonnes).toBeGreaterThan(3000)
  expect(heap!.high).toBeGreaterThan(3); expect(heap!.high).toBeLessThan(12)
  const middle = inPlace(quarry.earth, heap!.at), [X, Y] = quarry.layout.corner
  expect(quarry.yard.loose(middle.x, middle.y)).toBeGreaterThan(1)
  expect(middle.x).toBeGreaterThan(X + 10); expect(middle.y).toBeGreaterThan(Y + 10)
  // after digging and emptying, once the ground is looked at again: every tonne that lies is in one of them
  const held = holds()
  works(quarry, {}, 0, 800, step => { held.take(told.tell(held.read, step, false)); told.lies(step, quarry.tonne) })
  for (let n = 0; n < 20 * STEPS; n++) quarry.step()
  const now = told.lies(1000, quarry.tonne), lying = quarry.stone()
  expect(now.reduce((sum, one) => sum + one.tonnes, 0)).toBeCloseTo(lying.heap + lying.ground, 0)
  expect(now.map(one => one.tonnes)).toEqual([...now.map(one => one.tonnes)].sort((x, y) => y - x))
})
