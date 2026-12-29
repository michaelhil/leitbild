// The exercise "steam in the gas", led to the end of its guide.
import { afterAll, expect, test } from 'bun:test'
import { begin, clear } from './five.ts'

afterAll(clear)

test('lfr-01-steam-in-the-gas: the meter drifts from 180 s, the message comes at 2,700 s and a tube leaks from 3,600 s; the guide follows the moisture to its end, and what it was is said at 7,200 s and not before', async () => {
  const { desk, to, came, card, goOn, nothingOfEvents, whatItWas, said } = await begin('lfr-01-steam-in-the-gas'), gas = () => desk.variables('/unit/plant/vessel')
  await card('display'); await goOn(); await card('first-alarm')
  await to(179); expect(await came()).toEqual([]); expect(await gas()).toMatchObject({ moisture: 20, hydrogen: 5 })
  await to(182); expect(await came()).toEqual([['gas-changes', 180, true]]); expect((await gas()).moisture).toBeGreaterThan(20)
  // The alarm, and by the hydrogen that it is not steam: all the desk has to go by.
  await to(360); await card('procedure')
  expect(await desk.variables('/unit/alarms/alarm-moisture')).toMatchObject({ standing: true }); expect(await gas()).toMatchObject({ hydrogen: 5 })
  expect(await desk.variables('/unit')).toMatchObject({ procedure: 'LFR01-GAS Steam in the gas?' })
  await goOn(); await card('decide'); await goOn(); await card('message')
  await to(2_699); expect(await came()).toHaveLength(1); expect(await desk.variables('/moments/card')).toMatchObject({ label: '', say: '' })
  await to(2_702); expect((await came())[1]).toEqual(['message', 2_700, true])
  expect(await desk.variables('/moments/card')).toMatchObject({ label: 'A message from the plant', say: said.find(([name]) => name === 'message')![1].say!, 'told at': 2_700 })
  expect(await gas()).toMatchObject({ moisture: 20 }); await card('second-alarm')
  await to(3_599); expect(await came()).toHaveLength(2)
  await to(3_602); expect((await came())[2]).toEqual(['gas-changes-again', 3_600, true])
  await to(4_080); await card('act')
  expect((await gas()).moisture).toBeGreaterThan(100); expect((await gas()).hydrogen).toBeGreaterThan(5.5)
  await goOn(); await card('look-back'); await goOn()
  expect(await desk.variables('/guide/card')).toMatchObject({ step: '', ended: true })
  await nothingOfEvents()
  await whatItWas()
}, 120_000)
