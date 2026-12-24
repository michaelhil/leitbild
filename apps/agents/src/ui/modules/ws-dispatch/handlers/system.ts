// System / orchestration events: plugins, triggers, provider configuration,
// summary configuration, and errors. These mostly fan out
// via CustomEvents so independent panels can opt in without tight
// coupling to this dispatcher.

import type { WSOutbound } from '../../../../core/types/ws-protocol.ts'
import { showToast } from '../../toast.ts'

type OutboundByType<K extends WSOutbound['type']> = Extract<WSOutbound, { readonly type: K }>

type SystemHandlers = {
  readonly [K in WSOutbound['type']]?: (msg: OutboundByType<K>) => void
}

export const systemHandlers: SystemHandlers = {

  providers_changed(_msg) {
    // A key was added/removed/updated live. Prompt the providers panel to
    // re-poll and any open model dropdown to refetch /api/models. We use a
    // CustomEvent so subscribers (agent-modal, inspector, editor) can opt in
    // without tight coupling to this dispatcher.
    window.dispatchEvent(new CustomEvent('providers-changed'))
  },

  plugins_changed(_msg) {
    // A plugin was installed / updated / uninstalled. The plugins panel listens
    // for this CustomEvent and re-fetches /api/plugins. Tool/skill sections
    // refresh lazily on next open (their `loaded` flag is reset here).
    // Also drives the UI extension reconciler in src/ui/modules/extensions/registry.ts
    // (subscribed in app.ts).
    window.dispatchEvent(new CustomEvent('plugins-changed'))
  },

  plugin_activation_changed(msg) {
    // A room's activePlugins list was replaced. Plugins panel re-renders the
    // per-room toggle column. Keyed by roomId so unrelated rooms don't
    // trigger a refetch.
    window.dispatchEvent(new CustomEvent('plugin-activation-changed', {
      detail: { roomId: msg.roomId, activePlugins: msg.activePlugins },
    }))
  },

  triggers_changed(_msg) {
    // A trigger was created / updated / deleted on some agent. Open
    // triggers modals re-fetch their data.
    window.dispatchEvent(new CustomEvent('triggers-changed'))
  },

  summary_config_changed(_msg) {
    // Room config is server-authoritative; the settings modal re-fetches on open.
    // No store write needed unless we want to surface the current config elsewhere.
  },

  error(msg) {
    console.error('Server error:', msg.message)
  },

  save_failed(_msg) {
    showToast(document.body, 'This Workspace could not be saved. What is said from now on may be lost when the server restarts.', { type: 'error', position: 'fixed' })
  },

}
