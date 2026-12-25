// The two cable towers (src/common): numbers that say the same thing twice agree, and what they have in common they say alike.
import { expect, test } from 'bun:test'
import { assembly, COMMON, find, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), at = (id: string, name: string) => resolve(lib, id, name).value, value = (id: string, name: string) => at(id, name) as number, TOWERS = ['cable-tower-122', 'cable-tower-153']
const LAMP_GAP = 75, PLAN = { 'cable-tower-122': 128, 'cable-tower-153': 155 } as Record<string, number>, CONCRETE = 2450, KG = 1000   // the weight is stated in tonnes

test('the ground and the height over it stay under the level that the plan allows', () => { for (const t of TOWERS) { const top = value(t, 'ground-level') + value(t, 'height'); expect(top).toBeLessThanOrEqual(PLAN[t]! + 0.01); expect(top).toBeGreaterThan(PLAN[t]! - 3); expect(value(t, 'roof-height')).toBeLessThan(value(t, 'height')) } })
test('the published figure of the newer tower is a level over the sea', () => expect(value('cable-tower-153', 'height') + value('cable-tower-153', 'ground-level')).toBeCloseTo(value('cable-tower-153', 'top-level'), 1))
test('its concrete by volume and by weight are the same concrete', () => expect(Math.abs((value('cable-tower-153', 'concrete-volume') * CONCRETE) - value('cable-tower-153', 'concrete-mass') * KG) / (value('cable-tower-153', 'concrete-mass') * KG)).toBeLessThan(0.03))
test('no two levels of lamps are further apart than the rule allows', () => { for (const t of TOWERS) { expect(value(t, 'lamp-level')).toBeLessThan(LAMP_GAP); expect(value(t, 'roof-height') - value(t, 'lamp-level')).toBeLessThan(LAMP_GAP) } })
test('they are two of a kind: the same words for what is the same', () => { for (const name of ['make', 'process', 'not-drawn', 'lights']) expect(at(TOWERS[0]!, name)).toEqual(at(TOWERS[1]!, name)); const parts = (t: string) => Object.keys(assembly(lib, find(lib, t)!).parts); for (const p of ['shaft', 'roof', 'stair', 'windows', 'door', 'obstacle-light']) for (const t of TOWERS) expect(parts(t)).toContain(p) })
