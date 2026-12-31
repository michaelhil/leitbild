<script lang="ts">
  import type { Answer } from '@leitbild/scenario'
  import { STARTING } from '@leitbild/view'
  import Said from './Said.svelte'
  import { type Role, whomInWords } from './scenarios.ts'

  /** The roles of a scenario, each with its start. What becomes of a start is said where it was pressed, for the list may be long. */
  const { roles, starting, pressed, refused, start }: {
    readonly roles: readonly Role[]; readonly starting: boolean
    /** The role whose start was pressed last. Undefined: none was, or the start of a scenario with no role for a person. */
    readonly pressed: string | undefined
    readonly refused: Answer | undefined
    readonly start: (role?: string) => void
  } = $props()
  const mine = $derived(roles.filter(role => role.for.some(each => each !== 'engine' && each !== 'ai')))
</script>

{#snippet said()}
  {#if starting}<p role="status">{STARTING}</p>{:else if refused !== undefined}<p class="wrong" role="alert"><Said answer={refused} /></p>{/if}
{/snippet}

{#if roles.length > 0}<h2>Roles</h2>
  <ul>{#each roles as role (role.name)}
    <li><div><b>{role.name}</b> <span class="quiet">for {whomInWords(role)}</span><p>{role.means}</p>{#if pressed === role.name}{@render said()}{/if}</div>
      {#if mine.includes(role)}<button type="button" class="first" disabled={starting} aria-label="Start as {role.name}" onclick={() => start(role.name)}>Start as this</button>{/if}</li>
  {/each}</ul>{/if}
{#if mine.length === 0}<p><button type="button" class="first" disabled={starting} onclick={() => start()}>Start</button></p>{@render said()}{/if}

<style>
  ul { display: grid; gap: 10px; }
  li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 20px; padding: 12px 16px; border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); } li div { flex: 1 1 300px; overflow-wrap: anywhere; } li p { font-size: 14px; }
</style>
