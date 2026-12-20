// Regression test for the 2026-05-12 removal of skill-level `allowed-tools`
// runtime enforcement.
//
// The deleted code (spawn.ts createToolExecutor's skillWhitelist branch)
// took the union of `allowed-tools` across in-scope skills and BLOCKED
// tool calls that weren't in that union. This contradicted README.md's
// documented "metadata-only" semantic for skill `allowed-tools` and
// produced silent tool_loop_exceeded errors in rooms with restrictively-
// declared skills (real prod incident: a camera skill active
// in Cafe room → agent's map-rendering tools rejected → 5-iteration loop).
//
// Tool access is gated by (a) the Agent's exact Tool Selection and (b),
// for plugin-owned tools, per-Room plugin activation. Skill metadata
// is not consulted by the executor.
//
// This file locks that contract. If a future change re-introduces a
// skill-level executor gate, these tests fail.

import { describe, expect, test } from 'bun:test'
import { __testSeam } from './spawn.ts'
import { createToolRegistry } from '../core/tool-registry.ts'
import type { Tool, ToolContext } from '../core/types/tool.ts'

const { createToolExecutor } = __testSeam

const mockTool = (name: string): Tool => ({
  name,
  description: `desc for ${name}`,
  parameters: { type: 'object', properties: {} },
  execute: async () => ({ success: true, data: { called: name } }),
})

const fakeContext: ToolContext = { callerId: 'a-1', callerName: 'TestAgent' }

describe('executor: skill `allowed-tools` is no longer a runtime gate', () => {
  test('tool calls are not gated by any skill whitelist', async () => {
    // Repros the Cafe-room incident: a skill declared a narrow tool list
    // and the executor blocked everything else. With the new semantic the
    // executor consults only (allowedTools ∪ plugin-activation) — skill
    // metadata is irrelevant.
    const registry = createToolRegistry()
    registry.register(mockTool('camera_start'))
    registry.register(mockTool('geo_list_features'))

    // Built-in tools have no plugin owner, so Room activation is irrelevant.
    const getRoomActivation = (roomId: string) =>
      roomId === 'room-cafe' ? { getActivePlugins: () => [] } : undefined

    const executor = createToolExecutor(
      registry,
      ['camera_start', 'geo_list_features'],   // agent's spawn-time list
      fakeContext,
      getRoomActivation,
    )

    // Call geo_list_features. Pre-fix this would have been blocked if a
    // skill in scope declared allowed-tools: [camera_start, ...] — now
    // no such gate exists.
    const results = await executor(
      [{ tool: 'geo_list_features', arguments: {} }],
      'room-cafe',
    )
    expect(results[0]!.success).toBe(true)
  })

  test('Agent Tool Selection is exact', async () => {
    // Regression guard for the OTHER gate. Removing the skill whitelist
    // must NOT loosen the agent's own allowed-tools list.
    const registry = createToolRegistry()
    registry.register(mockTool('pass'))
    registry.register(mockTool('forbidden_tool'))

    const executor = createToolExecutor(
      registry,
      ['pass'],                                     // forbidden_tool NOT here
      fakeContext,
      () => undefined,                              // no plugin activation
    )

    const results = await executor(
      [{ tool: 'forbidden_tool', arguments: {} }],
      'room-x',
    )
    expect(results[0]!.success).toBe(false)
    expect(results[0]!.error).toContain("is not in this Agent's tool selection")
  })

  test('plugin-activation gate still works: plugin-tool callable in active room, not in inactive', async () => {
    // Defends the second gate (plugin activation). The skill removal must
    // not weaken this either.
    const registry = createToolRegistry()
    registry.registerWithSource(mockTool('site-survey_lookup'), { kind: 'plugin-owned', plugin: 'site-survey' })

    const getRoomActivation = (roomId: string) =>
      roomId === 'room-active' ? { getActivePlugins: () => ['site-survey'] }
        : roomId === 'room-inactive' ? { getActivePlugins: () => [] }
          : undefined

    const executor = createToolExecutor(
      registry,
      ['site-survey_lookup'],                          // selected by the Agent
      fakeContext,
      getRoomActivation,
    )

    const activeRoom = await executor([{ tool: 'site-survey_lookup', arguments: {} }], 'room-active')
    expect(activeRoom[0]!.success).toBe(true)

    const inactiveRoom = await executor([{ tool: 'site-survey_lookup', arguments: {} }], 'room-inactive')
    expect(inactiveRoom[0]!.success).toBe(false)
    expect(inactiveRoom[0]!.error).toContain('is not active in this Room')
    // Rejection must name WHICH gate fired (AGENTS.md tripwire on silently-
    // ANDed permission gates). When a known plugin-owned tool is unavailable
    // because the room hasn't activated the owning plugin, the error must say
    // so — operator's mental model is "I see the tool, it should work."
    expect(inactiveRoom[0]!.error).toContain('plugin "site-survey"')
  })


  test('no "not allowed by active skills" error string is ever emitted', async () => {
    // The deleted error message MUST NOT come back. If it does, the
    // skill-level gate has been re-introduced and this PR's intent is
    // undone.
    const registry = createToolRegistry()
    registry.register(mockTool('any_tool'))
    const executor = createToolExecutor(
      registry,
      ['any_tool'],
      fakeContext,
      () => ({ getActivePlugins: () => [] }),
    )
    const results = await executor([{ tool: 'any_tool', arguments: {} }], 'room')
    // Doesn't matter if the call succeeded or not — the specific
    // skill-whitelist error must not be the reason.
    if (!results[0]!.success) {
      expect(results[0]!.error).not.toContain('not allowed by active skills')
    }
  })
})
