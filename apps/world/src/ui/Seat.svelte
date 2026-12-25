<script lang="ts">
  import { keepName, typedName, type HeldBy } from './person-at-page.ts'

  /** Where one person at a time has something, by the name they type: takes it, gives it up, and relieves whoever has gone. An order answers why not, or nothing. */
  const { sits, take: takes, leave: leaves, work, ends = 'Leave the seat', has = 'sits here' }: {
    readonly sits: HeldBy | null
    readonly take: (name: string, over: boolean) => Promise<string | undefined>
    readonly leave: () => Promise<string | undefined>
    /** What its buttons say: to take it, and to give it up; and what somebody else does there. */
    readonly work: string; readonly ends?: string; readonly has?: string
  } = $props()
  let name = $state(typedName()), refused = $state<string>()
  const take = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault(); keepName(name.trim())
    refused = await takes(name.trim(), sits !== null)
  }
  const leave = async (): Promise<void> => { refused = await leaves() }
</script>

<div class="seat">
  {#if sits === null}
    <form onsubmit={take}>
      <label>Your name <input bind:value={name} required maxlength="40" autocomplete="off" /></label>
      <button type="submit" class="primary">{work}</button>
    </form>
  {:else if sits.mine}
    <span>You are <strong>{sits.name}</strong></span> <button type="button" onclick={leave}>{ends}</button>
  {:else}
    <span><strong>{sits.name}</strong> {has}. You can look on.</span>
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
