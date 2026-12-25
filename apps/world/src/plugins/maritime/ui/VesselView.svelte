<script lang="ts">
  import { ONLY_GUIDED } from '@leitbild/sea'
  import { LANDSCAPE_FRAME } from '../../../core/external-screens.ts'
  import type { OperationalObject, SceneId } from '../../../core/model/index.ts'
  import type { SitePage } from '../../../ui/site-frame.ts'
  import SiteFrame from '../../../ui/SiteFrame.svelte'
  import { vesselDataOf } from '../model.ts'
  import { maritimePluginView } from '../ui-plugin.ts'
  import Orders from './Orders.svelte'
  import { berthsOf, vesselMessage, type Where } from './ride.ts'

  /**
   * A vessel in the 3D country: Synergon's page of Norway in a frame, told where the vessel is whenever that changes. The person
   * is on board or stands on the shore at one of its berths, and gives it orders over the picture; in it nobody steers.
   */
  const { sceneId, vessel }: { readonly sceneId: SceneId; readonly vessel: OperationalObject } = $props()
  let page = $state.raw<SitePage | null>(null), where = $state.raw<Where>({ on: 'board' })
  const says = $derived(maritimePluginView.presentation.presentObject(vessel)), berths = $derived(berthsOf(vessel)), does = $derived(vesselDataOf(vessel)?.now.does)
  $effect(() => {
    const message = vesselMessage(vessel, where)
    if (message !== null) page?.tell(message)
  })
  const listens = (ready: SitePage): void => {
    page = ready
    // C changes the seat there; a person who is typing keeps the keyboard
    if (document.activeElement?.closest('input, textarea, select, [contenteditable="true"]') == null) ready.focus()
  }
  const go = (to: Where): void => { where = to; page?.focus() }
</script>

<div class="view">
  <div class="strip">
    <p>{says.glance?.join(', ') ?? says.summary}</p>
    <div class="places" role="group" aria-label="Where you are">
      <button type="button" aria-pressed={where.on === 'board'} onclick={() => go({ on: 'board' })}>On board</button>
      {#each berths as berth (berth.name)}<button type="button" aria-pressed={where.on === 'shore' && where.name === berth.name} onclick={() => go({ on: 'shore', ...berth })}>Ashore at {berth.name}</button>{/each}
    </div>
  </div>
  <div class="orders"><Orders {sceneId} {vessel} /></div>
  <div class="picture">
    <SiteFrame src={LANDSCAPE_FRAME} title="{vessel.label} in the 3D country" opening="Opening the 3D page …" unavailable="The 3D page does not answer. Close this and open it again to try once more." onready={listens} />
    {#if does === 'guided-in' || does === 'guided-out'}<p class="guided" role="status">{ONLY_GUIDED}</p>{/if}
  </div>
</div>

<style>
  .view { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--panel); color: var(--text); font-size: 13px; }
  .strip { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 16px; padding: 6px 12px; } p { margin: 0; }
  .orders { padding: 0 12px 6px; }
  .strip p { font-weight: 600; font-variant-numeric: tabular-nums; } .places { display: flex; flex-wrap: wrap; gap: 6px; }
  button { min-height: 36px; padding: 4px 12px; border: 1px solid var(--border); border-radius: 5px; background: var(--panel); color: var(--text); font: inherit; cursor: pointer; } button[aria-pressed='true'] { border-color: var(--accent); border-width: 2px; }
  .picture { position: relative; display: flex; flex: 1 1 auto; min-height: 0; }
  /* Over the picture, so that this does not change its size, and it lets every hand through. */
  .guided { position: absolute; top: 8px; left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100% - 40px); box-sizing: border-box; padding: 4px 10px; border: 1px solid var(--border); border-radius: 6px; background: var(--panel); font-size: 12px; pointer-events: none; }
</style>
