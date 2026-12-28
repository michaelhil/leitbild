// What a page asks first is asked again while nobody answers; no real second passes here.
import { expect, test } from 'bun:test'
import type { Answer } from '@leitbild/scenario'
import { untilAnswered } from '../src/index.ts'

const refused = (because: 'server' | 'role'): Answer => ({ done: false, because, why: 'Not now.', instead: 'Later.' })
const asked = async (answers: readonly Answer[], leavesAfter = Infinity) => {
  const waits: number[] = [], says: boolean[] = []
  let sent = 0
  const answer = await untilAnswered(async () => answers[sent++]!, { wait: async seconds => { waits.push(seconds) }, away: is => { says.push(is) }, isOver: () => waits.length >= leavesAfter })
  return { answer, waits, says, sent }
}

test('while the server is away it is asked again, ever later but never later than every fifteen seconds, until it answers', async () => {
  const away = refused('server')
  expect(await asked([away, away, away, away, away, { done: true }])).toEqual({ answer: { done: true }, waits: [2, 4, 8, 15, 15], says: [true, true, true, true, true, false], sent: 6 })
  // Refused for another reason is an answer; and one that is there at once is never said to be away.
  expect(await asked([away, refused('role')])).toMatchObject({ answer: { because: 'role' }, waits: [2], says: [true, false] })
  expect(await asked([refused('role')])).toMatchObject({ waits: [], says: [], sent: 1 })
})
test('a page that was left asks no more', async () => {
  expect(await asked([refused('server'), refused('server'), { done: true }], 2)).toMatchObject({ waits: [2, 4], sent: 2 })
})
