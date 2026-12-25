import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { worldPlugins } from '../../../app-assembly.ts'
import { compileScene } from '../../../core/scenes/compile.ts'
import { createDirectRoutingAdapter } from '../../../routing/direct-adapter.ts'
import { builtinScene } from '../../../scenes/definitions.ts'
import { openSession } from '../test-session.ts'
import { berthsOf, vesselMessage } from './ride.ts'

test('the ferry is shown by the shared component it is', async () => {
  const { is, properties } = Bun.TOML.parse(await Bun.file(join(import.meta.dir, '../maritime-library/car-ferry/component.toml')).text()) as { is: string; properties: { 'described-by': { value: string } } }
  expect(properties['described-by'].value).toBe(is)
})

test('the 3D page is told where the ferry is, how it points, which component it is and which berth it is bound for', async () => {
  const things = (await compileScene(builtinScene('horten-moss-ferry'), worldPlugins, { routing: createDirectRoutingAdapter() })).initialObjects
  const r = await openSession(things), now = async () => (await r.objects())[0]!, told = async () => vesselMessage(await now(), { on: 'board' })!
  const [horten, moss] = berthsOf(await now())
  expect([horten!.name, moss!.name]).toEqual(['Horten', 'Moss'])
  const lies = await told()
  expect(lies.eye).toEqual({ from: 'seat', vehicle: 'ferry' })
  expect(lies.vehicles).toMatchObject([{ id: 'ferry', heading: 149.3, speed: 0, floats: true, astern: false, model: 'double-ended-car-ferry' }]); expect(lies.vehicles[0]!.to).toBeUndefined()
  await r.advance(150); expect((await told()).vehicles[0]!.to).toBeUndefined()
  await r.advance(600); const sails = (await told()).vehicles[0]!
  expect(sails.to).toEqual(moss!.at); expect(sails.speed).toBeGreaterThan(5); expect(sails.when).toBeGreaterThan(lies.vehicles[0]!.when)
  expect(vesselMessage(await now(), { on: 'shore', ...moss! })!.eye).toEqual({ from: 'shore', at: moss!.at, vehicle: 'ferry' })
  await r.advance(2_300 - 750); expect((await told()).vehicles[0]!.astern).toBe(true)
  await r.runtime.close()
})
