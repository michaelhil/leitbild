// A scenario's own moments, copied by hand out of `scenarios/ports-emergency.json` into a file as they stand there under `contains`: they
// come as they did.
import { expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { type Definition, type Definitions, type Named, startSession } from '@leitbild/scenario'
import { filesIn } from '../../../session-server/engine-code.ts'
import { ENGINES } from '../../../scenarios/test/engines.ts'
import { definitions, people } from '../../../scenarios/test/run-through.ts'

test('the moments of a prepared scenario come from a file as they came from the scenario', async () => {
  const file = 'moment/test/ports-moments.json', bytes = await Bun.file(join(import.meta.dir, 'ports-moments.json')).bytes()
  const own: Definition = { form: 'definition/1', name: 'ports-emergency/moments', means: 'What happens in this exercise. It lies in a file.', of: 'tools/moments', engine: { files: [{ file, checksum: `sha256:${createHash('sha256').update(bytes).digest('hex')}` }] } }
  const said = people.get('ports-emergency')!, { contains: _contains, ...moments } = said.contains!.moments!
  const more: Named<Definition> = { [own.name]: own, 'try/ports': { ...said, name: 'try/ports', contains: { ...said.contains, moments: { ...moments, of: own.name } } } }
  const port: Definitions = { ...definitions, read: async name => more[name.split('#')[0]!] ?? definitions.read(name), find: async name => (more[name] ? `${name}#1` : definitions.find(name)) }
  const run = async (scenario: string): Promise<Named<unknown>> => {
    const { session } = await startSession({ definitions: port, code: ENGINES, files: filesIn([join(import.meta.dir, '../..')]), name: 'one', by: 'person one', scenario })
    await session!.request('person one', { component: '/instructor', action: 'take' })
    const look = (component: string) => session!.look('person one', { from: '/instructor', component }) as Promise<{ seen?: { contains?: Named<unknown>; variables?: Named<unknown> } }>
    expect(Object.keys((await look('/moments')).seen!.contains!)).toHaveLength(scenario === 'try/ports' ? 1 : 11)
    await session!.request('person one', { from: '/instructor', component: '/', action: 'set', with: { session: { speed: 1, 'when left': { it: 'runs on' } } } })
    const last = Math.max(...Object.values(JSON.parse(new TextDecoder().decode(bytes)) as Named<{ parameters: { time: number } }>).map(one => one.parameters.time))
    await session!.pass(last + 2)
    if (scenario === 'try/ports') expect((await look('/moments')).seen!.variables).toEqual({ moments: 10, came: 10 })
    return { moments: (await look('/moments')).seen!.contains, calls: (await look('/exercise/calls')).seen!.contains }
  }
  const [before, now] = [await run('ports-emergency'), await run('try/ports')]
  expect(now).toEqual(before)
}, 20_000)
