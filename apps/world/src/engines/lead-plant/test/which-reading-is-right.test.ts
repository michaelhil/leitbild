// The exercise "which reading is right", led to the end of its guide.
import { afterAll, expect, test } from 'bun:test'
import { begin, clear } from './five.ts'

afterAll(clear)

test('lfr-01-which-reading-is-right: thermometer B drifts from 180 s, the message comes at 2,700 s and A drifts from 3,600 s; the guide follows the two to its end, and what it was is said at 7,200 s and not before', async () => {
  const { desk, to, came, card, goOn, nothingOfEvents, whatItWas, said } = await begin('lfr-01-which-reading-is-right'), core = () => desk.variables('/unit/plant/core')
  await card('display'); await goOn(); await card('first-alarm')
  await to(179); expect(await came()).toEqual([]); expect(await core()).toMatchObject({ 'outlets-differ': 0 })
  await to(182); expect(await came()).toEqual([['outlet-changes', 180, true]])
  // B is the one that is off: A reads what the fuel assemblies read.
  await to(540); await card('procedure')
  expect(await desk.variables('/unit/alarms/alarm-outlets-differ')).toMatchObject({ standing: true })
  const first = await core()
  expect(first['outlet-a']).toBe(first['outlet-by-assemblies']!); expect(first['outlet-b']).toBeGreaterThan(first['outlet-a'] as number)
  await goOn(); await card('decide'); await goOn(); await card('message')
  await to(2_699); expect(await came()).toHaveLength(1); expect(await desk.variables('/moments/card')).toMatchObject({ label: '', say: '' })
  await to(2_702); expect((await came())[1]).toEqual(['message', 2_700, true])
  expect(await desk.variables('/moments/card')).toMatchObject({ label: 'A message from the plant', say: said.find(([name]) => name === 'message')![1].say!, 'told at': 2_700 })
  expect(await core()).toMatchObject({ 'outlets-differ': 0 }); await card('second-alarm')
  await to(3_599); expect(await came()).toHaveLength(2)
  await to(3_602); expect((await came())[2]).toEqual(['outlet-changes-again', 3_600, true])
  // Now A is off, and the rods that follow it have made the lead hotter: B reads what the assemblies read.
  await to(3_960); await card('act')
  const second = await core()
  expect(second['outlet-b']).toBe(second['outlet-by-assemblies']!); expect(second['outlet-a']).toBeLessThan(second['outlet-b'] as number)
  expect(second['outlet-b']).toBeGreaterThan(first['outlet-a'] as number)
  await goOn(); await card('look-back'); await goOn()
  expect(await desk.variables('/guide/card')).toMatchObject({ step: '', ended: true })
  await nothingOfEvents()
  await whatItWas()
}, 120_000)
