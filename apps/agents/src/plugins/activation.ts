// Plugin activation resolver — single source of truth for "which plugins are
// active in room X."
//
// room.activePlugins is the complete, explicit list. Installing a plugin does
// not activate it, and no synthetic or implicit plugins are added at read time.

import { z } from 'zod'

export const roomPluginsInputSchema = z.object({ activePlugins: z.array(z.string().min(1)) }).strict()

export type RoomPluginsResult =
  | { readonly ok: true; readonly activePlugins: ReadonlyArray<string> }
  | { readonly ok: false; readonly code: 'room_not_found' | 'unknown_plugin'; readonly message: string }

export interface RoomActivation {
  readonly getActivePlugins: () => ReadonlyArray<string>
}

// Effective active plugins for a room — exactly what the room reports.
// Kept as a wrapper (rather than inlining room.getActivePlugins() at call
// sites) so that any future indirection (e.g. tenant-level overrides)
// has a single hook to extend.
//
// NOTE: this list is an ALLOWLIST for tool/skill/script visibility per room.
// It does NOT govern resolution order for collisions. Plugin-owned geodata
// category metadata (see src/geo/plugin-source.ts:reload) is built once at
// boot across ALL installed plugins in filesystem-scan order — first-feature-
// wins per category id, regardless of which plugins are active in a given
// room. Plugin authors must namespace their category ids to avoid collisions.
export const effectiveActivePlugins = (room: RoomActivation): ReadonlyArray<string> =>
  room.getActivePlugins()

// Set membership form for hot-path filters (e.g. tool surface filter on
// every agent spawn).
export const effectiveActivePluginSet = (room: RoomActivation): ReadonlySet<string> =>
  new Set(effectiveActivePlugins(room))

// True if a plugin identified by `pluginId` is active in the room.
// Tools without a plugin owner are outside this gate.
export const isPluginActiveInRoom = (
  room: RoomActivation,
  pluginId: string,
): boolean => effectiveActivePluginSet(room).has(pluginId)
