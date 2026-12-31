import { expect, test } from 'bun:test'
import { fieldworkCommandIds as ids, fieldworkQueryIds } from './capabilities.ts'
import { engineScene } from './fixtures/engine-harness.ts'
import { engineSceneWith, lonLat, openScene, taskItem, unitItem } from './fixtures/scene-harness.ts'
import type { Outcomes } from './outcomes.ts'
import { refusalCode } from '../../engines/dispatch/laws/refusal.ts'

// A fixed play, read in scene time: two guards sent to a watch that needs both, a note closed with nobody sent, a call an
// event brings later that nobody reaches, and one order refused (a busy unit given no when). The watch's priority declares how long it may wait.
const conditions = engineScene.arranged.conditions as { readonly priorities: ReadonlyArray<{ readonly id: string }> }
const scene = engineSceneWith({
  ...unitItem('g1', 'guard', lonLat(0)),
  ...unitItem('g2', 'guard', lonLat(0, 0.002)),
  ...taskItem('harbour-watch', 'watch', lonLat(0.01)),
  ...taskItem('quiet-note', 'note', lonLat(0.02)),
}, {
  conditions: { ...engineScene.arranged.conditions, priorities: conditions.priorities.map(priority => priority.id === 'Q2' ? { ...priority, responseTargetS: 120 } : priority) },
  events: { later: { at: 30, do: [{ add: { 'late-call': { is: 'plain-call', label: 'Late call', at: { lon: lonLat(0.03)[0], lat: lonLat(0.03)[1] } } } }] } },
})

test('world.fieldwork.outcomes: every call by its name, closed ones too, each arrival and the target, in seconds of scene time', async () => {
  const play = await openScene({ scene })
  try {
    const at = async (seconds: number) => { while (play.nowMs() < Date.parse(play.compiled.world.startsAt) + seconds * 1_000) { play.forward(5_000); await play.settle() } }
    await at(10)
    expect((await play.invoke(ids.order, { units: ['g1', 'g2'], stops: [{ taskId: 'harbour-watch' }] })).ok).toBe(true)
    const refused = await play.invoke(ids.order, { units: ['g1'], stops: [{ taskId: 'nowhere' }] })
    expect(refused.ok).toBe(false)
    expect((await play.invoke(ids.taskClose, { taskId: 'quiet-note', reason: 'Nothing to do' })).ok).toBe(true)
    await at(600)
    expect(refusalCode((refused as { readonly reason: string }).reason)).toBe('when_required')
    expect(await play.query<Outcomes>(fieldworkQueryIds.outcomes, {})).toEqual({
      calls: [
        { name: 'harbour-watch', priority: 'Q2', createdS: 0, arrivedS: [48.223, 50.965], closedS: 54.965, targetS: 120 },
        { name: 'quiet-note', priority: 'Q3', createdS: 0, arrivedS: [], closedS: 10 },
        { name: 'late-call', priority: 'Q3', createdS: 30, arrivedS: [] },
      ],
      totals: { calls: 3, closed: 2, neverReached: 2, ordersRefused: 1 },
    })
  } finally { await play.close() }
})
