import { expect, test } from 'bun:test'
import { checkingKey, whoIs } from '../let-in.ts'
import { CHECKING, ada, one, proofOf } from './room.ts'

test('a proof says who and until when, and is made with the right key', async () => {
  const key = await checkingKey(CHECKING), by = (authorization: string): unknown => whoIs(new Request('http://x', { headers: { authorization } }), key)
  expect(await by(await proofOf(ada))).toEqual(ada)
  expect(await by(await proofOf(one, 1))).toMatchObject({ done: false })
  expect(await by(await proofOf({ name: 'ada', sort: 'ai' }))).toMatchObject({ done: false })
  expect(await by((await proofOf(one)).replace(/^Bearer ./, 'Bearer f'))).toMatchObject({ done: false })
})
