<script lang="ts">
  import type { SceneId } from '../../../core/model/index.ts'
  import type { SeatView } from '../run/views.ts'
  import { keepName, orderRailway, typedName } from './client.ts'

  const { sceneId, seat, sits, work }: { sceneId: SceneId; seat: string; sits: SeatView | null; work: string } = $props()
  let name = $state(typedName()), refused = $state<string>()
  const take = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault(); keepName(name.trim())
    refused = await orderRailway(sceneId, 'seat.take', { seat, name: name.trim(), over: sits !== null })
  }
  const leave = async (): Promise<void> => { refused = await orderRailway(sceneId, 'seat.leave', { seat }) }
</script>

<div class="seat">
  {#if sits === null}
    <form onsubmit={take}>
      <label>Your name <input bind:value={name} required maxlength="40" autocomplete="off" /></label>
      <button type="submit" class="primary">{work}</button>
    </form>
  {:else if sits.mine}
    <span>You are <strong>{sits.name}</strong></span> <button type="button" onclick={leave}>Leave the seat</button>
  {:else}
    <span><strong>{sits.name}</strong> sits here. You can look on.</span>
    <details><summary>{sits.name} has gone?</summary>
      <form onsubmit={take}>
        <label>Your name <input bind:value={name} required maxlength="40" autocomplete="off" /></label>
        <button type="submit">Take over from {sits.name}</button>
      </form>
    </details>
  {/if}
  {#if refused !== undefined}<p role="alert">{refused}</p>{/if}
</div>

<style>
  .seat, form, label { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  p { margin: 0; flex-basis: 100%; }
  summary { cursor: pointer; } details form { margin-top: 6px; }
  input, button { min-height: 32px; padding: 4px 10px; border: 1px solid var(--border); border-radius: 5px; background: var(--panel); color: var(--text); font: inherit; }
  button { cursor: pointer; }
  .primary { border-color: var(--accent); color: var(--accent); font-weight: 600; }
</style>
