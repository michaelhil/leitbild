// Bundled demo tools — registered into the shared tool registry at boot
// (see bootstrap.ts). They do not require a separate plugin installation.

import type { Tool } from '../../../core/types/tool.ts'
import { norwayPlatformsTool } from './norway-platforms.ts'

export const BUNDLED_DEMO_TOOLS: ReadonlyArray<Tool> = [
  norwayPlatformsTool,
]
