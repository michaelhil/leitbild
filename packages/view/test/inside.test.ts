// A view asks the page around it for the picture from inside a vehicle: only where that page said it can show one, and only that page is told.
import { expect, test } from 'bun:test'
import { type Inside, askedInside, asksInside, offeringInside } from '../src/index.ts'

const framed = (address: string) => {
  const sent: unknown[][] = [], window = { location: { origin: 'https://a.test', href: `https://a.test${address}`, reload: () => undefined }, parent: { postMessage: (...said: unknown[]) => { sent.push(said) } } as unknown }
  return { sent, window }
}

test('a view asks the page around it, at its own site, where its address says that this page can show the picture', () => {
  const address = offeringInside('/views/scenario/?session=one&role=/desk')
  expect([address, offeringInside('/views/scenario/')]).toEqual(['/views/scenario/?session=one&role=/desk&offers=inside', '/views/scenario/?offers=inside'])
  const { sent, window } = framed(address), asks = asksInside(window)!, from: readonly Inside[] = [{ role: '/van/cab' }, { role: '/desk', component: '/van' }]
  from.forEach(asks)
  expect(sent.map(([, site]) => site)).toEqual(['https://a.test', 'https://a.test'])
  expect(sent.map(([message]) => askedInside(message))).toEqual([...from])
})

test('nothing is offered where the page around it did not say so, and where there is none', () => {
  expect(asksInside(framed('/views/scenario/?session=one').window)).toBeUndefined()
  const { window: alone } = framed('/views/scenario/?offers=inside')
  alone.parent = alone
  expect(asksInside(alone)).toBeUndefined()
})

test('what is no such question is none', () => {
  for (const data of [undefined, null, 'inside', { asks: 'proof' }, { asks: 'inside' }, { asks: 'inside', role: 3 }, { asks: 'inside', role: '/desk', component: 3 }]) expect(askedInside(data)).toBeUndefined()
})
