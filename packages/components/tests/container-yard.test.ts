// The small things of a container yard (src/common): fence, gate, guard booth, light mast. Numbers that say the same thing twice agree, and they fit together.
import { expect, test } from 'bun:test'
import { COMMON, read, resolve } from '../src/index.ts'

const lib = read([COMMON]), of = (id: string) => (name: string) => resolve(lib, id, name).value as number, MM = 0.001
const fence = of('security-fence'), gate = of('sliding-gate'), booth = of('guard-booth'), mast = of('yard-light-mast')

test('the gate is as high as the fence without its wires, and the fence is as high as its three pieces', () => {
  expect(gate('height')).toBeCloseTo(fence('mesh-height') + fence('ground-gap') * MM, 6); expect(fence('height')).toBeCloseTo(fence('mesh-height') + (fence('ground-gap') + fence('arm-out')) * MM, 6)
})
test('the gate\'s leaf is its opening and its tail, and finds room beside it', () => {
  expect(gate('opening') + gate('tail')).toBeCloseTo(gate('length'), 6); expect(gate('space')).toBeGreaterThan(gate('opening') + gate('length'))
})
test('the barrier\'s arm shuts the whole lane', () => { expect(booth('arm-length')).toBeGreaterThan(booth('lane-width')); expect(booth('arm-height')).toBeLessThan(booth('booth-height')) })
test('the mast tapers and carries its lights over the highest stack', () => {
  expect(mast('foot-width')).toBeGreaterThan(mast('top-width')); expect(mast('height')).toBeGreaterThan(2 * of('reach-stacker')('stack-first-row') * of('freight-container')('height'))
})
