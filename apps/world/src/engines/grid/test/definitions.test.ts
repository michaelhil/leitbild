// The components of the grid as their files say them, against the law's own model.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { modelOf } from '../law.ts'
import { assetsOf, inOurWords } from '../names.ts'
import { filesOfAssets } from '../tools/write-assets.ts'

test('the files of the components are what the tool writes from the model', async () => {
  for (const [file, text] of filesOfAssets()) expect({ file, same: await Bun.file(join(import.meta.dir, '../definitions/grid', file)).text().then(there => there.replaceAll('\r\n', '\n') === text) }).toEqual({ file, same: true })
})

test('every part of the model but its shunts is one component, with a name of its own', () => {
  const model = modelOf('halden.four-unit'), assets = assetsOf(model)
  expect(assets).toHaveLength(model.buses.length + model.branches.length + model.generators.length + model.loads.length + model.hvdcLinks.length + model.externalSystems.length)
  expect(assets.every(({ name }) => /^[a-z]+\/[a-z0-9]+(-[a-z0-9]+)*$/.test(name) && name.length < 80)).toBe(true)
  // A model with storage would have parts that no component shows.
  expect(model.storage).toHaveLength(0)
})

test('what the law says is told with the names of components and actions', () => {
  const names = new Map([['branch:osm-1', 'lines/osm-1']])
  expect(inOurWords('branch branch:osm-1 is tripped; reset-branch-protection comes before closing it', names)).toBe('branch lines/osm-1 is tripped; the action reset comes before closing it')
})
