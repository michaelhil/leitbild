// A role may end while its lever is held, from another page or by whoever leads: the panel is taken away with the button in focus. Then the lever is let go,
// and the page goes on. It stopped with an error when the panel drew what is down while the page was being changed (release 28, in the quarry).
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { pageOf } from './mounted.ts'

test('a panel that is taken away while its lever is held lets go of it, and the page does not stop', async () => {
  const page = await pageOf(join(import.meta.dir, 'ListedLevers.svelte')), did: string[] = []
  try {
    const hand = { ofs: ['a'], works: [{ id: 'do steer.go', lever: 'go', component: '/a', action: 'steer', name: 'go', held: true, rest: 0, ends: [-1, 1], label: 'Drive', says: ['Drive back', 'Drive forward'] }] }
    const hold = (component: string, action: string, sent: unknown) => { did.push(`holds ${component} ${action} ${JSON.stringify(sent)}`); return { change: () => undefined, close: () => void did.push('lets go') } }
    const one = page.mounted({ there: ['it'], hand, hold, request: () => undefined })
    one.does('pointerdown', 'Drive forward')
    expect(did).toEqual(['holds /a steer {"go":1}'])
    one.change({ there: [] })
    expect(one.text()).toBe('')
    expect(did).toEqual(['holds /a steer {"go":1}', 'lets go'])
    // The page follows what comes after.
    one.change({ there: ['it'] })
    expect(one.text()).toContain('Drive forward')
    one.close()
  } finally { await page.end() }
})
