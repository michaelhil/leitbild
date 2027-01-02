// Who has a machine in hand drives it with its keys at once, wherever the focus is but in a text. On the page of release 29 W moved the map until somebody
// pressed something in the panel of the levers.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { worksOf } from '@leitbild/view'
import { pageOf } from './mounted.ts'

const means = 'm', both = { means, limits: [-1, 1], 'springs to': 0 } as const
const handOf = (name: string) => ({ ofs: [name], works: worksOf(`/${name}`, { drive: { means, with: { go: { ...both, lever: 'go', says: ['Back', 'Forward'] } } } }, undefined, `/${name}`, true) })
const key = (type: string, code: string): boolean => globalThis.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code }))
test('the keys drive what is in hand before anything was pressed, and of two the one that was used last', async () => {
  const page = await pageOf(join(import.meta.dir, 'ListedLevers.svelte')), did: string[] = []
  try {
    Object.assign(document, { querySelector: () => null })
    const hold = (component: string, _: string, sent: unknown) => { did.push(`${component} ${JSON.stringify(sent)}`); return { change: () => undefined, close: () => void did.push(`${component} let go`) } }
    const does = (code: string): readonly string[] => { did.length = 0; key('keydown', code), key('keyup', code); return [...did] }, settled = async (): Promise<void> => { await Promise.resolve(); one.change({}) }
    const one = page.mounted({ there: ['loader', 'truck'], hands: { loader: handOf('loader'), truck: handOf('truck') }, hold, request: () => undefined })
    await settled()
    expect(does('KeyW')).toEqual(['/loader {"go":1}', '/loader let go'])
    expect([one.text().includes('Your keys work this'), one.text().includes('Use the keys here')]).toEqual([true, true])
    one.does('click', 'Use the keys here'); await settled()
    expect(does('KeyW')).toEqual(['/truck {"go":1}', '/truck let go'])
    one.change({ there: ['loader'] }); await settled()
    expect(does('KeyW')).toEqual(['/loader {"go":1}', '/loader let go'])
    expect(one.text()).not.toContain('Use the keys here')
    one.change({ there: [] }); expect(does('KeyW')).toEqual([])
    one.close()
  } finally { await page.end() }
})
