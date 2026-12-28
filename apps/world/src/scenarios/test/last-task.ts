// What a person sends in a step of a guide, for the tests that lead it.
import type { Data, Named } from '@leitbild/scenario'

/** The task a person adds in `outage-plan-from-a-draft`: it tests the train and puts it back. */
export const LAST_TASK: Named<Data> = {
  name: 'restore', of: 'planning/task',
  parameters: { label: 'Restore, test and accept the A cooling train', does: 'tests and puts back', on: ['../items/component-cooling-pump-a', '../items/component-cooling-exchanger-a'], lasts: 1.5, after: ['ready-to-test'], 'aims at': '2026-11-18T21:00+01:00', tags: ['return to service'] },
  contains: { operations: { of: 'planning/need', parameters: { 'any of': ['../../crews/work-control'] } }, testers: { of: 'planning/need', parameters: { 'any of': ['../../crews/test-team'] } } },
}
