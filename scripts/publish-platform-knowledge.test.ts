import { afterAll, expect, test } from 'bun:test'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { procedureFilesApart } from './publish-platform-knowledge.ts'

type Definition = Parameters<typeof procedureFilesApart>[0]['definitions'][number]

const folder = await mkdtemp(join(tmpdir(), 'written-procedures-'))
afterAll(() => rm(folder, { recursive: true, force: true }))

test('a written procedure that differs from its page is named: changed, missing, or left over', async () => {
  const written = (one: Definition): string => `${JSON.stringify(one)}\n`, named = (name: string): Definition => ({ form: 'definition/1', name, means: name })
  const definitions = ['shelf/a', 'shelf/b', 'shelf'].map(named), check = () => procedureFilesApart({ folder, shelf: 'shelf', definitions, written })
  await mkdir(join(folder, 'shelf'))
  for (const one of definitions) await Bun.write(join(folder, `${one.name}.json`), written(one))
  expect(await check()).toEqual([])
  await Bun.write(join(folder, 'shelf/a.json'), written({ ...definitions[0]!, means: 'changed by hand' }))
  await rm(join(folder, 'shelf/b.json'))
  await Bun.write(join(folder, 'shelf/old.json'), written(named('shelf/old')))
  expect(await check()).toEqual(['shelf/a.json says something else', 'shelf/b.json is not there', 'shelf/old.json comes from no page'])
})
