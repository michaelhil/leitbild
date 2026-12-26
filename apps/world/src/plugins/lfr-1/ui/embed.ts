import type { PluginEmbedContribution } from '../../../core/plugins/protocol.ts'

/** What only the display's own bundle loads of LFR-01: the controls in its faceplates, drawn with OpenBridge. */
export default {
  elementActions: () => import('./ElementActions.svelte'),
} satisfies PluginEmbedContribution
