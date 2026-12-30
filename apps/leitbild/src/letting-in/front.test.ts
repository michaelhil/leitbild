// The front page once the new pages come first: where each address leads, and that nothing changes while it is switched off.
import { afterAll, expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { coreModuleIds, moduleRegistrationSchema } from '@leitbild/contracts'
import { createWorkspaceHost } from '../host.ts'
import { createModuleGateway } from '../module-gateway.ts'
import { createWorkspaceHostServer } from '../server.ts'
import { createWorkspaceStore } from '../store.ts'
import { createFront, namesIn } from './front.ts'
import { makeKeys } from './make-keys.ts'
import { type SwitchedOn, switchedOnBy } from './switched-on.ts'

const scenarios = resolve(import.meta.dir, '../../../world/src/scenarios'), names = await namesIn(scenarios)
const leadsTo = (address: string): string | null | undefined => createFront(names).leads(new URL(address, 'http://site.test'))?.headers.get('location')

test('an old link leads to the scenario of the same name, and each of the old demos has one', async () => {
  expect(leadsTo('/?scene=halden-emergency')).toBe('/scenarios/?scenario=halden-emergency')
  expect(leadsTo('/?scene=halden-emergency&roles=all')).toBe('/scenarios/?scenario=halden-emergency')
  expect(leadsTo('/?demos=world:horten-moss-ferry')).toBe('/scenarios/?scenario=horten-moss-ferry')
  const old = [...new Bun.Glob('**/*.scene.json').scanSync(resolve(scenarios, '../scenes'))].map(file => file.replaceAll('\\', '/').split('/').at(-1)!.replace('.scene.json', ''))
  expect(old.length).toBeGreaterThan(20)
  expect(old.filter(name => !names.has(name))).toEqual([])
})
test('the list of the demos leads to the list of the scenarios, also with a name there is none of', () => {
  for (const address of ['/?demos', '/?demos=', '/?scenes', '/?demos=world:gone', '/?demos=else']) expect([address, leadsTo(address)]).toEqual([address, '/scenarios/'])
})
test('all else stays on the page it always led to: a session of the old page, a scene of a visitor, the guide, the earlier demos', () => {
  for (const address of ['/', '/?scene=halden-emergency&session=one', '/?scene=my-own-scene', '/?scene=', '/?guide=start', '/?guide=start&demos', '/?earlier', '/?earlier=&demos=world:halden-emergency', '/?scene=halden-emergency&earlier=', '/wiki?scene=halden-emergency']) {
    expect([address, leadsTo(address)]).toEqual([address, undefined])
  }
})

const folder = await mkdtemp(join(tmpdir(), 'front-')), store = createWorkspaceStore(':memory:'), hosts: { stop(all: boolean): unknown }[] = []
await Bun.write(join(folder, 'ui/index.html'), '<!doctype html><html lang="en"><meta name="description" content="with an AI" data-new="alone or with others"><body>the front page</body></html>')
const registrations = coreModuleIds.map(moduleId => moduleRegistrationSchema.parse({ moduleId, internalBaseUrl: 'http://127.0.0.1:1', manifestPath: '/manifest' }))
const host = (lettingIn: SwitchedOn | undefined): string => {
  const server = createWorkspaceHostServer({
    host: createWorkspaceHost({ store, modules: createModuleGateway({ registrations }) }), port: 0, uiDistPath: join(folder, 'ui'), manualPath: join(folder, 'llms.txt'), ...(lettingIn === undefined ? {} : { lettingIn }),
  })
  hosts.push(server)
  return `http://127.0.0.1:${server.port}`
}
afterAll(async () => { for (const server of hosts) await server.stop(true); store.close(); await rm(folder, { recursive: true, force: true }) })

test('it is off until it is said: the Host then serves the front page and the old links as it always did', async () => {
  const { signing } = await makeKeys(), env = { LETTING_IN_SIGNING_KEY: signing, SESSION_SERVER: 'http://127.0.0.1:1' }
  const asked = async (site: string, path: string) => { const back = await fetch(site + path, { redirect: 'manual' }); return [back.status, back.headers.get('location'), back.headers.get('cache-control'), await back.text()] as const }
  const before = host(undefined), paths = ['/', '/?earlier', '/?demos', '/?scene=halden-emergency', '/?scene=halden-emergency&session=one', '/wiki']
  for (const more of [{}, { NEW_FRONT_PAGE: '' }, { NEW_FRONT_PAGE: 'no' }]) {
    const site = host(await switchedOnBy({ ...env, ...more }))
    for (const path of paths) expect([path, ...await asked(site, path)]).toEqual([path, ...await asked(before, path)])
  }
  // Without the new pages there is nothing to lead to.
  expect(await switchedOnBy({ NEW_FRONT_PAGE: 'yes' })).toBeUndefined()
  const site = host(await switchedOnBy({ ...env, NEW_FRONT_PAGE: 'yes' })), old = (await asked(before, '/'))[3]
  expect(await asked(site, '/?scene=halden-emergency')).toEqual([302, '/scenarios/?scenario=halden-emergency', 'no-store', ''])
  expect(await asked(site, '/')).toEqual([200, null, 'no-store', old.replace('<html lang="en">', '<html lang="en" data-front="new">').replace('content="with an AI"', 'content="alone or with others"')])
  expect(await asked(site, '/?earlier')).toEqual([200, null, 'no-store', old.replace('<html lang="en">', '<html lang="en" data-front="earlier">')])
  expect((await asked(site, '/wiki'))[3]).toBe(old)
})
