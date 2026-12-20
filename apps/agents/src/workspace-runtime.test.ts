// The runtimes of two Workspaces share the deployment's scripts and nothing of their runs; a callback nobody has set yet
// says so once.
import { describe, test, expect } from 'bun:test'
import { createAgentsWorkspaceRuntime } from './workspace-runtime.ts'
import { createHumanAgent } from './agents/human-agent.ts'
import { createDeploymentRuntime } from './core/deployment-runtime.ts'
import { SYSTEM_SENDER_ID } from './core/types/constants.ts'

describe('two Workspace runtimes of one deployment', () => {
  test('share its Script catalog and keep their runs apart', () => {
    const deployment = createDeploymentRuntime()
    const first = createAgentsWorkspaceRuntime({ deployment, workspaceLabel: 'first' })
    const second = createAgentsWorkspaceRuntime({ deployment, workspaceLabel: 'second' })
    expect(first.scriptStore).toBe(deployment.sharedScriptStore)
    expect(second.scriptStore).toBe(deployment.sharedScriptStore)
    expect(first.scriptRunner).not.toBe(second.scriptRunner)
  })
})

describe('lateBinding warn-once', () => {
  test('warns once when a slot fires unsubscribed; stays silent after', () => {
    const warnings: string[] = []
    const origWarn = console.warn
    console.warn = (...args: unknown[]) => { warnings.push(args.join(' ')) }

    try {
      const system = createAgentsWorkspaceRuntime({ workspaceLabel: 'test-Workspace' })
      // Use `bookmarksChanged` — wired into house callbacks but with no
      // internal subscribers (wire-workspace-runtime-events would normally set one;
      // tests skip that). Firing it without a subscriber should warn once.
      //
      // (The original version of this test fired `messagePosted` via room.post
      // — but other in-process subscribers (summary scheduler, etc.) listen
      // there, so that slot is no longer "unsubscribed" by default.)
      system.bookmarks.add('first')
      system.bookmarks.add('second')
      system.bookmarks.add('third')

      const slotWarnings = warnings.filter(w => w.includes('bookmarksChanged'))
      expect(slotWarnings.length).toBe(1)
      expect(slotWarnings[0]).toContain('test-Workspace')
      expect(slotWarnings[0]).toContain('first event dropped')
    } finally {
      console.warn = origWarn
    }
  })

  test('stays silent once a subscriber is set', () => {
    const warnings: string[] = []
    const origWarn = console.warn
    console.warn = (...args: unknown[]) => { warnings.push(args.join(' ')) }

    try {
      const system = createAgentsWorkspaceRuntime({ workspaceLabel: 'test-2' })
      // Set the subscriber BEFORE any event — no warning should fire.
      system.setOnMessagePosted(() => { /* ok */ })
      const room = system.rooms.createRoom({ name: 'lb-test-2', createdBy: SYSTEM_SENDER_ID })
      const human = createHumanAgent({ name: 'Trigger2' }, () => {})
      system.team.addAgent(human)
      room.post({ senderId: human.id, content: 'hi', type: 'chat' })

      expect(warnings.filter(w => w.includes('messagePosted'))).toEqual([])
    } finally {
      console.warn = origWarn
    }
  })
})
